require("dotenv").config();

const express    = require("express");
const helmet     = require("helmet");
const cors       = require("cors");
const rateLimit  = require("express-rate-limit");

const { runMigrations } = require("./db");
const { ensureBucket }  = require("./utils/minio");

const authRoutes  = require("./routes/auth");
const videoRoutes = require("./routes/videos");

const app = express();

// ── Security middleware ───────────────────────────────────
app.set("trust proxy", 1); 
app.use(helmet());               // Sets secure HTTP headers
app.use(cors({ origin: "*" }));  // Allow all origins in dev
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limit: 100 requests per minute per IP
app.use(rateLimit({ windowMs: 60_000, max: 100 }));

// ── Routes ────────────────────────────────────────────────
app.use("/auth",   authRoutes);
app.use("/videos", videoRoutes);

// ── Health check (used by Docker healthcheck) ────────────
app.get("/health", (req, res) => res.json({ status: "ok" }));

// ── Start ─────────────────────────────────────────────────
const PORT = process.env.PORT || 4000;

async function start() {
  try {
    await runMigrations();   // create tables
    await ensureBucket();    // create MinIO bucket
    app.listen(PORT, () => {
      console.log(`🚀 Backend running on port ${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start:", err);
    process.exit(1);
  }
}

start();
