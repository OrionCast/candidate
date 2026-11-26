import { fileSize, mimeFromName, streamStoredFile } from "@/lib/storage"

const NAME_PATTERN = /^[a-f0-9]{24}\.(pdf|jpg|png|webp)$/

/** Fichiers publics : PDF des résultats et photos de la galerie (noms aléatoires, jamais devinables). */
export async function GET(_request: Request, context: { params: Promise<{ area: string; name: string }> }) {
  const { area, name } = await context.params
  if ((area !== "results" && area !== "gallery") || !NAME_PATTERN.test(name)) {
    return new Response("Fichier introuvable.", { status: 404 })
  }

  const size = await fileSize(area, name)
  if (size === null) return new Response("Fichier introuvable.", { status: 404 })

  return new Response(streamStoredFile(area, name), {
    headers: {
      "Content-Type": mimeFromName(name),
      "Content-Length": String(size),
      "X-Content-Type-Options": "nosniff",
      // Une photo n'est jamais modifiée sous le même nom ; le PDF des résultats peut être remplacé.
      "Cache-Control": area === "gallery" ? "public, max-age=31536000, immutable" : "public, max-age=300",
    },
  })
}
