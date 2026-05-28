const { Pool } = require("pg");

// Pool maintains multiple connections for performance
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Run once on startup — creates all tables if they don't exist
async function runMigrations() {
  const client = await pool.connect();
  try {
    await client.query(`
      -- Users table
      CREATE TABLE IF NOT EXISTS users (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        username    VARCHAR(50)  UNIQUE NOT NULL,
        email       VARCHAR(255) UNIQUE NOT NULL,
        password    TEXT NOT NULL,
        avatar_url  TEXT,
        created_at  TIMESTAMPTZ DEFAULT NOW()
      );

      -- Videos table
      CREATE TABLE IF NOT EXISTS videos (
        id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id       UUID REFERENCES users(id) ON DELETE CASCADE,
        title         VARCHAR(255) NOT NULL,
        description   TEXT,
        status        VARCHAR(20) DEFAULT 'processing',
        -- status: processing | ready | failed
        thumbnail_url TEXT,
        duration      INTEGER,           -- seconds
        views         INTEGER DEFAULT 0,
        hls_url       TEXT,              -- path to master .m3u8 playlist
        created_at    TIMESTAMPTZ DEFAULT NOW()
      );

      -- Likes table
      CREATE TABLE IF NOT EXISTS likes (
        id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id    UUID REFERENCES users(id) ON DELETE CASCADE,
        video_id   UUID REFERENCES videos(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_id, video_id)        -- one like per user per video
      );

      -- Comments table
      CREATE TABLE IF NOT EXISTS comments (
        id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id    UUID REFERENCES users(id) ON DELETE CASCADE,
        video_id   UUID REFERENCES videos(id) ON DELETE CASCADE,
        content    TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- Subscriptions table
      CREATE TABLE IF NOT EXISTS subscriptions (
        id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        subscriber   UUID REFERENCES users(id) ON DELETE CASCADE,
        channel      UUID REFERENCES users(id) ON DELETE CASCADE,
        created_at   TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(subscriber, channel)
      );
    `);
    console.log("✅ Database migrations complete");
  } finally {
    client.release();
  }
}

module.exports = { pool, runMigrations };
