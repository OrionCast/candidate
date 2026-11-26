import { NextResponse, type NextRequest } from "next/server"
import { SESSION_COOKIE, verifySession } from "@/lib/session"

/**
 * Contrôle optimiste de /admin : vérifie le cookie de session et redirige les visiteurs.
 * La vraie vérification (compte toujours actif) se refait dans chaque page et Server Action (requireAdmin).
 */
export async function proxy(request: NextRequest) {
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value)
  const isLoginPage = request.nextUrl.pathname === "/admin/login"

  if (!session && !isLoginPage) return NextResponse.redirect(new URL("/admin/login", request.url))
  if (session && isLoginPage) return NextResponse.redirect(new URL("/admin", request.url))

  return NextResponse.next()
}

export const config = {
  matcher: ["/admin/:path*"],
}
