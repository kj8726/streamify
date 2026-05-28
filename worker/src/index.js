require("dotenv").config();

const fs      = require("fs");
const path    = require("path");
const Redis   = require("ioredis");
const Minio   = require("minio");
const ffmpeg  = require("fluent-ffmpeg");
const { Pool } = require("pg"); // we connect directly to update video status

// ── Clients ───────────────────────────────────────────────
const redis = new Redis(process.env.REDIS_URL);

const minio = new Minio.Client({
  endPoint:  process.env.MINIO_ENDPOINT,
  port:      parseInt(process.env.MINIO_PORT),
  useSSL:    false,
  accessKey: process.env.MINIO_ACCESS_KEY,
  secretKey: process.env.MINIO_SECRET_KEY,
});

const BUCKET = process.env.MINIO_BUCKET;
const TMP    = "/tmp/streamify";

console.log("🎬 Worker started, waiting for jobs...");

// ── Main loop: brpop blocks until a job arrives ───────────
// This is better than polling — the worker sleeps until Redis
// has something for it (brpop = blocking right-pop)
async function processLoop() {
  while (true) {
    try {
      // Waits up to 5 seconds for a job, then loops again
      const result = await redis.brpop("transcoding_queue", 5);
      if (!result) continue;

      const job = JSON.parse(result[1]);
      console.log(`\n📥 Job received: ${job.videoId}`);

      await processVideo(job);
    } catch (err) {
      console.error("Worker error:", err.message);
      await sleep(2000); // brief pause before retrying
    }
  }
}

async function processVideo({ videoId, objectKey, bucket }) {
  const tmpDir    = path.join(TMP, videoId);
  const rawPath   = path.join(tmpDir, "original.mp4");
  const hlsDir    = path.join(tmpDir, "hls");

  try {
    // 1. Download raw video from MinIO
    fs.mkdirSync(hlsDir, { recursive: true });
    console.log("⬇️  Downloading from MinIO...");
    await minio.fGetObject(bucket, objectKey, rawPath);

    // 2. Generate thumbnail at 3 seconds
    console.log("🖼️  Generating thumbnail...");
    const thumbPath = path.join(tmpDir, "thumbnail.jpg");
    await generateThumbnail(rawPath, thumbPath);

    // 3. Transcode to HLS with multiple quality levels
    console.log("⚙️  Transcoding to HLS...");
    await transcodeToHLS(rawPath, hlsDir);

    // 4. Upload all HLS files back to MinIO
    console.log("⬆️  Uploading HLS files...");
    const hlsPrefix = `hls/${videoId}`;
    await uploadDirectory(hlsDir, bucket, hlsPrefix);

    // 5. Upload thumbnail
    await minio.fPutObject(bucket, `thumbnails/${videoId}.jpg`, thumbPath);

    // 6. Update video status in DB to 'ready'
    const masterUrl = `/storage/${bucket}/${hlsPrefix}/master.m3u8`;
    const thumbUrl  = `/storage/${bucket}/thumbnails/${videoId}.jpg`;
    await updateVideoStatus(videoId, "ready", masterUrl, thumbUrl);

    console.log(`✅ Done: ${videoId}`);
  } catch (err) {
    console.error(`❌ Failed: ${videoId}`, err.message);
    await updateVideoStatus(videoId, "failed");
  } finally {
    // Clean up temp files
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ── FFmpeg: generate thumbnail ────────────────────────────
function generateThumbnail(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .seekInput(3)          // grab frame at 3 seconds
      .frames(1)
      .output(outputPath)
      .on("end", resolve)
      .on("error", reject)
      .run();
  });
}

// ── FFmpeg: transcode to HLS (360p, 720p, 1080p) ──────────
// HLS (HTTP Live Streaming) splits video into small .ts segments
// and creates a .m3u8 playlist file that players can read
function transcodeToHLS(inputPath, outputDir) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      // 360p stream
      .addOutput(path.join(outputDir, "360p.m3u8"))
      .addOutputOptions([
        "-vf scale=640:360",
        "-c:v libx264",
        "-b:v 800k",
        "-c:a aac",
        "-b:a 96k",
        "-hls_time 6",              // 6-second segments
        "-hls_playlist_type vod",
        `-hls_segment_filename ${path.join(outputDir, "360p_%03d.ts")}`,
      ])
      // 720p stream
      .addOutput(path.join(outputDir, "720p.m3u8"))
      .addOutputOptions([
        "-vf scale=1280:720",
        "-c:v libx264",
        "-b:v 2800k",
        "-c:a aac",
        "-b:a 128k",
        "-hls_time 6",
        "-hls_playlist_type vod",
        `-hls_segment_filename ${path.join(outputDir, "720p_%03d.ts")}`,
      ])
      // 1080p stream
      .addOutput(path.join(outputDir, "1080p.m3u8"))
      .addOutputOptions([
        "-vf scale=1920:1080",
        "-c:v libx264",
        "-b:v 5000k",
        "-c:a aac",
        "-b:a 192k",
        "-hls_time 6",
        "-hls_playlist_type vod",
        `-hls_segment_filename ${path.join(outputDir, "1080p_%03d.ts")}`,
      ])
      .on("progress", (p) => process.stdout.write(`\r   Progress: ${Math.round(p.percent || 0)}%`))
      .on("end", () => {
        console.log("\n   Transcoding done, writing master playlist...");
        writeMasterPlaylist(outputDir);
        resolve();
      })
      .on("error", reject)
      .run();
  });
}

// Master playlist lets the player automatically pick the best quality
function writeMasterPlaylist(outputDir) {
  const content = `#EXTM3U
#EXT-X-VERSION:3

#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360
360p.m3u8

#EXT-X-STREAM-INF:BANDWIDTH=2800000,RESOLUTION=1280x720
720p.m3u8

#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080
1080p.m3u8
`;
  fs.writeFileSync(path.join(outputDir, "master.m3u8"), content);
}

// ── Upload an entire directory to MinIO ───────────────────
async function uploadDirectory(localDir, bucket, prefix) {
  const files = fs.readdirSync(localDir);
  for (const file of files) {
    const localPath  = path.join(localDir, file);
    const objectKey  = `${prefix}/${file}`;
    const contentType = file.endsWith(".m3u8") ? "application/x-mpegURL"
                      : file.endsWith(".ts")   ? "video/MP2T"
                      : "application/octet-stream";
    await minio.fPutObject(bucket, objectKey, localPath, { "Content-Type": contentType });
  }
}

// ── Update video status in Postgres ──────────────────────
async function updateVideoStatus(videoId, status, hlsUrl, thumbnailUrl) {
  // Worker has its own DB connection
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query(
    `UPDATE videos SET status = $1, hls_url = $2, thumbnail_url = $3 WHERE id = $4`,
    [status, hlsUrl || null, thumbnailUrl || null, videoId]
  );
  await pool.end();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

processLoop();
