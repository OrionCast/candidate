import "server-only"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { findActiveAdminById } from "@/lib/admins"
import { SESSION_COOKIE, verifySession } from "@/lib/session"

export type AdminUser = { id: string; email: string | null }

/**
 * Retourne l'administrateur connecté, ou null. Le cookie signé prouve l'identité ; la base confirme
 * que le compte existe toujours et est actif (un retrait de droits agit donc immédiatement).
 */
export async function getAdmin(): Promise<AdminUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  const session = await verifySession(token)
  if (!session) return null

  const admin = await findActiveAdminById(session.sub)
  return admin ? { id: admin.id, email: admin.email } : null
}

/** À appeler au début de chaque page et Server Action admin : le proxy ne suffit pas. */
export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getAdmin()
  if (!admin) redirect("/admin/login")
  return admin
}
