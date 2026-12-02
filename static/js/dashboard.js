/* =========================================================
   DIGITAL TWIN CAMPUS
   FINAL DASHBOARD JAVASCRIPT
========================================================= */

let campusData = [];
let autoRefreshTimer = null;

let electricityChart = null;
let occupancyChart = null;


/* =========================================================
   MAIN DASHBOARD LOADER
========================================================= */

async function loadDashboardData() {

    try {

        const response = await fetch("/api/data");

        if (!response.ok) {
            throw new Error(
                "Campus data API error: " + response.status
            );
        }

        const data = await response.json();

        console.log("Campus API Data:", data);

        if (!Array.isArray(data) || data.length === 0) {
            throw new Error("No campus data received");
        }

        campusData = data;


        /* =============================================
           UPDATE DASHBOARD
        ============================================= */

        updateStatistics();

        updateDigitalTwinMap();

        await loadCampusStatus();

        await loadUsagePatterns();

        await loadPrediction();

        await loadParkingPrediction();

        await loadAnomalies();

        await loadAlerts();

        await loadRecommendations();

        await loadDecisionSupport();


        /* =============================================
           CHARTS
        ============================================= */

        createElectricityChart();

        createOccupancyChart();


        /* =============================================
           LIVE STATUS
        ============================================= */

        updateLiveStatus(true);


        console.log(
            "✅ Dashboard loaded successfully"
        );

    }

    catch (error) {

        console.error(
            "❌ Dashboard loading error:",
            error
        );

        updateLiveStatus(false);

        showErrorState();

    }

}


/* =========================================================
   UPDATE KPI CARDS
========================================================= */

function updateStatistics() {

    if (!campusData.length) return;


    const latest =
        campusData[campusData.length - 1];


    setText(
        "occupancyValue",
        Math.round(Number(latest.occupancy))
    );


    setText(
        "electricityValue",
        formatNumber(latest.electricity) + " kWh"
    );


    setText(
        "waterValue",
        formatNumber(latest.water) + " L"
    );


    setText(
        "parkingValue",
        Math.round(Number(latest.parking))
    );


    setText(
        "wifiValue",
        Math.round(Number(latest.wifi))
    );


    setText(
        "cafeteriaValue",
        Math.round(Number(latest.cafeteria))
    );


    setText(
        "temperatureValue",
        formatNumber(latest.temperature) + " °C"
    );


    setText(
        "airQualityValue",
        formatNumber(latest.air_quality)
    );

}


/* =========================================================
   CAMPUS RESOURCE STATUS
========================================================= */

async function loadCampusStatus() {

    try {

        const response =
            await fetch("/api/status");


        if (!response.ok) {

            throw new Error(
                "Status API failed"
            );

        }


        const data =
            await response.json();


        console.log(
            "Campus Status:",
            data
        );


        if (data.error) {

            throw new Error(
                data.error
            );

        }


        /* =============================================
           OCCUPANCY
        ============================================= */

        if (data.occupancy) {

            updateStatusCard(
                "occupancyStatus",
                data.occupancy.status
            );

            setText(
                "resourceOccupancy",
                data.occupancy.value
            );

        }


        /* =============================================
           ELECTRICITY
        ============================================= */

        if (data.electricity) {

            updateStatusCard(
                "electricityStatus",
                data.electricity.status
            );

            setText(
                "resourceElectricity",
                formatNumber(
                    data.electricity.value
                ) + " kWh"
            );

        }


        /* =============================================
           WATER
        ============================================= */

        if (data.water) {

            updateStatusCard(
                "waterStatus",
                data.water.status
            );

            setText(
                "resourceWater",
                formatNumber(
                    data.water.value
                ) + " L"
            );

        }


        /* =============================================
           PARKING
        ============================================= */

        if (data.parking) {

            updateStatusCard(
                "parkingStatus",
                data.parking.status
            );

            setText(
                "resourceParking",
                data.parking.value
            );

        }


        /* =============================================
           WI-FI
        ============================================= */

        if (data.wifi) {

            updateStatusCard(
                "wifiStatus",
                data.wifi.status
            );

            setText(
                "resourceWifi",
                data.wifi.value
            );

        }


        /* =============================================
           CAFETERIA
        ============================================= */

        if (data.cafeteria) {

            updateStatusCard(
                "cafeteriaStatus",
                data.cafeteria.status
            );

            setText(
                "resourceCafeteria",
                data.cafeteria.value
            );

        }


        /* =============================================
           ENVIRONMENT
        ============================================= */

        if (data.environment) {

            updateStatusCard(
                "environmentStatus",
                data.environment.status
            );

            setText(
                "resourceEnvironment",
                data.environment.temperature +
                " °C | AQI " +
                data.environment.air_quality
            );

        }

    }

    catch (error) {

        console.error(
            "❌ Status loading error:",
            error
        );

    }

}


/* =========================================================
   STATUS CARD HELPER
========================================================= */

function updateStatusCard(
    id,
    value
) {

    const element =
        document.getElementById(id);


    if (!element) return;


    element.textContent =
        value;


    element.classList.remove(
        "normal",
        "warning",
        "danger",
        "status-normal",
        "status-warning",
        "status-danger"
    );


    const text =
        String(value).toLowerCase();


    if (
        text.includes("high") ||
        text.includes("poor") ||
        text.includes("critical") ||
        text.includes("near full")
    ) {

        element.classList.add(
            "status-danger"
        );

    }

    else if (
        text.includes("warning") ||
        text.includes("medium") ||
        text.includes("moderate") ||
        text.includes("busy")
    ) {

        element.classList.add(
            "status-warning"
        );

    }

    else {

        element.classList.add(
            "status-normal"
        );

    }

}


/* =========================================================
   ELECTRICITY CHART
========================================================= */

function createElectricityChart() {

    const canvas =
        document.getElementById(
            "electricityChart"
        );


    if (
        !canvas ||
        !campusData.length ||
        typeof Chart === "undefined"
    ) {

        return;

    }


    if (electricityChart) {

        electricityChart.destroy();

        electricityChart = null;

    }


    electricityChart =
        new Chart(
            canvas,
            {

                type: "line",

                data: {

                    labels:
                        campusData.map(
                            item => item.time
                        ),

                    datasets: [{

                        label:
                            "Electricity (kWh)",

                        data:
                            campusData.map(
                                item =>
                                    Number(
                                        item.electricity
                                    )
                            ),

                        borderWidth: 3,

                        tension: 0.4,

                        fill: true

                    }]

                },

                options: {

                    responsive: true,

                    maintainAspectRatio: false,

                    interaction: {

                        intersect: false,

                        mode: "index"

                    },

                    plugins: {

                        legend: {

                            display: true

                        }

                    },

                    scales: {

                        y: {

                            beginAtZero: true,

                            title: {

                                display: true,

                                text: "kWh"

                            }

                        },

                        x: {

                            title: {

                                display: true,

                                text: "Time"

                            }

                        }

                    }

                }

            }
        );

}


/* =========================================================
   OCCUPANCY CHART
========================================================= */

function createOccupancyChart() {

    const canvas =
        document.getElementById(
            "occupancyChart"
        );


    if (
        !canvas ||
        !campusData.length ||
        typeof Chart === "undefined"
    ) {

        return;

    }


    if (occupancyChart) {

        occupancyChart.destroy();

        occupancyChart = null;

    }


    occupancyChart =
        new Chart(
            canvas,
            {

                type: "bar",

                data: {

                    labels:
                        campusData.map(
                            item => item.time
                        ),

                    datasets: [{

                        label:
                            "Campus Occupancy",

                        data:
                            campusData.map(
                                item =>
                                    Number(
                                        item.occupancy
                                    )
                            ),

                        borderWidth: 1

                    }]

                },

                options: {

                    responsive: true,

                    maintainAspectRatio: false,

                    plugins: {

                        legend: {

                            display: true

                        }

                    },

                    scales: {

                        y: {

                            beginAtZero: true,

                            title: {

                                display: true,

                                text: "People"

                            }

                        },

                        x: {

                            title: {

                                display: true,

                                text: "Time"

                            }

                        }

                    }

                }

            }
        );

}


/* =========================================================
   USAGE PATTERN ANALYSIS
========================================================= */

async function loadUsagePatterns() {

    try {

        const response =
            await fetch(
                "/api/patterns"
            );


        if (!response.ok) {

            throw new Error(
                "Pattern API failed: " +
                response.status
            );

        }


        const data =
            await response.json();


        console.log(
            "Usage Patterns:",
            data
        );


        updatePatternCard(
            "peakOccupancy",
            data.occupancy
        );


        updatePatternCard(
            "peakElectricity",
            data.electricity
        );


        updatePatternCard(
            "peakWater",
            data.water
        );


        updatePatternCard(
            "peakParking",
            data.parking
        );


        updatePatternCard(
            "peakWifi",
            data.wifi
        );


        updatePatternCard(
            "peakCafeteria",
            data.cafeteria
        );

    }

    catch (error) {

        console.error(
            "Usage pattern loading error:",
            error
        );

    }

}


/* =========================================================
   PATTERN CARD UPDATE
========================================================= */

function updatePatternCard(
    id,
    data
) {

    if (!data) return;


    const mainValue =
        document.getElementById(id);


    const timeValue =
        document.getElementById(
            id + "Time"
        );


    const averageValue =
        document.getElementById(
            id + "Avg"
        );


    if (mainValue) {

        mainValue.textContent =
            formatMetricValue(
                id,
                data.peak_value
            );

    }


    if (timeValue) {

        timeValue.textContent =
            data.peak_time || "--";

    }


    if (averageValue) {

        averageValue.textContent =
            formatMetricValue(
                id,
                data.average
            );

    }

}


/* =========================================================
   FORMAT PATTERN VALUES
========================================================= */

function formatMetricValue(
    id,
    value
) {

    const numericValue =
        Number(value);


    if (
        Number.isNaN(numericValue)
    ) {

        return value;

    }


    if (
        id === "peakElectricity"
    ) {

        return (
            numericValue.toFixed(1) +
            " kWh"
        );

    }


    if (
        id === "peakWater"
    ) {

        return (
            numericValue.toFixed(1) +
            " L"
        );

    }


    if (
        id === "peakOccupancy"
    ) {

        return (
            Math.round(
                numericValue
            ) +
            " users"
        );

    }


    if (
        id === "peakParking"
    ) {

        return (
            Math.round(
                numericValue
            ) +
            " slots"
        );

    }


    if (
        id === "peakWifi"
    ) {

        return (
            Math.round(
                numericValue
            ) +
            " users"
        );

    }


    if (
        id === "peakCafeteria"
    ) {

        return (
            Math.round(
                numericValue
            ) +
            " users"
        );

    }


    return numericValue.toFixed(1);

}


/* =========================================================
   ML PREDICTION
========================================================= */

async function loadPrediction() {

    try {

        const response =
            await fetch(
                "/api/prediction"
            );


        if (!response.ok) {

            throw new Error(
                "Prediction API failed"
            );

        }


        const data =
            await response.json();


        console.log(
            "ML Prediction:",
            data
        );


        if (data.error) {

            throw new Error(
                data.error
            );

        }


        setText(
            "predictionValue",
            formatNumber(
                data.prediction
            ) +
            " " +
            data.unit
        );

    }

    catch (error) {

        console.error(
            "❌ Prediction error:",
            error
        );


        setText(
            "predictionValue",
            "Unavailable"
        );

    }

}


/* =========================================================
   🚗 SMART PARKING PREDICTION
   FINAL VERSION
========================================================= */

async function loadParkingPrediction() {

    try {

        const response =
            await fetch(
                "/api/parking-prediction"
            );


        if (!response.ok) {

            throw new Error(
                "Parking API failed: " +
                response.status
            );

        }


        const data =
            await response.json();


        console.log(
            "🚗 Parking Prediction API:",
            data
        );


        if (data.error) {

            throw new Error(
                data.error
            );

        }


        /* =====================================================
           PARKING A - CURRENT
        ===================================================== */

        const current =
            document.getElementById(
                "parkingCurrent"
            );


        if (current) {

            current.textContent =
                data.current_text ||
                (
                    `${data.current} / ${data.capacity}`
                );

        }


        /* =====================================================
           PARKING A - 30 MIN PREDICTION
        ===================================================== */

        const parking30 =
            document.getElementById(
                "parking30"
            );


        if (parking30) {

            parking30.textContent =
                data.prediction_30_text ||
                (
                    `${data.prediction_30} / ${data.capacity}`
                );

        }


        /* =====================================================
           PARKING A - 60 MIN PREDICTION
        ===================================================== */

        const parking60 =
            document.getElementById(
                "parking60"
            );


        if (parking60) {

            parking60.textContent =
                data.prediction_60_text ||
                (
                    `${data.prediction_60} / ${data.capacity}`
                );

        }


        /* =====================================================
           PARKING STATUS
        ===================================================== */

        const statusBadge =
            document.getElementById(
                "parkingStatusBadge"
            );


        const statusDot =
            document.getElementById(
                "parkingStatusDot"
            );


        const statusLevel =
            String(
                data.status_level ||
                data.status_type ||
                "normal"
            ).toLowerCase();


        if (statusBadge) {

            statusBadge.textContent =
                data.status || "Unknown";


            statusBadge.classList.remove(
                "danger",
                "warning",
                "moderate",
                "normal",
                "status-danger",
                "status-warning",
                "status-normal"
            );


            if (
                statusLevel === "danger"
            ) {

                statusBadge.classList.add(
                    "danger"
                );

            }

            else if (
                statusLevel === "warning"
            ) {

                statusBadge.classList.add(
                    "warning"
                );

            }

            else if (
                statusLevel === "moderate"
            ) {

                statusBadge.classList.add(
                    "moderate"
                );

            }

            else {

                statusBadge.classList.add(
                    "normal"
                );

            }

        }


        /* =====================================================
           STATUS DOT
        ===================================================== */

        if (statusDot) {

            statusDot.classList.remove(
                "dot-danger",
                "dot-warning",
                "dot-moderate",
                "dot-normal"
            );


            if (
                statusLevel === "danger"
            ) {

                statusDot.classList.add(
                    "dot-danger"
                );

            }

            else if (
                statusLevel === "warning"
            ) {

                statusDot.classList.add(
                    "dot-warning"
                );

            }

            else if (
                statusLevel === "moderate"
            ) {

                statusDot.classList.add(
                    "dot-moderate"
                );

            }

            else {

                statusDot.classList.add(
                    "dot-normal"
                );

            }

        }


        /* =====================================================
           AI RECOMMENDATION
        ===================================================== */

        const recommendation =
            document.getElementById(
                "parkingRecommendation"
            );


        if (recommendation) {

            recommendation.textContent =
                data.recommendation ||
                "No recommendation available";

        }


        /* =====================================================
           EXPECTED AVAILABILITY
           
           IMPORTANT:
           Flask API sends:
           
           data.expected_availability
           
           NOT:
           
           data.parking_b_availability
        ===================================================== */

        const parkingB =
            document.getElementById(
                "parkingBAvailability"
            );


        if (parkingB) {

            if (
                data.expected_availability !==
                undefined &&
                data.expected_availability !==
                null
            ) {

                parkingB.textContent =
                    formatAvailability(
                        data.expected_availability
                    );

            }

            else {

                parkingB.textContent =
                    "—";

            }

        }


        /* =====================================================
           OPTIONAL EXPECTED AVAILABILITY LABEL
           
           If your HTML has a separate element for the label/value,
           these IDs will also be updated automatically.
        ===================================================== */

        setText(
            "expectedAvailability",
            formatAvailability(
                data.expected_availability
            )
        );


        setText(
            "parkingExpectedAvailability",
            formatAvailability(
                data.expected_availability
            )
        );


        /* =====================================================
           OPTIONAL PARKING AVAILABLE SLOTS
        ===================================================== */

        setText(
            "parkingCurrentAvailable",
            data.current_available !== undefined
                ? data.current_available
                : "—"
        );


        setText(
            "parking30Available",
            data.available_30 !== undefined
                ? data.available_30
                : "—"
        );


        setText(
            "parking60Available",
            data.available_60 !== undefined
                ? data.available_60
                : "—"
        );


        /* =====================================================
           OPTIONAL PARKING OCCUPANCY %
        ===================================================== */

        setText(
            "parkingOccupancyPercentage",
            data.occupancy_percentage !== undefined
                ? formatAvailability(
                    data.occupancy_percentage
                )
                : "—"
        );


        /* =====================================================
           OPTIONAL PARKING NAME
        ===================================================== */

        const parkingTitle =
            document.querySelector(
                ".parking-a-title"
            );


        if (
            parkingTitle &&
            data.parking_name
        ) {

            parkingTitle.textContent =
                data.parking_name.toUpperCase();

        }


        /* =====================================================
           DEBUG INFORMATION
        ===================================================== */

        console.log(
            "Parking Current:",
            data.current
        );

        console.log(
            "Parking Current Available:",
            data.current_available
        );

        console.log(
            "Parking 30 min:",
            data.prediction_30
        );

        console.log(
            "Parking 30 min Available:",
            data.available_30
        );

        console.log(
            "Parking 60 min:",
            data.prediction_60
        );

        console.log(
            "Parking 60 min Available:",
            data.available_60
        );

        console.log(
            "Expected Availability:",
            data.expected_availability
        );

        console.log(
            "Parking Status:",
            data.status
        );

        console.log(
            "Parking Recommendation:",
            data.recommendation
        );


        console.log(
            "✅ Parking prediction updated successfully"
        );

    }

    catch (error) {

        console.error(
            "❌ Parking Prediction Error:",
            error
        );


        setText(
            "parkingCurrent",
            "Unavailable"
        );


        setText(
            "parking30",
            "Unavailable"
        );


        setText(
            "parking60",
            "Unavailable"
        );


        setText(
            "parkingStatusBadge",
            "Unavailable"
        );


        setText(
            "parkingRecommendation",
            "Parking prediction unavailable"
        );


        setText(
            "parkingBAvailability",
            "—"
        );


        setText(
            "expectedAvailability",
            "—"
        );


        setText(
            "parkingExpectedAvailability",
            "—"
        );

    }

}


/* =========================================================
   AVAILABILITY FORMATTER
========================================================= */

function formatAvailability(
    value
) {

    const number =
        Number(value);


    if (
        Number.isNaN(number)
    ) {

        return "—";

    }


    return (
        number.toFixed(2) +
        "%"
    );

}


/* =========================================================
   ANOMALY DETECTION
========================================================= */

async function loadAnomalies() {

    try {

        const response =
            await fetch(
                "/api/anomaly"
            );


        if (!response.ok) {

            throw new Error(
                "Anomaly API failed"
            );

        }


        const data =
            await response.json();


        console.log(
            "Anomaly Data:",
            data
        );


        if (data.error) {

            throw new Error(
                data.error
            );

        }


        setText(
            "anomalyCount",
            data.count
        );


        const anomalyList =
            document.getElementById(
                "anomalyList"
            );


        const anomalyMessage =
            document.getElementById(
                "anomalyMessage"
            );


        if (!anomalyList) return;


        if (
            !data.anomalies ||
            data.anomalies.length === 0
        ) {

            anomalyList.innerHTML = `

                <div class="anomaly-normal">

                    ✅ No unusual campus
                    usage detected.

                </div>

            `;


            if (anomalyMessage) {

                anomalyMessage.textContent =
                    "All monitored campus resources are operating within the expected historical range.";

            }


            return;

        }


        if (anomalyMessage) {

            anomalyMessage.textContent =
                `${data.count} unusual campus condition(s) detected from historical data.`;

        }


        anomalyList.innerHTML =
            data.anomalies.map(
                item => `

                    <div class="anomaly-item">

                        <strong>
                            ${capitalize(item.metric)}
                        </strong>

                        <span>
                            ${item.time}
                            —
                            ${formatNumber(item.value)}
                        </span>

                        <small>
                            Threshold:
                            ${formatNumber(item.threshold)}
                        </small>

                    </div>

                `
            ).join("");

    }

    catch (error) {

        console.error(
            "❌ Anomaly loading error:",
            error
        );


        setText(
            "anomalyMessage",
            "Unable to analyze campus data."
        );

    }

}


/* =========================================================
   ALERTS
========================================================= */

async function loadAlerts() {

    try {

        const response =
            await fetch(
                "/api/alerts"
            );


        if (!response.ok) {

            throw new Error(
                "Alerts API failed"
            );

        }


        const data =
            await response.json();


        console.log(
            "Campus Alerts:",
            data
        );


        if (data.error) {

            throw new Error(
                data.error
            );

        }


        const container =
            document.getElementById(
                "alertsContainer"
            );


        if (!container) return;


        container.innerHTML =
            data.map(
                alert => {

                    const icon =
                        alert.type === "danger"
                        ? "🚨"
                        : alert.type === "warning"
                        ? "⚠️"
                        : "✅";


                    return `

                        <div class="campus-alert ${alert.type}-alert">

                            <div class="alert-icon">
                                ${icon}
                            </div>

                            <div>

                                <strong>
                                    ${alert.title}
                                </strong>

                                <p>
                                    ${alert.message}
                                </p>

                            </div>

                        </div>

                    `;

                }
            ).join("");

    }

    catch (error) {

        console.error(
            "❌ Alert loading error:",
            error
        );

    }

}


/* =========================================================
   RECOMMENDATIONS
========================================================= */

async function loadRecommendations() {

    try {

        const response =
            await fetch(
                "/api/recommendations"
            );


        if (!response.ok) {

            throw new Error(
                "Recommendations API failed"
            );

        }


        const data =
            await response.json();


        console.log(
            "Recommendations:",
            data
        );


        if (data.error) {

            throw new Error(
                data.error
            );

        }


        const container =
            document.getElementById(
                "recommendationsContainer"
            );


        if (!container) return;


        container.innerHTML =
            data.map(
                item => `

                    <div class="recommendation-item">

                        <div class="recommendation-icon">
                            💡
                        </div>

                        <div>

                            <strong>
                                ${item.category}
                            </strong>

                            <p>
                                ${item.recommendation}
                            </p>

                        </div>

                    </div>

                `
            ).join("");

    }

    catch (error) {

        console.error(
            "❌ Recommendation error:",
            error
        );

    }

}


/* =========================================================
   DECISION SUPPORT
========================================================= */

async function loadDecisionSupport() {

    try {

        const response =
            await fetch(
                "/api/decision-support"
            );


        if (!response.ok) {

            throw new Error(
                "Decision Support API failed"
            );

        }


        const data =
            await response.json();


        console.log(
            "Decision Support:",
            data
        );


        if (data.error) {

            throw new Error(
                data.error
            );

        }


        const priority =
            document.getElementById(
                "decisionPriority"
            );


        if (priority) {

            priority.textContent =
                data.priority;


            priority.classList.remove(
                "low",
                "medium",
                "high",
                "status-normal",
                "status-warning",
                "status-danger"
            );


            if (
                data.priority === "High"
            ) {

                priority.classList.add(
                    "high",
                    "status-danger"
                );

            }

            else if (
                data.priority === "Medium"
            ) {

                priority.classList.add(
                    "medium",
                    "status-warning"
                );

            }

            else {

                priority.classList.add(
                    "low",
                    "status-normal"
                );

            }

        }


        const container =
            document.getElementById(
                "decisionList"
            );


        if (!container) return;


        container.innerHTML =
            data.decisions.map(
                decision => `

                    <li>
                        ${decision}
                    </li>

                `
            ).join("");

    }

    catch (error) {

        console.error(
            "❌ Decision support error:",
            error
        );

    }

}

function getTimeBasedBuildingData(buildingName) {

    const now = new Date();

    const hour = now.getHours() + now.getMinutes() / 60;

    /*
    =====================================================
    TIME BASED CAMPUS ACTIVITY
    =====================================================
    */

    let activity = 10;

    // 🌙 Night — Campus almost empty
    if (hour >= 20 || hour < 6) {
        activity = 8;
    }

    // 🌅 Morning — Students start arriving
    else if (hour >= 6 && hour < 8) {
        activity = 20;
    }

    // 🚶 Arrival — Occupancy increasing
    else if (hour >= 8 && hour < 9) {
        activity = 45;
    }

    // 🚶‍♂️ More students arrive
    else if (hour >= 9 && hour < 10) {
        activity = 70;
    }

    // 🔥 Peak classes
    else if (hour >= 10 && hour < 12) {
        activity = 92;
    }

    // 🍴 Lunch — campus activity drops
    else if (hour >= 12 && hour < 13) {
        activity = 75;
    }

    else if (hour >= 13 && hour < 14) {
        activity = 55;
    }

    // 🧪 Afternoon classes
    else if (hour >= 14 && hour < 16) {
        activity = 78;
    }

    // 🚶 Students leaving
    else if (hour >= 16 && hour < 17) {
        activity = 60;
    }

    else if (hour >= 17 && hour < 18) {
        activity = 40;
    }

    // 🌆 Evening
    else if (hour >= 18 && hour < 20) {
        activity = 22;
    }


    /*
    =====================================================
    BUILDING MULTIPLIERS
    =====================================================
    */

    const multipliers = {

        "Main Block": 0.90,

        "Library": 0.72,

        "Admin Block": 0.58,

        "Labs": 0.94,

        "Computer Lab": 1.00,

        "Hostel": 0.68,

        "Parking": 0.80,

        "Green Area": 0.45

    };


    const multiplier =
        multipliers[buildingName] || 1;


    /*
    =====================================================
    STABLE MINUTE VARIATION
    =====================================================
    */

    const minuteKey =
        Math.floor(
            now.getTime() / 60000
        );


    const variation =
        (
            (
                minuteKey +
                buildingName.length * 17
            ) % 5
        ) - 2;


    /*
    =====================================================
    OCCUPANCY
    =====================================================
    */

    let occupancy =
        Math.round(
            activity * multiplier +
            variation
        );


    occupancy =
        Math.max(
            3,
            Math.min(
                100,
                occupancy
            )
        );


    /*
    =====================================================
    MAX USERS
    =====================================================
    */

    const maxUsers = {

        "Main Block": 520,

        "Library": 210,

        "Admin Block": 90,

        "Labs": 150,

        "Computer Lab": 120,

        "Hostel": 300,

        "Parking": 145,

        "Green Area": 60

    };


    const users =
        Math.round(
            (
                maxUsers[buildingName] || 100
            ) *
            occupancy /
            100
        );


    /*
    =====================================================
    ELECTRICITY
    =====================================================
    */

    const maxElectricity = {

        "Main Block": 42,

        "Library": 24,

        "Admin Block": 18,

        "Labs": 45,

        "Computer Lab": 38,

        "Hostel": 35,

        "Parking": 12,

        "Green Area": 5

    };


    const electricity =
        Math.max(
            1,
            Math.round(
                (
                    maxElectricity[buildingName] || 20
                ) *
                (
                    0.30 +
                    occupancy / 100 * 0.70
                )
            )
        );


    /*
    =====================================================
    STATUS
    =====================================================
    */

    const status =
        getOccupancyStatus(
            occupancy
        );


    return {

        occupancy,
        electricity,
        users,
        status

    };
}


function predictWiFiLoad(
    buildingName,
    currentLoad
) {

    const now = new Date();

    const hour =
        now.getHours() +
        now.getMinutes() / 60;


    /*
    =====================================================
    TIME BASED NETWORK ACTIVITY
    =====================================================
    */

    let timeFactor = 0;


    // Night
    if (hour >= 20 || hour < 6) {

        timeFactor = -8;

    }

    // Morning arrival
    else if (hour >= 6 && hour < 9) {

        timeFactor = 4;

    }

    // Class / working hours
    else if (hour >= 9 && hour < 12) {

        timeFactor = 7;

    }

    // Lunch
    else if (hour >= 12 && hour < 14) {

        timeFactor = -3;

    }

    // Afternoon
    else if (hour >= 14 && hour < 17) {

        timeFactor = 5;

    }

    // Evening
    else if (hour >= 17 && hour < 20) {

        timeFactor = 2;

    }


    /*
    =====================================================
    BUILDING NETWORK BEHAVIOUR
    =====================================================
    */

    const buildingFactor = {

        "Admin Block": 2,

        "Library": 6,

        "Lab": 5,

        "Hostel": 4

    };


    const factor =
        buildingFactor[buildingName] || 2;


    /*
    =====================================================
    LOAD PRESSURE
    =====================================================

    Higher current load = higher chance of congestion.
    =====================================================
    */

    let pressure = 0;


    if (currentLoad >= 90) {

        pressure = 4;

    }

    else if (currentLoad >= 80) {

        pressure = 3;

    }

    else if (currentLoad >= 70) {

        pressure = 2;

    }

    else if (currentLoad >= 60) {

        pressure = 1;

    }


    /*
    =====================================================
    PREDICTION
    =====================================================
    */

    let predictedLoad =
        currentLoad +
        timeFactor +
        factor +
        pressure;


    /*
    =====================================================
    KEEP PREDICTION REALISTIC
    =====================================================
    */

    predictedLoad =
        Math.max(
            0,
            Math.min(
                100,
                Math.round(predictedLoad)
            )
        );


    /*
    =====================================================
    10 / 20 / 30 MIN FORECAST
    =====================================================
    */

    const difference =
        predictedLoad -
        currentLoad;


    const next10 =
        Math.round(
            currentLoad +
            difference * 0.35
        );


    const next20 =
        Math.round(
            currentLoad +
            difference * 0.70
        );


    const next30 =
        predictedLoad;


    /*
    =====================================================
    RISK
    =====================================================
    */

    let risk =
        "Low";


    if (next30 >= 95) {

        risk =
            "High";

    }

    else if (next30 >= 85) {

        risk =
            "Warning";

    }

    else if (next30 >= 70) {

        risk =
            "Medium";

    }


    /*
    =====================================================
    RECOMMENDATION
    =====================================================
    */

    let recommendation =
        "Network capacity is sufficient.";


    if (risk === "Medium") {

        recommendation =
            "Monitor network load closely.";

    }

    else if (risk === "Warning") {

        recommendation =
            "Prepare additional network capacity.";

    }

    else if (risk === "High") {

        recommendation =
            "High congestion risk. Consider additional bandwidth or access point.";

    }


    return {

        current: currentLoad,

        next10: next10,

        next20: next20,

        next30: next30,

        risk: risk,

        recommendation: recommendation

    };

}


function getWiFiPredictionData() {

    const buildings = {

        "Admin Block": 73,

        "Library": 89,

        "Lab": 62,

        "Hostel": 81

    };


    const predictions = {};


    Object.keys(buildings).forEach(
        function(buildingName) {

            predictions[buildingName] =
                predictWiFiLoad(
                    buildingName,
                    buildings[buildingName]
                );

        }
    );


    return predictions;

}


function getWiFiPredictionData() {

    const buildings = {

        "Admin Block": 73,

        "Library": 89,

        "Lab": 62,

        "Hostel": 81

    };

    const predictions = {};

    Object.keys(buildings).forEach(
        function(buildingName) {

            predictions[buildingName] =
                predictWiFiLoad(
                    buildingName,
                    buildings[buildingName]
                );

        }
    );

    return predictions;

}


/* =========================================================
   📶 SMART WI-FI LOAD PREDICTION
========================================================= */
function updateWiFiPrediction() {

    const wifiLoads = {
        "Admin Block": 73,
        "Library": 89,
        "Lab": 62,
        "Hostel": 81
    };

    // baaki Wi-Fi prediction code...
}
/* =========================================================
   DIGITAL TWIN MAP
   LIVE DATA VERSION
========================================================= */

function updateDigitalTwinMap() {

    if (
        !campusData ||
        campusData.length === 0
    ) {
        return;
    }


    /*
    =====================================================
    TIME BASED BUILDINGS
    =====================================================
    */

    const buildings = {

        "building-main": "Main Block",

        "building-library": "Library",

        "building-admin": "Admin Block",

        "building-labs": "Labs",

        "building-computer": "Computer Lab",

        "building-hostel": "Hostel",

        "building-parking": "Parking"

    };


    Object.entries(buildings).forEach(
        ([className, buildingName]) => {

            const data =
                getTimeBasedBuildingData(
                    buildingName
                );


            updateMapBuilding(
                className,
                data.occupancy,
                data.status
            );

        }
    );


    /*
    =====================================================
    CAFETERIA — BACKEND LIVE DATA
    =====================================================
    */

    const latest =
        campusData[
            campusData.length - 1
        ];


    const cafeteriaUsage =
        Number(
            latest.cafeteria
        ) || 0;


    let cafeteriaStatus = "Normal";


    if (cafeteriaUsage >= 150) {

        cafeteriaStatus = "High";

    }

    else if (cafeteriaUsage >= 100) {

        cafeteriaStatus = "Busy";

    }


    updateMapCafeteria(
        cafeteriaUsage,
        cafeteriaStatus
    );


    /*
    =====================================================
    ENVIRONMENT
    =====================================================
    */

    const environmentStatus =
        getEnvironmentStatus(
            Number(latest.temperature),
            Number(latest.air_quality)
        );


    updateMapEnvironment(
        environmentStatus
    );

}

/* =========================================================
   LIVE CAFETERIA MAP UPDATE
========================================================= */

function updateMapCafeteria(
    usage,
    status
) {

    const building =
        document.querySelector(
            ".building-cafeteria"
        );


    if (!building) return;


    const small =
        building.querySelector(
            "small"
        );


    const badge =
        building.querySelector(
            ".map-status"
        );


    /* =====================================================
       SHOW ACTUAL CAFETERIA DATA
    ===================================================== */

    if (small) {

        small.textContent =
            `Usage ${Math.round(usage)}`;

    }


    /* =====================================================
       STATUS BADGE
    ===================================================== */

    if (badge) {

        badge.textContent =
            status.toUpperCase();

    }


    /* =====================================================
       REMOVE OLD STATUS
    ===================================================== */

    building.classList.remove(
        "status-normal",
        "status-warning",
        "status-danger"
    );


    /* =====================================================
       APPLY STATUS
    ===================================================== */

    if (status === "High") {

        building.classList.add(
            "status-danger"
        );

    }

    else if (status === "Busy") {

        building.classList.add(
            "status-warning"
        );

    }

    else {

        building.classList.add(
            "status-normal"
        );

    }

}


/* =========================================================
   MAP OCCUPANCY STATUS
========================================================= */

function getOccupancyStatus(
    occupancy
) {

    if (occupancy >= 85) {

        return "High";

    }


    if (occupancy >= 70) {

        return "Warning";

    }


    return "Normal";

}


/* =========================================================
   PARKING STATUS
========================================================= */

function getParkingStatus(
    parking
) {

    if (parking >= 90) {

        return "High";

    }


    if (parking >= 70) {

        return "Warning";

    }


    return "Normal";

}


/* =========================================================
   ENVIRONMENT STATUS
========================================================= */

function getEnvironmentStatus(
    temperature,
    airQuality
) {

    if (
        temperature >= 30 ||
        airQuality >= 100
    ) {

        return "Poor";

    }


    if (
        temperature >= 28 ||
        airQuality >= 70
    ) {

        return "Moderate";

    }


    return "Good";

}


/* =========================================================
   MAP BUILDING HELPER
========================================================= */

function updateMapBuilding(
    className,
    occupancy,
    status
) {

    const building =
        document.querySelector(
            "." + className
        );


    if (!building) return;


    const small =
        building.querySelector(
            "small"
        );


    const badge =
        building.querySelector(
            ".map-status"
        );


    if (small) {

        small.textContent =
            `Occupancy ${occupancy}%`;

    }


    if (badge) {

        badge.textContent =
            status.toUpperCase();

    }


    building.classList.remove(
        "status-normal",
        "status-warning",
        "status-danger"
    );


    const lowerStatus =
        String(status).toLowerCase();


    if (
        lowerStatus === "high" ||
        lowerStatus === "poor"
    ) {

        building.classList.add(
            "status-danger"
        );

    }

    else if (
        lowerStatus === "warning" ||
        lowerStatus === "moderate"
    ) {

        building.classList.add(
            "status-warning"
        );

    }

    else {

        building.classList.add(
            "status-normal"
        );

    }

}


/* =========================================================
   GREEN AREA MAP UPDATE
========================================================= */

function updateMapEnvironment(
    status
) {

    const building =
        document.querySelector(
            ".building-green"
        );


    if (!building) return;


    const small =
        building.querySelector(
            "small"
        );


    const badge =
        building.querySelector(
            ".map-status"
        );


    if (small) {

        small.textContent =
            "Environment " + status;

    }


    if (badge) {

        badge.textContent =
            status.toUpperCase();

    }


    building.classList.remove(
        "status-normal",
        "status-warning",
        "status-danger"
    );


    if (
        status === "Poor"
    ) {

        building.classList.add(
            "status-danger"
        );

    }

    else if (
        status === "Moderate"
    ) {

        building.classList.add(
            "status-warning"
        );

    }

    else {

        building.classList.add(
            "status-normal"
        );

    }

}


/* =========================================================
   BUILDING DETAILS
========================================================= */
function showBuilding(
    buildingName
) {

    const modal =
        document.getElementById(
            "buildingModal"
        );


    const content =
        document.getElementById(
            "modalContent"
        );


    if (!modal || !content) {

        return;

    }


    /*
    =====================================================
    BUILDING ICONS
    =====================================================
    */

    const buildingIcons = {

        "Main Block": "🏫",

        "Library": "📚",

        "Admin Block": "🏢",

        "Labs": "🧪",

        "Computer Lab": "💻",

        "Hostel": "🏠",

        "Cafeteria": "🍴",

        "Parking": "🚗",

        "Green Area": "🌳"

    };


    /*
    =====================================================
    CAFETERIA — LIVE BACKEND DATA
    =====================================================
    */

    if (
        buildingName === "Cafeteria" &&
        campusData &&
        campusData.length > 0
    ) {

        const latest =
            campusData[
                campusData.length - 1
            ];


        const occupancy =
            Number(
                latest.cafeteria
            ) || 0;


        const users =
            occupancy;


        const electricity =
            Number(
                latest.electricity
            ) || 0;


        let status =
            "Normal";


        if (occupancy >= 150) {

            status =
                "High";

        }

        else if (occupancy >= 100) {

            status =
                "Busy";

        }


        renderBuildingModal(
            buildingName,
            buildingIcons[buildingName],
            occupancy,
            electricity,
            users,
            status,
            modal,
            content
        );


        return;

    }


    /*
    =====================================================
    PARKING — LIVE BACKEND DATA
    =====================================================
    */

    if (
        buildingName === "Parking" &&
        campusData &&
        campusData.length > 0
    ) {

        const latest =
            campusData[
                campusData.length - 1
            ];


        const occupancy =
            Math.min(
                100,
                Number(
                    latest.parking
                ) || 0
            );


        const users =
            Math.round(
                145 *
                occupancy /
                100
            );


        const electricity =
            Math.max(
                1,
                Math.round(
                    12 *
                    (
                        0.30 +
                        occupancy / 100 * 0.70
                    )
                )
            );


        const status =
            getParkingStatus(
                occupancy
            );


        renderBuildingModal(
            buildingName,
            buildingIcons[buildingName],
            occupancy,
            electricity,
            users,
            status,
            modal,
            content
        );


        return;

    }


    /*
    =====================================================
    GREEN AREA — LIVE ENVIRONMENT DATA
    =====================================================
    */

    if (
        buildingName === "Green Area" &&
        campusData &&
        campusData.length > 0
    ) {

        const latest =
            campusData[
                campusData.length - 1
            ];


        const status =
            getEnvironmentStatus(
                Number(
                    latest.temperature
                ),
                Number(
                    latest.air_quality
                )
            );


        renderBuildingModal(
            buildingName,
            buildingIcons[buildingName],
            30,
            5,
            60,
            status,
            modal,
            content
        );


        return;

    }


    /*
    =====================================================
    TIME BASED BUILDINGS
    =====================================================
    
    Main Block
    Library
    Admin Block
    Labs
    Computer Lab
    Hostel

    Same function is used by MAP.
    Therefore MAP and POPUP will always match.
    =====================================================
    */

    const data =
        getTimeBasedBuildingData(
            buildingName
        );


    if (!data) {

        console.error(
            "Building data not found:",
            buildingName
        );

        return;

    }


    /*
    =====================================================
    SHOW MODAL
    =====================================================
    */

    renderBuildingModal(
        buildingName,
        buildingIcons[buildingName],
        data.occupancy,
        data.electricity,
        data.users,
        data.status,
        modal,
        content
    );

}


/*
=========================================================
COMMON BUILDING MODAL RENDER FUNCTION
=========================================================
*/



function renderBuildingModal(
    buildingName,
    icon,
    occupancy,
    electricity,
    users,
    status,
    modal,
    content
) {

    let statusClass =
        "normal";


    if (
        status === "Warning" ||
        status === "Moderate" ||
        status === "Busy"
    ) {

        statusClass =
            "warning";

    }


    if (
        status === "High" ||
        status === "Poor"
    ) {

        statusClass =
            "danger";

    }


    content.innerHTML = `

        <div class="building-popup-header">

            <div class="building-popup-icon">
                ${icon}
            </div>

            <div>

                <h2>
                    ${buildingName}
                </h2>

                <span class="building-live">
                    🟢 LIVE DATA
                </span>

            </div>

        </div>


        <div class="modal-grid">

            <div class="modal-stat">

                <span>
                    Occupancy
                </span>

                <strong>
                    ${occupancy}%
                </strong>

            </div>


            <div class="modal-stat">

                <span>
                    Electricity
                </span>

                <strong>
                    ${electricity} kWh
                </strong>

            </div>


            <div class="modal-stat">

                <span>
                    Active Users
                </span>

                <strong>
                    ${users}
                </strong>

            </div>


            <div class="modal-stat">

                <span>
                    System Status
                </span>

                <strong class="${statusClass}">
                    ${status}
                </strong>

            </div>

        </div>


        <div class="building-info-footer">

            🛰️ Digital Twin Simulation

            <span>
                Data monitored by Campus System
            </span>

        </div>

    `;


    modal.classList.add(
        "show"
    );

}
/* =========================================================
   CLOSE BUILDING MODAL
========================================================= */

function closeBuilding() {

    const modal =
        document.getElementById(
            "buildingModal"
        );


    if (modal) {

        modal.classList.remove(
            "show"
        );

    }

}


/* =========================================================
   CLOSE MODAL WITH ESCAPE
========================================================= */

document.addEventListener(
    "keydown",
    function(event) {

        if (
            event.key === "Escape"
        ) {

            closeBuilding();

        }

    }
);


/* =========================================================
   LIVE STATUS INDICATOR
========================================================= */

function updateLiveStatus(
    isOnline
) {

    const liveStatus =
        document.getElementById(
            "liveStatus"
        );


    if (!liveStatus) return;


    if (isOnline) {

        liveStatus.innerHTML = `

            <span class="live-dot"></span>

            LIVE MONITORING

        `;


        liveStatus.classList.remove(
            "offline"
        );

    }

    else {

        liveStatus.innerHTML = `

            <span class="live-dot"></span>

            CONNECTION ERROR

        `;


        liveStatus.classList.add(
            "offline"
        );

    }

}


/* =========================================================
   GENERIC TEXT HELPER
========================================================= */

function setText(
    id,
    value
) {

    const element =
        document.getElementById(id);


    if (element) {

        element.textContent =
            value;

    }

}


/* =========================================================
   NUMBER FORMATTER
========================================================= */

function formatNumber(
    value
) {

    const number =
        Number(value);


    if (
        Number.isNaN(number)
    ) {

        return "--";

    }


    if (
        Number.isInteger(number)
    ) {

        return number.toString();

    }


    return number.toFixed(2);

}


/* =========================================================
   CAPITALIZE TEXT
========================================================= */

function capitalize(
    text
) {

    if (!text) return "";


    return String(text)
        .charAt(0)
        .toUpperCase()
        +
        String(text)
            .slice(1);

}


/* =========================================================
   ERROR STATE
========================================================= */

function showErrorState() {

    const ids = [

        "occupancyValue",

        "electricityValue",

        "waterValue",

        "parkingValue",

        "wifiValue",

        "cafeteriaValue",

        "temperatureValue",

        "airQualityValue"

    ];


    ids.forEach(
        id => {

            const element =
                document.getElementById(
                    id
                );


            if (element) {

                element.textContent =
                    "Error";

            }

        }
    );

}


/* =========================================================
   LIVE DASHBOARD REFRESH
========================================================= */

async function refreshLiveDashboard() {

    console.log(
        "🔄 Refreshing live campus data..."
    );


    try {

        await loadDashboardData();


        console.log(
            "✅ Live campus data updated"
        );

    }

    catch (error) {

        console.error(
            "❌ Live update failed:",
            error
        );

    }

}


/* =========================================================
   START AUTO REFRESH
========================================================= */

function startAutoRefresh() {

    if (autoRefreshTimer) {

        clearInterval(
            autoRefreshTimer
        );

    }


    /*
    Refresh every 10 seconds
    */

    autoRefreshTimer =
        setInterval(
            refreshLiveDashboard,
            10000
        );


    console.log(
        "🟢 Live monitoring started - 10 second interval"
    );

}


/* =========================================================
   INITIALIZE DASHBOARD
========================================================= */

document.addEventListener(
    "DOMContentLoaded",
    async function() {

        console.log(
            "🚀 Digital Twin Campus Dashboard Started"
        );


        /*
        First load
        */

        await loadDashboardData();


        /*
        Start ONE refresh timer
        */

        startAutoRefresh();

    }
);

updateWiFiPrediction();

setInterval(
    updateWiFiPrediction,
    60000
);