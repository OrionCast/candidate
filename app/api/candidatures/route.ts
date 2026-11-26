import { randomBytes, randomInt, randomUUID } from "node:crypto"
import { checkApplicantRules } from "@/lib/application-rules"
import { queryOne, run } from "@/lib/db"
import { clientIp, isRateLimited, recordRateEvent } from "@/lib/rate-limit"
import { detectFileType, removeFolder, saveFile } from "@/lib/storage"
import {
  DOCUMENT_KINDS,
  DOCUMENT_RULES,
  applicantSchema,
  checkFile,
  type DocumentKind,
} from "@/lib/validation"

/** 4 documents de 30 Mo + une photo de 2 Mo, avec une marge pour les champs du formulaire. */
const MAX_BODY_BYTES = 125 * 1024 * 1024

const fail = (error: string, status = 400) => Response.json({ ok: false, error }, { status })

/**
 * Dépôt d'une candidature : champs du formulaire et fichiers dans une seule requête.
 * Le type réel de chaque fichier est vérifié d'après son contenu, pas d'après ce que déclare le navigateur.
 */
export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length"))
  if (!Number.isFinite(length) || length <= 0) return fail("Requête invalide.")
  if (length > MAX_BODY_BYTES) return fail("Les fichiers envoyés sont trop volumineux.", 413)

  const ip = clientIp(request.headers)
  if (await isRateLimited("apply", ip, 10, 60 * 60)) {
    return fail("Trop d'envois depuis votre connexion. Réessayez dans une heure.", 429)
  }
  await recordRateEvent("apply", ip)

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return fail("Requête invalide.")
  }

  const text = (name: string) => String(form.get(name) ?? "")
  const applicant = applicantSchema.safeParse({
    fullName: text("fullName"),
    email: text("email"),
    dateOfBirth: text("dateOfBirth"),
    placeOfBirth: text("placeOfBirth"),
    bacType: text("bacType"),
    bacYear: text("bacYear"),
    specialty: text("specialty"),
    phone: text("phone"),
    city: text("city"),
    address: text("address"),
  })
  if (!applicant.success) return fail(applicant.error.issues[0]?.message ?? "Données invalides.")

  const rule = await checkApplicantRules(applicant.data)
  if (rule) return fail(rule, 403)

  const documents: { kind: DocumentKind; bytes: Uint8Array; extension: string }[] = []
  for (const kind of DOCUMENT_KINDS) {
    const entry = form.get(kind)
    const file = entry instanceof File && entry.size > 0 ? entry : null

    if (!file) {
      const missing = checkFile(kind, null)
      if (missing) return fail(missing)
      continue // photo facultative
    }

    const bytes = new Uint8Array(await file.arrayBuffer())
    const detected = detectFileType(bytes)
    if (!detected) return fail(`${DOCUMENT_RULES[kind].label} : format de fichier non reconnu.`)

    const problem = checkFile(kind, { type: detected.mime, size: bytes.length })
    if (problem) return fail(problem)
    documents.push({ kind, bytes, extension: detected.extension })
  }

  let ref = ""
  for (let attempt = 0; attempt < 5 && !ref; attempt++) {
    const candidate = `CG-${new Date().getFullYear()}-${randomInt(100000, 1000000)}`
    if (!(await queryOne("SELECT id FROM candidates WHERE ref = ?", [candidate]))) ref = candidate
  }
  if (!ref) return fail("Impossible de générer une référence. Réessayez.", 500)

  const paths: Partial<Record<DocumentKind, string>> = {}
  try {
    for (const { kind, bytes, extension } of documents) {
      const relative = `${ref}/${kind}-${randomBytes(8).toString("hex")}.${extension}`
      await saveFile("documents", relative, bytes)
      paths[kind] = relative
    }

    const a = applicant.data
    await run(
      `INSERT INTO candidates
         (id, ref, full_name, email, phone, city, address, date_of_birth, place_of_birth, bac_type, bac_year,
          specialty, photo_file, id_file, diploma_file, cv_file, motivation_file, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        randomUUID(),
        ref,
        a.fullName,
        a.email || null,
        a.phone,
        a.city,
        a.address,
        a.dateOfBirth,
        a.placeOfBirth,
        a.bacType,
        Number(a.bacYear),
        a.specialty,
        paths.photo ?? null,
        paths.identity,
        paths.diploma,
        paths.cv,
        paths.motivation,
        new Date(),
      ]
    )
  } catch (error) {
    console.error("Dépôt de candidature : échec de l'enregistrement", error)
    await removeFolder("documents", ref)
    return fail("L'enregistrement a échoué. Veuillez réessayer.", 500)
  }

  return Response.json({ ok: true, reference: ref }, { status: 201 })
}
