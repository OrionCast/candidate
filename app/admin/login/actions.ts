"use server"

import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { z } from "zod"
import { ensureBootstrapAdmin, findActiveAdminByEmail, touchLastLogin } from "@/lib/admins"
import { DUMMY_HASH, verifyPassword } from "@/lib/password"
import { clientIp, isRateLimited, recordRateEvent } from "@/lib/rate-limit"
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session"

export type LoginState = { error?: string }

const loginSchema = z.object({
  email: z.email().max(180),
  password: z.string().min(1).max(200),
})

const MAX_FAILURES = 5
const WINDOW_SECONDS = 15 * 60

export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  })
  if (!parsed.success) return { error: "Renseignez une adresse e-mail et un mot de passe valides." }
  const { email, password } = parsed.data

  // Au plus 5 échecs par 15 minutes, par adresse e-mail et par adresse IP.
  const ip = clientIp(await headers())
  const keys = [`email:${email.toLowerCase()}`, `ip:${ip}`]
  for (const key of keys) {
    if (await isRateLimited("login_fail", key, MAX_FAILURES, WINDOW_SECONDS)) {
      return { error: "Trop de tentatives. Réessayez dans quelques minutes." }
    }
  }

  await ensureBootstrapAdmin()
  const admin = await findActiveAdminByEmail(email)

  // Même durée de calcul qu'un compte existant, pour ne pas révéler quelles adresses sont valides.
  const valid = await verifyPassword(password, admin?.password_hash ?? DUMMY_HASH)
  if (!admin || !valid) {
    await Promise.all(keys.map((key) => recordRateEvent("login_fail", key)))
    return { error: "Identifiant ou mot de passe incorrect." }
  }

  const token = await signSession({ sub: admin.id, email: admin.email })
  ;(await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions())
  await touchLastLogin(admin.id)

  redirect("/admin")
}
