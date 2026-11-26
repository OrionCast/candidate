import { SignJWT, jwtVerify } from "jose"

/** Nom du cookie de session administrateur. */
export const SESSION_COOKIE = "patn_session"

/** Durée d'une session : 8 heures. */
export const SESSION_MAX_AGE = 60 * 60 * 8

export type SessionPayload = { sub: string; email: string }

function secret() {
  const value = process.env.SESSION_SECRET
  if (!value || value.length < 32) {
    throw new Error("SESSION_SECRET manquant ou trop court (32 caractères minimum).")
  }
  return new TextEncoder().encode(value)
}

export async function signSession(payload: SessionPayload) {
  return new SignJWT({ email: payload.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secret())
}

/** Vérifie la signature et la date d'expiration ; retourne null si le jeton est invalide. */
export async function verifySession(token: string | null | undefined): Promise<SessionPayload | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] })
    if (!payload.sub || typeof payload.email !== "string") return null
    return { sub: payload.sub, email: payload.email }
  } catch {
    return null
  }
}

/** Options du cookie : `secure` en production, sauf si SESSION_COOKIE_SECURE=false (test en http). */
export function sessionCookieOptions() {
  const secure = process.env.SESSION_COOKIE_SECURE
    ? process.env.SESSION_COOKIE_SECURE !== "false"
    : process.env.NODE_ENV === "production"
  return { httpOnly: true, sameSite: "lax" as const, secure, path: "/", maxAge: SESSION_MAX_AGE }
}
