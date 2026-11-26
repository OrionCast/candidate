import "server-only"
import { randomUUID } from "node:crypto"
import { isDuplicateError, query, queryOne, run } from "@/lib/db"
import { toIso } from "@/lib/iso"
import { hashPassword } from "@/lib/password"

export type AdminAccount = { id: string; email: string; createdAt: string }

export type AdminRecord = { id: string; email: string; password_hash: string }

const normalizeEmail = (email: string) => email.trim().toLowerCase()

export async function listAdmins(): Promise<AdminAccount[]> {
  const rows = await query<{ id: string; email: string; created_at: string }>(
    "SELECT id, email, created_at FROM admins WHERE active = 1 ORDER BY email"
  )
  return rows.map((row) => ({ id: row.id, email: row.email, createdAt: toIso(row.created_at) ?? row.created_at }))
}

export const findActiveAdminByEmail = (email: string) =>
  queryOne<AdminRecord>("SELECT id, email, password_hash FROM admins WHERE email = ? AND active = 1", [normalizeEmail(email)])

export const findActiveAdminById = (id: string) =>
  queryOne<{ id: string; email: string }>("SELECT id, email FROM admins WHERE id = ? AND active = 1", [id])

export async function touchLastLogin(id: string) {
  await run("UPDATE admins SET last_login_at = ? WHERE id = ?", [new Date(), id])
}

/** Crée un compte administrateur. Retourne « duplicate » si l'adresse est déjà utilisée. */
export async function createAdmin(email: string, password: string): Promise<"created" | "duplicate"> {
  try {
    await run("INSERT INTO admins (id, email, password_hash, active, created_at) VALUES (?, ?, ?, 1, ?)", [
      randomUUID(),
      normalizeEmail(email),
      await hashPassword(password),
      new Date(),
    ])
    return "created"
  } catch (error) {
    if (isDuplicateError(error)) return "duplicate"
    throw error
  }
}

/** Retire les droits d'un compte (il reste en base, désactivé). */
export async function deactivateAdmin(id: string) {
  await run("UPDATE admins SET active = 0 WHERE id = ?", [id])
}

/**
 * Premier démarrage : si aucun administrateur n'existe, en crée un à partir de
 * ADMIN_BOOTSTRAP_EMAIL et ADMIN_BOOTSTRAP_PASSWORD. À retirer des variables ensuite.
 */
export async function ensureBootstrapAdmin() {
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD
  if (!email || !password) return

  const existing = await queryOne<{ total: number }>("SELECT COUNT(*) AS total FROM admins")
  if (Number(existing?.total ?? 0) > 0) return
  await createAdmin(email, password)
}
