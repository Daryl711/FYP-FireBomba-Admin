const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const authRouter = require("./routes/auth.routes");
const userRouter = require("./routes/user.routes");
const alertRouter = require("./routes/alert.routes");
const roomRouter = require("./routes/room.routes");
const bilikRouter = require("./routes/bilik.routes");
const sensorRouter = require("./routes/sensor.routes");
const actuatorRouter = require("./routes/actuator.routes");
const auditRouter = require("./routes/audit.routes");

const app = express();
const PORT = process.env.PORT || 3000;

// Nginx on the same host proxies requests and sets X-Forwarded-For. Trusting
// only loopback makes req.ip the real client IP (needed by express-rate-limit)
// without letting outside clients spoof the header.
app.set("trust proxy", "loopback");

// Only the production admin site may call the API from a browser.
// For local development, override with CORS_ORIGINS in .env (comma-separated),
// e.g. CORS_ORIGINS=http://localhost:8081
const allowedOrigins = (
  process.env.CORS_ORIGINS || "https://firebomba-admin.duckdns.org"
)
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

// Reject any request that carries a foreign Origin outright (403), not just
// withhold CORS headers. Requests without an Origin header are let through:
// browsers omit it on same-origin GETs, and server-side callers (the deploy
// health check, curl) never send one. Those still need a valid token.
app.use((req, res, next) => {
  const origin = req.header("Origin");
  if (origin && !allowedOrigins.includes(origin)) {
    return res.status(403).json({ error: "Origin not allowed" });
  }
  next();
});

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/user", userRouter);
app.use("/api", alertRouter);
app.use("/api/rooms", roomRouter);
app.use("/api/bilik", bilikRouter);
app.use("/api", sensorRouter);
app.use("/api", actuatorRouter);
app.use("/api", auditRouter);

app.listen(PORT, () => {
  console.log(`FireBomba backend running on port ${PORT}`);
});
