
/* =====================================================
   LIFELINK - EXPRESS APPLICATION SETUP
   Configures middleware, static file serving, routes,
   and production security controls
   ===================================================== */

const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

const apiRoutes = require("./routes");
const notFound = require("./middleware/notFound");
const errorHandler = require("./middleware/errorHandler");
const { generalLimiter } = require("./middleware/rateLimiter");

const app = express();

// Security Headers with Helmet
app.use(
    helmet({
        contentSecurityPolicy: false,
        crossOriginEmbedderPolicy: false
    })
);

// CORS Configuration
const allowedOrigins = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://localhost:5000",
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://lifelinkblooddonation.onrender.com"
];

// Add additional origins from Render environment variables
if (process.env.CLIENT_ORIGIN) {
    allowedOrigins.push(
        ...process.env.CLIENT_ORIGIN
            .split(",")
            .map((origin) => origin.trim())
            .filter(Boolean)
    );
}

app.use(
    cors({
        origin: (origin, callback) => {
            // Allow requests without an Origin header
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }

            return callback(
                new Error("CORS policy violation: Origin not allowed")
            );
        },
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: [
            "Content-Type",
            "Authorization",
            "x-test-bypass-ratelimit"
        ]
    })
);

// Request Logging
if (process.env.NODE_ENV === "development") {
    app.use(morgan("dev"));
} else {
    app.use(morgan("combined"));
}

// Body Parsers
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// Serve frontend static assets from workspace root
const rootDir = path.resolve(__dirname, "../../");
app.use(express.static(rootDir));

// Serve built React Evaluation 2 modules under /app
const clientDistDir = path.resolve(rootDir, "client/dist");

if (fs.existsSync(clientDistDir)) {
    app.use("/app", express.static(clientDistDir));

    app.get("/app/*", (req, res) => {
        res.sendFile(path.join(clientDistDir, "index.html"));
    });
}

// Rate Limiting on API endpoints
app.use("/api", generalLimiter);

// Mount REST API
app.use("/api", apiRoutes);

// Root route fallback to index.html
app.get("/", (req, res) => {
    res.sendFile(path.join(rootDir, "index.html"));
});

// 404 & Centralized Error Handling
app.use(notFound);
app.use(errorHandler);

module.exports = app;
