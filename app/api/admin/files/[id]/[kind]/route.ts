import { z } from "zod"
import { getAdmin } from "@/lib/auth"
import { getCandidate } from "@/lib/candidates"
import { fileSize, mimeFromName, streamStoredFile } from "@/lib/storage"
import { DOCUMENT_KINDS, type DocumentKind } from "@/lib/validation"

/** Document d'un candidat, servi uniquement à un administrateur connecté. */
export async function GET(_request: Request, context: { params: Promise<{ id: string; kind: string }> }) {
  if (!(await getAdmin())) return new Response("Connexion administrateur requise.", { status: 401 })

  const { id, kind } = await context.params
  if (!z.uuid().safeParse(id).success || !(DOCUMENT_KINDS as readonly string[]).includes(kind)) {
    return new Response("Document invalide.", { status: 400 })
  }

  const candidate = await getCandidate(id)
  const files: Record<DocumentKind, string | null> | null = candidate && {
    photo: candidate.photo_file,
    identity: candidate.id_file,
    diploma: candidate.diploma_file,
    cv: candidate.cv_file,
    motivation: candidate.motivation_file,
  }
  const name = files?.[kind as DocumentKind]
  if (!name) return new Response("Document introuvable.", { status: 404 })

  const size = await fileSize("documents", name)
  if (size === null) return new Response("Document introuvable.", { status: 404 })

  return new Response(streamStoredFile("documents", name), {
    headers: {
      "Content-Type": mimeFromName(name),
      "Content-Length": String(size),
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  })
}
