import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import transactionRoutes from "./routes/transactions.js";
import budgetRoutes from "./routes/budgets.js";
import circleRoutes from "./routes/circles.js";
import moneyRecordRoutes from "./routes/moneyRecords.js";
import authRoutes from "./routes/auth.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const app = express();
const PORT = process.env.PORT || 5000;
const allowedOrigins = (process.env.CLIENT_ORIGIN || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173"))
  .split(",").map(x => x.trim()).filter(Boolean);

// Render and other reverse-proxy hosts terminate HTTPS before forwarding requests.
// Trust one proxy hop so secure cookies and IP-based rate limits work correctly.
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);
app.disable("x-powered-by");

// Production serves the UI and API from the same origin, so CORS is not needed.
// During local development, allow the Vite dev-server origin only.
if (process.env.NODE_ENV !== "production") {
  app.use(cors({ origin: allowedOrigins, credentials: true }));
}
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

if (process.env.NODE_ENV !== "production") {
  app.get("/", (_req, res) => res.json({ app: "PocketWise API", status: "running", health: "/api/health" }));
}
app.get("/api/health", (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({ status: connected ? "ok" : "database_disconnected", app: "PocketWise API", database: connected ? "connected" : "disconnected" });
});
app.use("/api/auth", authRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/budgets", budgetRoutes);
app.use("/api/circles", circleRoutes);
app.use("/api/money-records", moneyRecordRoutes);

// In production, serve the built Vite app from the same origin as the API.
// This keeps the HttpOnly session cookie first-party and avoids third-party
// cookie restrictions that can occur when frontend and API use different hosts.
if (process.env.NODE_ENV === "production") {
  const clientDist = path.resolve(__dirname, "../../client/dist");
  app.use(express.static(clientDist, { index: false }));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) return next();
    res.sendFile(path.join(clientDist, "index.html"), error => {
      if (error) next(error);
    });
  });
}

app.use((err, _req, res, _next) => {
  console.error("API error:", err);
  if (err.name === "ValidationError" || err.name === "CastError") return res.status(400).json({ message: err.message });
  if (err.code === 11000) return res.status(409).json({ message: "This record already exists." });
  res.status(500).json({ message: "Something went wrong on the server." });
});

async function startServer() {
  try {
    if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing in server/.env");
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error("JWT_SECRET must be set in server/.env and contain at least 32 characters.");
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected");
    app.listen(PORT, "0.0.0.0", () => console.log(`PocketWise server listening on port ${PORT}`));
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

startServer();
