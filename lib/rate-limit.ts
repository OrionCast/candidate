import "server-only"
import { createHash } from "node:crypto"
import { query, run } from "@/lib/db"

/**
 * Limite de fréquence stockée en base (valable même si l'hébergeur lance plusieurs processus).
 * La clé est hachée : on ne garde ni adresse IP ni e-mail en clair.
 */
const hashKey = (key: string) => createHash("sha256").update(key).digest("hex")

export async function isRateLimited(kind: string, key: string, limit: number, windowSeconds: number) {
  const since = new Date(Date.now() - windowSeconds * 1000)
  const [row] = await query<{ total: number }>(
    "SELECT COUNT(*) AS total FROM rate_events WHERE kind = ? AND rkey = ? AND created_at > ?",
    [kind, hashKey(key), since]
  )
  return Number(row?.total ?? 0) >= limit
}

export async function recordRateEvent(kind: string, key: string) {
  await run("INSERT INTO rate_events (kind, rkey, created_at) VALUES (?, ?, ?)", [kind, hashKey(key), new Date()])
  // Ménage occasionnel des anciennes lignes.
  if (Math.random() < 0.02) {
    await run("DELETE FROM rate_events WHERE created_at < ?", [new Date(Date.now() - 24 * 60 * 60 * 1000)])
  }
}

/** Adresse IP du visiteur (première valeur de x-forwarded-for derrière le proxy de l'hébergeur). */
export function clientIp(headers: Headers) {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "inconnue"
}
