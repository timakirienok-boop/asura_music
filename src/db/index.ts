import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required (Neon: postgresql://user:pass@ep-xxx.neon.tech/db?sslmode=require)");
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
  __auraSchemaReady?: Promise<void>;
};

// Neon (and most hosted Postgres) requires TLS; local Postgres does not.
const needsSsl = /neon\.tech|sslmode=require|ssl=true/i.test(databaseUrl);

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl,
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    max: 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000, // Neon may need a moment to wake a suspended compute
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);

/** Creates all tables on first use (idempotent) so a fresh Neon database works with no manual migration. */
export function ensureSchema(): Promise<void> {
  if (!globalForDb.__auraSchemaReady) {
    globalForDb.__auraSchemaReady = pool
      .query(
        `
CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY, email text NOT NULL, name text NOT NULL, password_hash text NOT NULL,
  verified boolean NOT NULL DEFAULT false, created_at timestamp NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS users_email_idx ON users (email);
CREATE TABLE IF NOT EXISTS email_codes (
  id serial PRIMARY KEY, email text NOT NULL, code_hash text NOT NULL, attempts integer NOT NULL DEFAULT 0,
  expires_at timestamp NOT NULL, created_at timestamp NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS email_codes_email_idx ON email_codes (email);
CREATE TABLE IF NOT EXISTS sessions (
  token text PRIMARY KEY, user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at timestamp NOT NULL);
CREATE TABLE IF NOT EXISTS artists (
  id serial PRIMARY KEY, name text NOT NULL, slug text NOT NULL, genre text NOT NULL DEFAULT '',
  image text NOT NULL DEFAULT '', aliases text NOT NULL DEFAULT '');
CREATE UNIQUE INDEX IF NOT EXISTS artists_slug_idx ON artists (slug);
CREATE TABLE IF NOT EXISTS tracks (
  id serial PRIMARY KEY, yt_id text NOT NULL, title text NOT NULL, artist text NOT NULL, album text NOT NULL DEFAULT '',
  cover text NOT NULL DEFAULT '', duration integer NOT NULL DEFAULT 0, source text NOT NULL DEFAULT 'catalog',
  created_at timestamp NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS tracks_yt_idx ON tracks (yt_id);
CREATE INDEX IF NOT EXISTS tracks_artist_idx ON tracks (artist);
CREATE TABLE IF NOT EXISTS likes (
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE, track_id integer NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  created_at timestamp NOT NULL DEFAULT now(), PRIMARY KEY (user_id, track_id));
CREATE TABLE IF NOT EXISTS playlists (
  id serial PRIMARY KEY, user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE, name text NOT NULL,
  cover text NOT NULL DEFAULT '', platform text NOT NULL DEFAULT 'manual', source_url text NOT NULL DEFAULT '',
  created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS playlist_tracks (
  playlist_id integer NOT NULL REFERENCES playlists(id) ON DELETE CASCADE, track_id integer NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0, PRIMARY KEY (playlist_id, track_id));
`,
      )
      .then(() => undefined)
      .catch((e) => {
        globalForDb.__auraSchemaReady = undefined;
        throw e;
      });
  }
  return globalForDb.__auraSchemaReady;
}
