from flask import Flask, render_template, request, redirect, url_for, session, jsonify
import pandas as pd
import numpy as np
import os
import re
from datetime import datetime, timedelta
from sklearn.linear_model import LinearRegression

app = Flask(__name__)

app.secret_key = "digital_twin_campus_secret"

# =========================================================
# FILE PATH
# =========================================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_FILE = os.path.join(BASE_DIR, "campus_data.csv")

# =========================================================
# LIVE SNAPSHOT
# =========================================================

LIVE_SNAPSHOT = None

# =========================================================
# CONSTANTS
# =========================================================

PARKING_A_CAPACITY = 300
PARKING_B_CAPACITY = 300


# =========================================================
# DIGITAL TWIN BUILDING CONFIGURATION
#
# These are building-level simulation profiles.
# Overall campus occupancy comes from campus_data.csv.
# Building profiles distribute that occupancy logically.
# =========================================================

BUILDING_CONFIG = {

    "Library": {
        "capacity": 300,
        "profile": {
            8: 20,
            9: 38,
            10: 52,
            11: 67,
            12: 81,
            13: 92,
            14: 86,
            15: 72,
            16: 55,
            17: 41,
            18: 28,
            19: 18
        }
    },

    "Computer Lab": {
        "capacity": 120,
        "profile": {
            8: 12,
            9: 22,
            10: 35,
            11: 48,
            12: 61,
            13: 71,
            14: 68,
            15: 55,
            16: 42,
            17: 30,
            18: 20,
            19: 12
        }
    },

    "Cafeteria": {
        "capacity": 200,
        "profile": {
            8: 8,
            9: 18,
            10: 29,
            11: 45,
            12: 73,
            13: 88,
            14: 79,
            15: 54,
            16: 38,
            17: 62,
            18: 76,
            19: 52
        }
    },

    "Admin Block": {
        "capacity": 100,
        "profile": {
            8: 10,
            9: 20,
            10: 32,
            11: 42,
            12: 48,
            13: 52,
            14: 49,
            15: 44,
            16: 38,
            17: 31,
            18: 22,
            19: 12
        }
    },

    "Seminar Hall": {
        "capacity": 200,
        "profile": {
            8: 5,
            9: 12,
            10: 18,
            11: 24,
            12: 29,
            13: 34,
            14: 31,
            15: 26,
            16: 22,
            17: 18,
            18: 12,
            19: 7
        }
    }
}


# =========================================================
# DATA LOADING & PREPROCESSING
# =========================================================

def load_data():

    if not os.path.exists(DATA_FILE):
        raise FileNotFoundError(
            f"campus_data.csv not found at: {DATA_FILE}"
        )

    df = pd.read_csv(DATA_FILE)

    if df.empty:
        raise ValueError(
            "campus_data.csv is empty"
        )

    df = df.drop_duplicates()

    required_columns = [
        "time",
        "occupancy",
        "electricity",
        "water",
        "parking",
        "wifi",
        "cafeteria",
        "temperature",
        "air_quality"
    ]

    missing_columns = [
        col
        for col in required_columns
        if col not in df.columns
    ]

    if missing_columns:
        raise ValueError(
            "Missing columns: "
            + ", ".join(missing_columns)
        )

    numeric_columns = [
        "occupancy",
        "electricity",
        "water",
        "parking",
        "wifi",
        "cafeteria",
        "temperature",
        "air_quality"
    ]

    for column in numeric_columns:

        df[column] = pd.to_numeric(
            df[column],
            errors="coerce"
        )

        if df[column].isnull().all():
            raise ValueError(
                f"Column '{column}' contains no valid numeric data"
            )

        df[column] = df[column].fillna(
            df[column].median()
        )

    df["time"] = df["time"].astype(str)

    df = df.dropna(
        subset=["time"]
    )

    if df.empty:
        raise ValueError(
            "No valid campus records available"
        )

    df["_minutes"] = df["time"].apply(
        time_to_minutes
    )

    df = df.sort_values(
        "_minutes"
    ).reset_index(
        drop=True
    )

    return df


# =========================================================
# TIME CONVERSION
# =========================================================

def time_to_minutes(time_string):

    try:

        hour, minute = map(
            int,
            str(time_string).split(":")
        )

        return (
            hour * 60
            + minute
        )

    except Exception:

        raise ValueError(
            f"Invalid time format: {time_string}. "
            "Expected HH:MM"
        )


def minutes_to_time(total_minutes):

    total_minutes = int(total_minutes) % (24 * 60)

    hour = total_minutes // 60
    minute = total_minutes % 60

    return f"{hour:02d}:{minute:02d}"


# =========================================================
# GET CURRENT CAMPUS TIME
# =========================================================

def get_current_campus_minutes():

    now = datetime.now()

    return (
        now.hour * 60
        + now.minute
    )


# =========================================================
# TIME-BASED INTERPOLATION
# =========================================================

def get_scheduled_snapshot():

    df = load_data()

    numeric_columns = [
        "occupancy",
        "electricity",
        "water",
        "parking",
        "wifi",
        "cafeteria",
        "temperature",
        "air_quality"
    ]

    current_minutes = get_current_campus_minutes()

    first_minutes = int(
        df["_minutes"].iloc[0]
    )

    last_minutes = int(
        df["_minutes"].iloc[-1]
    )

    if current_minutes <= first_minutes:

        row = df.iloc[0].copy()

        row["time"] = minutes_to_time(
            current_minutes
        )

        return row, df

    if current_minutes >= last_minutes:

        row = df.iloc[-1].copy()

        row["time"] = minutes_to_time(
            current_minutes
        )

        return row, df

    previous_rows = df[
        df["_minutes"] <= current_minutes
    ]

    next_rows = df[
        df["_minutes"] >= current_minutes
    ]

    previous = previous_rows.iloc[-1]
    next_row = next_rows.iloc[0]

    previous_minutes = int(
        previous["_minutes"]
    )

    next_minutes = int(
        next_row["_minutes"]
    )

    if next_minutes == previous_minutes:

        factor = 0

    else:

        factor = (
            current_minutes - previous_minutes
        ) / (
            next_minutes - previous_minutes
        )

    current_row = previous.copy()

    for column in numeric_columns:

        previous_value = float(
            previous[column]
        )

        next_value = float(
            next_row[column]
        )

        interpolated_value = (
            previous_value
            + (
                next_value
                - previous_value
            ) * factor
        )

        current_row[column] = interpolated_value

    current_row["time"] = minutes_to_time(
        current_minutes
    )

    current_row["_minutes"] = current_minutes

    return current_row, df


# =========================================================
# CREATE LIVE CAMPUS SNAPSHOT
# =========================================================

def create_live_snapshot():

    current_row, historical_df = (
        get_scheduled_snapshot()
    )

    live_df = historical_df.copy()

    if "_minutes" in live_df.columns:

        live_df = live_df.drop(
            columns=["_minutes"]
        )

    live_row = current_row.copy()

    if "_minutes" in live_row.index:

        live_row = live_row.drop(
            labels=["_minutes"]
        )

    live_df = live_df.iloc[:-1].copy()

    live_df = pd.concat(
        [
            live_df,
            pd.DataFrame(
                [live_row]
            )
        ],
        ignore_index=True
    )

    return live_df


# =========================================================
# GET SAME LIVE SNAPSHOT
# =========================================================

def get_live_data():

    global LIVE_SNAPSHOT

    LIVE_SNAPSHOT = create_live_snapshot()

    return LIVE_SNAPSHOT.copy()


# =========================================================
# AI CAMPUS ASSISTANT
# =========================================================

def get_hour_from_question(question):

    """
    Detects:
    1 PM
    1 pm
    13 PM
    13:00
    13
    """

    question = question.lower()

    match = re.search(
        r'\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b',
        question
    )

    if not match:
        return None

    hour = int(match.group(1))
    minute = int(match.group(2) or 0)
    period = match.group(3)

    if period == "pm" and hour < 12:

        hour += 12

    elif period == "am" and hour == 12:

        hour = 0

    elif period is None:

        if hour <= 6:
            hour += 12

    if 0 <= hour <= 23:

        return hour

    return None


def get_building_occupancy(building, hour):

    config = BUILDING_CONFIG.get(
        building
    )

    if not config:
        return 0

    profile = config["profile"]

    if hour in profile:

        return float(
            profile[hour]
        )

    available_hours = list(
        profile.keys()
    )

    closest_hour = min(
        available_hours,
        key=lambda x: abs(x - hour)
    )

    return float(
        profile[closest_hour]
    )


def get_building_people(building, hour):

    config = BUILDING_CONFIG.get(
        building
    )

    if not config:
        return 0

    capacity = config["capacity"]

    occupancy = get_building_occupancy(
        building,
        hour
    )

    return int(
        round(
            capacity * occupancy / 100
        )
    )


def get_building_status(occupancy):

    if occupancy >= 85:

        return "Critical"

    if occupancy >= 70:

        return "High"

    if occupancy >= 40:

        return "Moderate"

    return "Low"


def get_all_building_predictions(hour):

    results = []

    for building, config in BUILDING_CONFIG.items():

        occupancy = get_building_occupancy(
            building,
            hour
        )

        capacity = config["capacity"]

        people = int(
            round(
                capacity * occupancy / 100
            )
        )

        available = max(
            0,
            capacity - people
        )

        results.append({

            "building": building,

            "capacity": capacity,

            "occupancy": round(
                occupancy,
                1
            ),

            "people": people,

            "available": available,

            "status":
                get_building_status(
                    occupancy
                )
        })

    return results


def get_most_crowded_building(hour):

    results = get_all_building_predictions(
        hour
    )

    return max(
        results,
        key=lambda x: x["occupancy"]
    )


def get_least_crowded_building(hour):

    results = get_all_building_predictions(
        hour
    )

    return min(
        results,
        key=lambda x: x["occupancy"]
    )


def recommend_building(
    students,
    hour
):

    buildings = (
        get_all_building_predictions(
            hour
        )
    )

    suitable = []

    for building in buildings:

        if building["available"] >= students:

            suitable.append(
                building
            )

    if not suitable:

        return None

    # Best location:
    # enough capacity + lowest occupancy

    suitable.sort(
        key=lambda x: (
            x["occupancy"],
            -x["available"]
        )
    )

    return suitable[0]


def get_campus_context(hour):

    try:

        df = get_live_data()

        latest = df.iloc[-1]

        return {

            "campus_time":
                str(latest["time"]),

            "overall_occupancy":
                float(latest["occupancy"]),

            "electricity":
                float(latest["electricity"]),

            "water":
                float(latest["water"]),

            "parking":
                float(latest["parking"]),

            "wifi":
                float(latest["wifi"]),

            "cafeteria":
                float(latest["cafeteria"]),

            "temperature":
                float(latest["temperature"]),

            "air_quality":
                float(latest["air_quality"]),

            "buildings":
                get_all_building_predictions(
                    hour
                )
        }

    except Exception:

        return {}


# =========================================================
# AI ASSISTANT API
# =========================================================

@app.route(
    "/api/ai-assistant",
    methods=["POST"]
)
def ai_assistant():

    try:

        data = request.get_json(
            silent=True
        ) or {}

        user_question = str(
            data.get(
                "question",
                ""
            )
        ).strip()

        if not user_question:

            return jsonify({

                "answer":
                    "Please ask me something about the campus.",

                "building":
                    None,

                "occupancy":
                    None,

                "type":
                    "general"

            })


        question = (
            user_question
            .lower()
            .strip()
        )


        # =================================================
        # TIME
        # =================================================

        detected_hour = (
            get_hour_from_question(
                question
            )
        )

        if detected_hour is None:

            detected_hour = (
                datetime.now().hour
            )


        # =================================================
        # CAMPUS DATA
        # =================================================

        campus_context = (
            get_campus_context(
                detected_hour
            )
        )


        # =================================================
        # MOST CROWDED
        # =================================================

        crowded_keywords = [

            "most crowded",
            "highest occupancy",
            "busiest building",
            "most busy",
            "crowded building",
            "maximum occupancy",
            "highest crowd"

        ]

        if any(
            keyword in question
            for keyword in crowded_keywords
        ):

            result = (
                get_most_crowded_building(
                    detected_hour
                )
            )

            building = result["building"]
            occupancy = result["occupancy"]

            formatted_hour = datetime.strptime(
                f"{detected_hour}:00",
                "%H:%M"
            ).strftime(
                "%I:%M %p"
            )

            return jsonify({

                "answer":
                    f"Based on the current Digital Twin simulation, "
                    f"<strong>{building}</strong> is expected to be "
                    f"the most crowded building at "
                    f"<strong>{formatted_hour}</strong>, "
                    f"reaching approximately "
                    f"<strong>{occupancy:.0f}% occupancy</strong>. "
                    f"The estimated number of people is "
                    f"<strong>{result['people']}</strong>.",

                "building":
                    building,

                "occupancy":
                    occupancy,

                "capacity":
                    result["capacity"],

                "people":
                    result["people"],

                "type":
                    "crowded",

                "time":
                    formatted_hour

            })


        # =================================================
        # LEAST CROWDED
        # =================================================

        least_keywords = [

            "least crowded",
            "lowest occupancy",
            "quietest",
            "less crowded",
            "empty building",
            "free building"

        ]

        if any(
            keyword in question
            for keyword in least_keywords
        ):

            result = (
                get_least_crowded_building(
                    detected_hour
                )
            )

            building = result["building"]
            occupancy = result["occupancy"]

            formatted_hour = datetime.strptime(
                f"{detected_hour}:00",
                "%H:%M"
            ).strftime(
                "%I:%M %p"
            )

            return jsonify({

                "answer":
                    f"<strong>{building}</strong> is predicted "
                    f"to be the least crowded location at "
                    f"<strong>{formatted_hour}</strong>, "
                    f"with approximately "
                    f"<strong>{occupancy:.0f}% occupancy</strong>. "
                    f"Approximately "
                    f"<strong>{result['available']} spaces</strong> "
                    f"are available.",

                "building":
                    building,

                "occupancy":
                    occupancy,

                "capacity":
                    result["capacity"],

                "available":
                    result["available"],

                "type":
                    "least",

                "time":
                    formatted_hour

            })


        # =================================================
        # CLASS / STUDENTS / MEETING
        # =================================================

        student_match = re.search(
            r'(\d+)\s*(?:students?|people|persons)',
            question
        )

        if student_match:

            students = int(
                student_match.group(1)
            )

            recommendation = (
                recommend_building(
                    students,
                    detected_hour
                )
            )

            formatted_hour = datetime.strptime(
                f"{detected_hour}:00",
                "%H:%M"
            ).strftime(
                "%I:%M %p"
            )

            if recommendation:

                building = (
                    recommendation["building"]
                )

                return jsonify({

                    "answer":
                        f"I recommend the "
                        f"<strong>{building}</strong> for "
                        f"<strong>{students} students</strong>. "
                        f"It has a capacity of "
                        f"<strong>{recommendation['capacity']}</strong> "
                        f"and is predicted to be at only "
                        f"<strong>{recommendation['occupancy']:.0f}% "
                        f"occupancy</strong> at "
                        f"<strong>{formatted_hour}</strong>. "
                        f"Approximately "
                        f"<strong>{recommendation['available']} "
                        f"spaces</strong> are available.",

                    "building":
                        building,

                    "occupancy":
                        recommendation["occupancy"],

                    "capacity":
                        recommendation["capacity"],

                    "available":
                        recommendation["available"],

                    "type":
                        "recommendation",

                    "time":
                        formatted_hour

                })

            else:

                return jsonify({

                    "answer":
                        f"I couldn't find a suitable campus "
                        f"location with enough available capacity "
                        f"for <strong>{students} students</strong> "
                        f"at <strong>{formatted_hour}</strong>.",

                    "building":
                        None,

                    "type":
                        "none"

                })


        # =================================================
        # BUILDING-SPECIFIC QUESTIONS
        # =================================================

        detected_building = None

        building_aliases = {

            "library": "Library",

            "computer lab": "Computer Lab",

            "computer laboratory":
                "Computer Lab",

            "lab": "Computer Lab",

            "cafeteria": "Cafeteria",

            "canteen": "Cafeteria",

            "admin": "Admin Block",

            "admin block":
                "Admin Block",

            "seminar hall":
                "Seminar Hall",

            "seminar": "Seminar Hall"

        }

        for alias, building_name in building_aliases.items():

            if alias in question:

                detected_building = (
                    building_name
                )

                break


        if detected_building:

            result = (
                get_all_building_predictions(
                    detected_hour
                )
            )

            building_data = next(
                (
                    item
                    for item in result
                    if item["building"]
                    == detected_building
                ),
                None
            )

            if building_data:

                formatted_hour = datetime.strptime(
                    f"{detected_hour}:00",
                    "%H:%M"
                ).strftime(
                    "%I:%M %p"
                )

                return jsonify({

                    "answer":
                        f"The <strong>{detected_building}</strong> "
                        f"is predicted to have approximately "
                        f"<strong>{building_data['occupancy']:.0f}% "
                        f"occupancy</strong> at "
                        f"<strong>{formatted_hour}</strong>. "
                        f"Estimated occupancy is "
                        f"<strong>{building_data['people']} people</strong> "
                        f"out of a capacity of "
                        f"<strong>{building_data['capacity']}</strong>.",

                    "building":
                        detected_building,

                    "occupancy":
                        building_data["occupancy"],

                    "capacity":
                        building_data["capacity"],

                    "available":
                        building_data["available"],

                    "people":
                        building_data["people"],

                    "status":
                        building_data["status"],

                    "type":
                        "building",

                    "time":
                        formatted_hour

                })


        # =================================================
        # CROWD PREDICTION / FUTURE
        # =================================================

        if (
            "predict" in question
            or "prediction" in question
            or "future" in question
            or "next" in question
        ):

            current_result = (
                get_most_crowded_building(
                    detected_hour
                )
            )

            next_hour = (
                detected_hour + 1
            ) % 24

            next_result = (
                get_most_crowded_building(
                    next_hour
                )
            )

            current_time = datetime.strptime(
                f"{detected_hour}:00",
                "%H:%M"
            ).strftime(
                "%I:%M %p"
            )

            next_time = datetime.strptime(
                f"{next_hour}:00",
                "%H:%M"
            ).strftime(
                "%I:%M %p"
            )

            return jsonify({

                "answer":
                    f"According to the Digital Twin prediction, "
                    f"<strong>{current_result['building']}</strong> "
                    f"is currently expected to have the highest "
                    f"occupancy at <strong>{current_time}</strong> "
                    f"with approximately "
                    f"<strong>{current_result['occupancy']:.0f}%</strong>. "
                    f"At <strong>{next_time}</strong>, "
                    f"<strong>{next_result['building']}</strong> "
                    f"is predicted to reach approximately "
                    f"<strong>{next_result['occupancy']:.0f}%</strong>.",

                "building":
                    next_result["building"],

                "occupancy":
                    next_result["occupancy"],

                "type":
                    "prediction"

            })


        # =================================================
        # GENERAL CAMPUS STATUS
        # =================================================

        if (
            "campus status" in question
            or "overall occupancy" in question
            or "campus occupancy" in question
            or "how crowded is campus" in question
            or "how busy is campus" in question
        ):

            overall = (
                campus_context.get(
                    "overall_occupancy",
                    0
                )
            )

            return jsonify({

                "answer":
                    f"The current simulated campus occupancy "
                    f"is approximately "
                    f"<strong>{overall:.0f}</strong>. "
                    f"The Digital Twin is currently monitoring "
                    f"occupancy, electricity, water, parking, "
                    f"Wi-Fi, cafeteria and environmental conditions.",

                "building":
                    None,

                "occupancy":
                    overall,

                "type":
                    "campus"

            })


        # =================================================
        # HELP / DEFAULT
        # =================================================

        return jsonify({

            "answer":
                "I'm your <strong>AI Campus Assistant</strong>. "
                "I understand the Digital Twin campus simulation. "
                "You can ask me about <strong>crowd levels</strong>, "
                "<strong>occupancy predictions</strong>, "
                "<strong>building capacity</strong>, "
                "<strong>class locations</strong>, or "
                "<strong>future campus conditions</strong>.",

            "building":
                None,

            "occupancy":
                None,

            "type":
                "general"

        })


    except Exception as error:

        print(
            "AI ASSISTANT ERROR:",
            error
        )

        return jsonify({

            "answer":
                "The Campus Intelligence system encountered "
                "an error while analyzing the campus data.",

            "building":
                None,

            "error":
                str(error),

            "type":
                "error"

        }), 500


# =========================================================
# AI BUILDING DATA API
# =========================================================

@app.route("/api/buildings")
def buildings_api():

    try:

        current_hour = (
            datetime.now().hour
        )

        buildings = (
            get_all_building_predictions(
                current_hour
            )
        )

        return jsonify({

            "time":
                datetime.now().strftime(
                    "%H:%M"
                ),

            "buildings":
                buildings

        })

    except Exception as error:

        print(
            "BUILDING API ERROR:",
            error
        )

        return jsonify({

            "error":
                str(error)

        }), 500


# =========================================================
# AI BUILDING PREDICTION API
# =========================================================

@app.route("/api/building-prediction")
def building_prediction():

    try:

        hour_parameter = request.args.get(
            "hour"
        )

        if hour_parameter:

            hour = int(
                hour_parameter
            )

        else:

            hour = datetime.now().hour

        hour = max(
            0,
            min(
                hour,
                23
            )
        )

        results = (
            get_all_building_predictions(
                hour
            )
        )

        most_crowded = max(
            results,
            key=lambda x: x["occupancy"]
        )

        least_crowded = min(
            results,
            key=lambda x: x["occupancy"]
        )

        return jsonify({

            "hour":
                hour,

            "time":
                datetime.strptime(
                    f"{hour}:00",
                    "%H:%M"
                ).strftime(
                    "%I:%M %p"
                ),

            "most_crowded":
                most_crowded,

            "least_crowded":
                least_crowded,

            "buildings":
                results

        })

    except Exception as error:

        print(
            "BUILDING PREDICTION ERROR:",
            error
        )

        return jsonify({

            "error":
                str(error)

        }), 500


# =========================================================
# LOGIN
# =========================================================

@app.route("/")
def login():

    return render_template(
        "login.html"
    )


@app.route(
    "/login",
    methods=["POST"]
)
def do_login():

    username = request.form.get(
        "username"
    )

    password = request.form.get(
        "password"
    )

    if (
        username == "admin"
        and password == "admin123"
    ):

        session["user"] = username

        return redirect(
            url_for("dashboard")
        )

    return render_template(
        "login.html",
        error="Invalid username or password"
    )


@app.route("/logout")
def logout():

    session.clear()

    return redirect(
        url_for("login")
    )


# =========================================================
# DASHBOARD
# =========================================================

@app.route("/dashboard")
def dashboard():

    if "user" not in session:

        return redirect(
            url_for("login")
        )

    df = get_live_data()

    latest = df.iloc[-1]

    return render_template(

        "dashboard.html",

        occupancy=int(
            round(
                latest["occupancy"]
            )
        ),

        electricity=float(
            latest["electricity"]
        ),

        water=float(
            latest["water"]
        ),

        parking=int(
            round(
                latest["parking"]
            )
        ),

        wifi=int(
            round(
                latest["wifi"]
            )
        ),

        cafeteria=int(
            round(
                latest["cafeteria"]
            )
        ),

        temperature=float(
            latest["temperature"]
        ),

        air_quality=float(
            latest["air_quality"]
        )
    )


# =========================================================
# COMPLETE CAMPUS DATA API
# =========================================================

@app.route("/api/data")
def api_data():

    try:

        df = create_live_snapshot()

        records = df.to_dict(
            orient="records"
        )

        return jsonify(records)

    except Exception as error:

        print(
            "API DATA ERROR:",
            error
        )

        return jsonify({
            "error": str(error)
        }), 500


# =========================================================
# LATEST CAMPUS STATUS
# =========================================================

@app.route("/api/status")
def campus_status():

    try:

        df = get_live_data()

        latest = df.iloc[-1]

        if latest["occupancy"] >= 800:

            occupancy_status = "High"

        elif latest["occupancy"] >= 500:

            occupancy_status = "Medium"

        else:

            occupancy_status = "Normal"

        if latest["parking"] >= 90:

            parking_status = "High"

        elif latest["parking"] >= 70:

            parking_status = "Warning"

        else:

            parking_status = "Normal"

        if latest["electricity"] >= 120:

            electricity_status = "High"

        elif latest["electricity"] >= 90:

            electricity_status = "Warning"

        else:

            electricity_status = "Normal"

        if latest["water"] >= 500:

            water_status = "High"

        elif latest["water"] >= 400:

            water_status = "Warning"

        else:

            water_status = "Normal"

        if latest["wifi"] >= 650:

            wifi_status = "High"

        elif latest["wifi"] >= 400:

            wifi_status = "Medium"

        else:

            wifi_status = "Normal"

        if latest["cafeteria"] >= 150:

            cafeteria_status = "High"

        elif latest["cafeteria"] >= 100:

            cafeteria_status = "Busy"

        else:

            cafeteria_status = "Normal"

        if (
            latest["temperature"] >= 30
            or latest["air_quality"] >= 100
        ):

            environment_status = "Poor"

        elif (
            latest["temperature"] >= 28
            or latest["air_quality"] >= 70
        ):

            environment_status = "Moderate"

        else:

            environment_status = "Good"

        return jsonify({

            "time":
                str(latest["time"]),

            "occupancy": {

                "value": int(
                    round(
                        latest["occupancy"]
                    )
                ),

                "status":
                    occupancy_status
            },

            "electricity": {

                "value": float(
                    latest["electricity"]
                ),

                "status":
                    electricity_status
            },

            "water": {

                "value": float(
                    latest["water"]
                ),

                "status":
                    water_status
            },

            "parking": {

                "value": int(
                    round(
                        latest["parking"]
                    )
                ),

                "status":
                    parking_status
            },

            "wifi": {

                "value": int(
                    round(
                        latest["wifi"]
                    )
                ),

                "status":
                    wifi_status
            },

            "cafeteria": {

                "value": int(
                    round(
                        latest["cafeteria"]
                    )
                ),

                "status":
                    cafeteria_status
            },

            "environment": {

                "temperature": float(
                    latest["temperature"]
                ),

                "air_quality": float(
                    latest["air_quality"]
                ),

                "status":
                    environment_status
            }

        })

    except Exception as error:

        print(
            "STATUS ERROR:",
            error
        )

        return jsonify({
            "error": str(error)
        }), 500


# =========================================================
# USAGE PATTERN ANALYSIS
# =========================================================

@app.route("/api/patterns")
def usage_patterns():

    try:

        df = load_data()

        results = {}

        metrics = [
            "occupancy",
            "electricity",
            "water",
            "parking",
            "wifi",
            "cafeteria"
        ]

        for metric in metrics:

            max_index = df[
                metric
            ].idxmax()

            results[metric] = {

                "peak_time": str(
                    df.loc[
                        max_index,
                        "time"
                    ]
                ),

                "peak_value": round(
                    float(
                        df.loc[
                            max_index,
                            metric
                        ]
                    ),
                    2
                ),

                "average": round(
                    float(
                        df[metric].mean()
                    ),
                    2
                )
            }

        temperature_index = df[
            "temperature"
        ].idxmax()

        air_quality_index = df[
            "air_quality"
        ].idxmax()

        results["environment"] = {

            "highest_temperature": {

                "time": str(
                    df.loc[
                        temperature_index,
                        "time"
                    ]
                ),

                "value": float(
                    df.loc[
                        temperature_index,
                        "temperature"
                    ]
                )
            },

            "highest_air_quality_index": {

                "time": str(
                    df.loc[
                        air_quality_index,
                        "time"
                    ]
                ),

                "value": float(
                    df.loc[
                        air_quality_index,
                        "air_quality"
                    ]
                )
            }
        }

        return jsonify(
            results
        )

    except Exception as error:

        print(
            "PATTERN ERROR:",
            error
        )

        return jsonify({
            "error": str(error)
        }), 500


# =========================================================
# ELECTRICITY PREDICTION
# =========================================================

@app.route("/api/prediction")
def prediction():

    try:

        df = load_data()

        X = np.arange(
            len(df)
        ).reshape(-1, 1)

        y = df[
            "electricity"
        ].values

        model = LinearRegression()

        model.fit(
            X,
            y
        )

        next_index = np.array([
            [len(df)]
        ])

        prediction_value = model.predict(
            next_index
        )[0]

        prediction_value = max(
            0,
            prediction_value
        )

        return jsonify({

            "prediction": round(
                float(
                    prediction_value
                ),
                2
            ),

            "unit": "kWh",

            "based_on":
                "Historical campus electricity data"

        })

    except Exception as error:

        print(
            "PREDICTION ERROR:",
            error
        )

        return jsonify({
            "error": str(error)
        }), 500


# =========================================================
# SMART PARKING PREDICTION
# =========================================================

@app.route("/api/parking-prediction")
def parking_prediction():

    try:

        capacity = PARKING_A_CAPACITY
        parking_name = "Parking A"

        df = get_live_data()

        if df.empty:

            return jsonify({
                "error": "Campus data not available"
            }), 500

        latest = df.iloc[-1]

        current = int(
            round(
                float(
                    latest["parking"]
                )
            )
        )

        current = max(
            0,
            min(
                current,
                capacity
            )
        )

        current_available = (
            capacity - current
        )

        current_availability = round(
            (
                current_available /
                capacity
            ) * 100,
            2
        )

        historical_df = load_data()

        parking_values = pd.to_numeric(
            historical_df["parking"],
            errors="coerce"
        ).dropna()

        if len(parking_values) >= 2:

            X = np.arange(
                len(parking_values)
            ).reshape(-1, 1)

            y = parking_values.values

            model = LinearRegression()

            model.fit(
                X,
                y
            )

            last_index = len(
                parking_values
            ) - 1

            prediction_30_raw = model.predict(
                [[last_index + 0.5]]
            )[0]

            prediction_60_raw = model.predict(
                [[last_index + 1.0]]
            )[0]

        else:

            prediction_30_raw = current
            prediction_60_raw = current

        prediction_30 = int(
            round(
                max(
                    0,
                    min(
                        prediction_30_raw,
                        capacity
                    )
                )
            )
        )

        prediction_60 = int(
            round(
                max(
                    0,
                    min(
                        prediction_60_raw,
                        capacity
                    )
                )
            )
        )

        available_30 = (
            capacity - prediction_30
        )

        available_60 = (
            capacity - prediction_60
        )

        expected_availability = round(
            (
                available_60 /
                capacity
            ) * 100,
            2
        )

        occupancy_percentage = round(
            (
                current /
                capacity
            ) * 100,
            2
        )

        if occupancy_percentage >= 90:

            status = "Near Full"
            status_level = "danger"
            status_type = "danger"

        elif occupancy_percentage >= 70:

            status = "Busy"
            status_level = "warning"
            status_type = "warning"

        elif occupancy_percentage >= 50:

            status = "Moderate"
            status_level = "moderate"
            status_type = "moderate"

        else:

            status = "Available"
            status_level = "normal"
            status_type = "normal"

        if expected_availability >= 50:

            recommendation = (
                f"{parking_name} Available"
            )

        elif expected_availability >= 20:

            recommendation = (
                f"{parking_name} Limited Availability"
            )

        else:

            recommendation = (
                f"{parking_name} Nearly Full - "
                f"Use Parking B"
            )

        return jsonify({

            "parking_name":
                parking_name,

            "capacity":
                capacity,

            "current":
                current,

            "current_text":
                f"{current} / {capacity}",

            "current_available":
                current_available,

            "current_availability":
                current_availability,

            "prediction_30":
                prediction_30,

            "prediction_30_text":
                f"{prediction_30} / {capacity}",

            "available_30":
                available_30,

            "prediction_60":
                prediction_60,

            "prediction_60_text":
                f"{prediction_60} / {capacity}",

            "available_60":
                available_60,

            "expected_availability":
                expected_availability,

            "occupancy_percentage":
                occupancy_percentage,

            "status":
                status,

            "status_level":
                status_level,

            "status_type":
                status_type,

            "recommendation":
                recommendation,

            "current_time":
                str(latest["time"]),

            "message":
                "Parking prediction generated using historical campus parking data."

        })

    except Exception as error:

        print(
            "PARKING PREDICTION ERROR:",
            error
        )

        return jsonify({

            "error":
                str(error)

        }), 500


# =========================================================
# ANOMALY DETECTION
# =========================================================

@app.route("/api/anomaly")
def anomaly():

    try:

        df = load_data()

        anomalies = []

        metrics = [
            "electricity",
            "water",
            "occupancy",
            "parking",
            "wifi",
            "cafeteria"
        ]

        for metric in metrics:

            mean = df[
                metric
            ].mean()

            std = df[
                metric
            ].std()

            threshold = mean + (
                2 * std
            )

            abnormal_rows = df[
                df[metric] > threshold
            ]

            for _, row in abnormal_rows.iterrows():

                anomalies.append({

                    "time": str(
                        row["time"]
                    ),

                    "metric":
                        metric,

                    "value": round(
                        float(
                            row[metric]
                        ),
                        2
                    ),

                    "threshold": round(
                        float(
                            threshold
                        ),
                        2
                    )
                })

        return jsonify({

            "count":
                len(anomalies),

            "anomalies":
                anomalies

        })

    except Exception as error:

        print(
            "ANOMALY ERROR:",
            error
        )

        return jsonify({
            "error": str(error)
        }), 500


# =========================================================
# ALERTS
# =========================================================

@app.route("/api/alerts")
def alerts():

    try:

        df = get_live_data()

        latest = df.iloc[-1]

        alerts_list = []

        if latest["occupancy"] >= 800:

            alerts_list.append({

                "type":
                    "warning",

                "title":
                    "High Occupancy",

                "message":
                    "Campus occupancy is very high."
            })

        if latest["parking"] >= 90:

            alerts_list.append({

                "type":
                    "danger",

                "title":
                    "Parking Almost Full",

                "message":
                    "Parking occupancy has reached a critical level."
            })

        if latest["electricity"] >= 120:

            alerts_list.append({

                "type":
                    "danger",

                "title":
                    "High Electricity Usage",

                "message":
                    "Electricity consumption is unusually high."
            })

        if latest["water"] >= 500:

            alerts_list.append({

                "type":
                    "warning",

                "title":
                    "High Water Usage",

                "message":
                    "Water consumption is above normal."
            })

        if latest["wifi"] >= 650:

            alerts_list.append({

                "type":
                    "warning",

                "title":
                    "High Wi-Fi Usage",

                "message":
                    "Campus network usage is currently very high."
            })

        if latest["cafeteria"] >= 150:

            alerts_list.append({

                "type":
                    "warning",

                "title":
                    "Cafeteria Busy",

                "message":
                    "Cafeteria demand is currently high."
            })

        if (
            latest["temperature"] >= 30
            or latest["air_quality"] >= 100
        ):

            alerts_list.append({

                "type":
                    "warning",

                "title":
                    "Environmental Alert",

                "message":
                    "Environmental conditions require attention."
            })

        if not alerts_list:

            alerts_list.append({

                "type":
                    "normal",

                "title":
                    "Campus Systems Normal",

                "message":
                    "No critical campus conditions detected."
            })

        return jsonify(
            alerts_list
        )

    except Exception as error:

        print(
            "ALERT ERROR:",
            error
        )

        return jsonify({
            "error": str(error)
        }), 500


# =========================================================
# RECOMMENDATIONS
# =========================================================

@app.route("/api/recommendations")
def recommendations():

    try:

        df = get_live_data()

        latest = df.iloc[-1]

        recommendations_list = []

        if latest["electricity"] >= 120:

            recommendations_list.append({

                "category":
                    "Energy",

                "recommendation":
                    "Reduce electricity usage by switching off unused equipment and lighting."
            })

        if latest["parking"] >= 90:

            recommendations_list.append({

                "category":
                    "Parking",

                "recommendation":
                    "Parking is nearly full. Redirect vehicles to alternate parking areas."
            })

        if latest["water"] >= 500:

            recommendations_list.append({

                "category":
                    "Water",

                "recommendation":
                    "Water consumption is high. Check high-consumption zones for possible wastage."
            })

        if latest["occupancy"] >= 800:

            recommendations_list.append({

                "category":
                    "Occupancy",

                "recommendation":
                    "Campus occupancy is high. Monitor crowded buildings and manage space usage."
            })

        if latest["wifi"] >= 650:

            recommendations_list.append({

                "category":
                    "Wi-Fi",

                "recommendation":
                    "Network usage is high. Monitor bandwidth consumption and prioritize essential services."
            })

        if latest["cafeteria"] >= 150:

            recommendations_list.append({

                "category":
                    "Cafeteria",

                "recommendation":
                    "Cafeteria demand is high. Consider increasing service capacity during peak hours."
            })

        if (
            latest["temperature"] >= 30
            or latest["air_quality"] >= 100
        ):

            recommendations_list.append({

                "category":
                    "Environment",

                "recommendation":
                    "Environmental conditions require monitoring and improved ventilation."
            })

        if not recommendations_list:

            recommendations_list.append({

                "category":
                    "General",

                "recommendation":
                    "Campus resources are operating within normal levels."
            })

        return jsonify(
            recommendations_list
        )

    except Exception as error:

        print(
            "RECOMMENDATION ERROR:",
            error
        )

        return jsonify({
            "error": str(error)
        }), 500


# =========================================================
# DECISION SUPPORT
# =========================================================

@app.route("/api/decision-support")
def decision_support():

    try:

        df = get_live_data()

        latest = df.iloc[-1]

        decisions = []

        priority_score = 0

        if latest["electricity"] >= 120:

            priority_score = max(
                priority_score,
                3
            )

            decisions.append(
                "Prioritize energy consumption reduction."
            )

        if latest["parking"] >= 90:

            priority_score = max(
                priority_score,
                3
            )

            decisions.append(
                "Activate alternate parking management."
            )

        if latest["occupancy"] >= 800:

            priority_score = max(
                priority_score,
                3
            )

            decisions.append(
                "Monitor high occupancy areas."
            )

        if latest["water"] >= 500:

            priority_score = max(
                priority_score,
                2
            )

            decisions.append(
                "Review water consumption."
            )

        if latest["wifi"] >= 650:

            priority_score = max(
                priority_score,
                2
            )

            decisions.append(
                "Monitor network bandwidth usage."
            )

        if latest["cafeteria"] >= 150:

            priority_score = max(
                priority_score,
                2
            )

            decisions.append(
                "Increase cafeteria service capacity during peak demand."
            )

        if (
            latest["temperature"] >= 30
            or latest["air_quality"] >= 100
        ):

            priority_score = max(
                priority_score,
                2
            )

            decisions.append(
                "Review environmental conditions and improve ventilation."
            )

        if priority_score >= 3:

            priority = "High"

        elif priority_score == 2:

            priority = "Medium"

        else:

            priority = "Low"

        if not decisions:

            decisions.append(
                "Campus resources are operating normally."
            )

        return jsonify({

            "priority":
                priority,

            "decisions":
                decisions

        })

    except Exception as error:

        print(
            "DECISION ERROR:",
            error
        )

        return jsonify({
            "error": str(error)
        }), 500


# =========================================================
# HEALTH CHECK
# =========================================================

@app.route("/api/health")
def health():

    try:

        df = load_data()

        return jsonify({

            "status":
                "Online",

            "records":
                len(df),

            "data_file":
                DATA_FILE,

            "message":
                "Digital Twin Campus system is running successfully."

        })

    except Exception as error:

        return jsonify({

            "status":
                "Error",

            "message":
                str(error)

        }), 500


# =========================================================
# RUN APPLICATION
# =========================================================

if __name__ == "__main__":

    print("=" * 60)

    print(
        "DIGITAL TWIN CAMPUS"
    )

    print("=" * 60)

    print(
        "Data file:",
        DATA_FILE
    )

    print(
        "Starting Flask server..."
    )

    print(
        "Open: http://127.0.0.1:5000"
    )

    print(
        "AI Assistant API: /api/ai-assistant"
    )

    print(
        "Building API: /api/buildings"
    )

    print(
        "Building Prediction: /api/building-prediction"
    )

    print("=" * 60)

    app.run(
        debug=True
    )