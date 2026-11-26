import { randomBytes } from "node:crypto"
import { getAdmin } from "@/lib/auth"
import { GALLERY_MAX_SIZE } from "@/lib/gallery"
import { detectFileType, saveFile, type StorageArea } from "@/lib/storage"
import { MAX_FILE_SIZE } from "@/lib/validation"

const fail = (error: string, status = 400) => Response.json({ ok: false, error }, { status })

const AREAS = {
  results: { storage: "results" as StorageArea, mimes: ["application/pdf"], maxSize: MAX_FILE_SIZE, label: "Le document" },
  gallery: {
    storage: "gallery" as StorageArea,
    mimes: ["image/jpeg", "image/png", "image/webp"],
    maxSize: GALLERY_MAX_SIZE,
    label: "La photo",
  },
}

/** Même origine que le site : protège l'envoi contre une requête déclenchée depuis un autre site. */
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin) return true
  try {
    return new URL(origin).host === (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))
  } catch {
    return false
  }
}

/**
 * Envoi d'un fichier par un administrateur (PDF des résultats ou photo de la galerie).
 * Le fichier est enregistré sous un nom aléatoire ; la page enregistre ensuite son nom en base.
 */
export async function POST(request: Request, context: { params: Promise<{ area: string }> }) {
  const { area } = await context.params
  if (area !== "results" && area !== "gallery") return fail("Zone inconnue.", 404)
  const rules = AREAS[area]

  if (!(await getAdmin())) return fail("Connexion administrateur requise.", 401)
  if (!sameOrigin(request)) return fail("Origine non autorisée.", 403)

  const length = Number(request.headers.get("content-length"))
  if (!Number.isFinite(length) || length <= 0) return fail("Requête invalide.")
  if (length > rules.maxSize + 1024 * 1024) return fail(`${rules.label} est trop volumineux.`, 413)

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return fail("Requête invalide.")
  }

  const file = form.get("file")
  if (!(file instanceof File) || file.size === 0) return fail("Aucun fichier reçu.")
  if (file.size > rules.maxSize) return fail(`${rules.label} dépasse ${rules.maxSize / (1024 * 1024)} Mo.`)

  const bytes = new Uint8Array(await file.arrayBuffer())
  const detected = detectFileType(bytes)
  if (!detected || !rules.mimes.includes(detected.mime)) {
    return fail(area === "results" ? "Le document doit être un PDF." : "Format accepté : JPG, PNG ou WebP.")
  }

  const name = `${randomBytes(12).toString("hex")}.${detected.extension}`
  await saveFile(rules.storage, name, bytes)
  return Response.json({ ok: true, path: name })
}
