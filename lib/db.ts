import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set (copy .env.example to .env)");

// Reuse one pool across Next.js dev hot reloads.
const g = globalThis as unknown as { sql?: postgres.Sql };
export const sql = g.sql ?? postgres(url, { max: 5 });
if (process.env.NODE_ENV !== "production") g.sql = sql;
