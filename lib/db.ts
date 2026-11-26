import "server-only"
import mysql, { type Pool, type ResultSetHeader, type RowDataPacket } from "mysql2/promise"

const globalForDb = globalThis as unknown as { mysqlPool?: Pool }

function createPool() {
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_POOL } = process.env
  if (!DB_USER || !DB_NAME) {
    throw new Error("Base de données non configurée : renseignez DB_HOST, DB_USER, DB_PASSWORD et DB_NAME.")
  }

  return mysql.createPool({
    host: DB_HOST || "127.0.0.1",
    port: Number(DB_PORT || 3306),
    user: DB_USER,
    password: DB_PASSWORD ?? "",
    database: DB_NAME,
    charset: "utf8mb4",
    // Toutes les dates sont stockées en UTC et relues sous forme de texte (voir lib/iso.ts).
    timezone: "Z",
    dateStrings: true,
    waitForConnections: true,
    // Peu de connexions : les hébergements mutualisés en limitent le nombre par compte.
    connectionLimit: Number(DB_POOL || 4),
    queueLimit: 0,
  })
}

/** Une seule réserve de connexions par processus (aussi en développement, malgré le rechargement). */
export function pool(): Pool {
  return (globalForDb.mysqlPool ??= createPool())
}

/** Lit des lignes (requête préparée : ne pas passer de nombre dans un LIMIT, l'écrire dans la requête). */
export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await pool().execute<RowDataPacket[]>(sql, params as never[])
  return rows as T[]
}

export async function queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await query<T>(sql, params))[0] ?? null
}

/** Exécute une écriture (INSERT, UPDATE, DELETE). */
export async function run(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  const [result] = await pool().execute<ResultSetHeader>(sql, params as never[])
  return result
}

/** Vrai si l'erreur est une violation d'unicité (doublon). */
export function isDuplicateError(error: unknown) {
  return typeof error === "object" && error !== null && (error as { errno?: number }).errno === 1062
}

/** `?, ?, ?` pour une liste IN (...). */
export const placeholders = (count: number) => Array.from({ length: count }, () => "?").join(", ")
