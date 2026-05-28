const router  = require("express").Router();
const multer  = require("multer");
const { v4: uuidv4 } = require("uuid");
const { pool }       = require("../db");
const { minioClient, BUCKET } = require("../utils/minio");
const auth           = require("../middleware/auth");
const redis          = require("../utils/redis");

// Multer stores upload in memory temporarily before we stream to MinIO
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB
  fileFilter: (req, file, cb) => {
    const allowed = ["video/mp4", "video/webm", "video/quicktime"];
    cb(null, allowed.includes(file.mimetype));
  },
});

// ── POST /upload ──────────────────────────────────────────
// Auth required. Uploads raw video, enqueues transcoding job.
router.post("/upload", auth, upload.single("video"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No video file provided" });

  const { title, description } = req.body;
  if (!title) return res.status(400).json({ error: "Title is required" });

  const videoId = uuidv4();
  const objectKey = `raw/${videoId}/original${getExt(req.file.originalname)}`;

  try {
    // 1. Store raw video in MinIO
    await minioClient.putObject(
      BUCKET,
      objectKey,
      req.file.buffer,
      req.file.size,
      { "Content-Type": req.file.mimetype }
    );

    // 2. Create video record in DB (status: processing)
    const { rows } = await pool.query(
      `INSERT INTO videos (id, user_id, title, description, status)
       VALUES ($1, $2, $3, $4, 'processing')
       RETURNING *`,
      [videoId, req.user.id, title, description]
    );

    // 3. Push transcoding job to Redis queue
    await redis.lpush("transcoding_queue", JSON.stringify({
      videoId,
      objectKey,
      bucket: BUCKET,
    }));

    res.status(201).json({
      message: "Upload successful, transcoding started",
      video: rows[0],
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Upload failed" });
  }
});

// ── GET / ─────────────────────────────────────────────────
// List all ready videos (home feed)
router.get("/", async (req, res) => {
  const page  = parseInt(req.query.page)  || 1;
  const limit = parseInt(req.query.limit) || 12;
  const offset = (page - 1) * limit;

  try {
    const { rows } = await pool.query(
      `SELECT v.*, u.username, u.avatar_url
       FROM videos v
       JOIN users u ON v.user_id = u.id
       WHERE v.status = 'ready'
       ORDER BY v.created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch videos" });
  }
});

// ── GET /search ───────────────────────────────────────────
router.get("/search", async (req, res) => {
  const { q } = req.query;
  if (!q) return res.json([]);

  try {
    const { rows } = await pool.query(
      `SELECT v.*, u.username FROM videos v
       JOIN users u ON v.user_id = u.id
       WHERE v.status = 'ready'
         AND (v.title ILIKE $1 OR v.description ILIKE $1)
       ORDER BY v.views DESC LIMIT 20`,
      [`%${q}%`]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Search failed" });
  }
});

// ── GET /:id ──────────────────────────────────────────────
router.get("/:id", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT v.*, u.username, u.avatar_url,
         (SELECT COUNT(*) FROM likes WHERE video_id = v.id) AS like_count,
         (SELECT COUNT(*) FROM comments WHERE video_id = v.id) AS comment_count
       FROM videos v
       JOIN users u ON v.user_id = u.id
       WHERE v.id = $1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: "Video not found" });

    // Increment view count asynchronously
    pool.query("UPDATE videos SET views = views + 1 WHERE id = $1", [req.params.id]);

    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch video" });
  }
});

// ── GET /:id/comments ─────────────────────────────────────
router.get("/:id/comments", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT c.*, u.username, u.avatar_url
     FROM comments c JOIN users u ON c.user_id = u.id
     WHERE c.video_id = $1
     ORDER BY c.created_at DESC LIMIT 50`,
    [req.params.id]
  );
  res.json(rows);
});

// ── POST /:id/comments ────────────────────────────────────
router.post("/:id/comments", auth, async (req, res) => {
  const { content } = req.body;
  if (!content?.trim()) return res.status(400).json({ error: "Comment cannot be empty" });

  const { rows } = await pool.query(
    `INSERT INTO comments (user_id, video_id, content)
     VALUES ($1, $2, $3) RETURNING *`,
    [req.user.id, req.params.id, content]
  );
  res.status(201).json(rows[0]);
});

// ── POST /:id/like ────────────────────────────────────────
router.post("/:id/like", auth, async (req, res) => {
  try {
    await pool.query(
      "INSERT INTO likes (user_id, video_id) VALUES ($1, $2)",
      [req.user.id, req.params.id]
    );
    res.json({ liked: true });
  } catch (err) {
    if (err.code === "23505") {
      // Already liked — unlike it
      await pool.query(
        "DELETE FROM likes WHERE user_id = $1 AND video_id = $2",
        [req.user.id, req.params.id]
      );
      return res.json({ liked: false });
    }
    res.status(500).json({ error: "Failed to like" });
  }
});

function getExt(filename) {
  return filename.substring(filename.lastIndexOf("."));
}

module.exports = router;
