"use server"

import { revalidatePath } from "next/cache"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { z } from "zod"
import { requireAdmin } from "@/lib/auth"
import { invalidate } from "@/lib/cache"
import { adminFileUrl, getCandidate } from "@/lib/candidates"
import { isDuplicateError, queryOne, run } from "@/lib/db"
import { SESSION_COOKIE } from "@/lib/session"
import { fileSize, removeStoredFiles } from "@/lib/storage"
import { cityNameSchema, RESULTS_FILE_PATTERN, type DocumentKind } from "@/lib/validation"

export async function logout() {
  ;(await cookies()).delete(SESSION_COOKIE)
  redirect("/admin/login")
}

export type DocumentUrls = Record<DocumentKind, string | null>

/** Adresses (réservées à l'administrateur connecté) des documents d'un candidat, pour l'aperçu. */
export async function getCandidateDocuments(
  candidateId: string
): Promise<{ ok: true; urls: DocumentUrls } | { ok: false; error: string }> {
  await requireAdmin()
  if (!z.uuid().safeParse(candidateId).success) return { ok: false, error: "Candidat invalide." }

  const candidate = await getCandidate(candidateId)
  if (!candidate) return { ok: false, error: "Dossier introuvable." }

  const files: Record<DocumentKind, string | null> = {
    photo: candidate.photo_file,
    identity: candidate.id_file,
    diploma: candidate.diploma_file,
    cv: candidate.cv_file,
    motivation: candidate.motivation_file,
  }

  const urls = Object.fromEntries(
    (Object.keys(files) as DocumentKind[]).map((kind) => [kind, files[kind] ? adminFileUrl(candidateId, kind) : null])
  ) as DocumentUrls
  return { ok: true, urls }
}

const publishSchema = z.object({
  content: z.string().trim().max(10000),
  pdfPath: z.string().regex(RESULTS_FILE_PATTERN).nullable(),
})

/** Publie le message (et le PDF, déjà envoyé par /api/admin/uploads/results). */
export async function publishResults(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAdmin()
  const parsed = publishSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: "Données invalides." }
  const { content, pdfPath } = parsed.data

  const current = await queryOne<{ pdf_file: string | null }>("SELECT pdf_file FROM publication WHERE id = 1")
  const oldFile = current?.pdf_file ?? null

  if (pdfPath && (await fileSize("results", pdfPath)) === null) {
    return { ok: false, error: "Le PDF n'a pas été reçu. Réessayez." }
  }

  await run("UPDATE publication SET content = ?, pdf_file = ?, updated_at = ? WHERE id = 1", [
    content,
    pdfPath ?? oldFile,
    new Date(),
  ])
  if (pdfPath && oldFile && oldFile !== pdfPath) await removeStoredFiles("results", [oldFile])

  invalidate("publication")
  revalidatePath("/admin")
  return { ok: true }
}

type CityResult = { ok: true } | { ok: false; error: string }

const failure = (error: unknown, fallback: string): CityResult => ({
  ok: false,
  error: isDuplicateError(error) ? "Cette ville existe déjà." : fallback,
})

function cityChanged(): CityResult {
  invalidate("cities")
  revalidatePath("/admin")
  return { ok: true }
}

export async function addCity(input: unknown): Promise<CityResult> {
  await requireAdmin()
  const name = cityNameSchema.safeParse(input)
  if (!name.success) return { ok: false, error: name.error.issues[0]?.message ?? "Nom invalide." }

  try {
    await run("INSERT INTO cities (id, name, active, created_at) VALUES (UUID(), ?, 1, ?)", [name.data, new Date()])
    return cityChanged()
  } catch (error) {
    return failure(error, "L'ajout de la ville a échoué.")
  }
}

/** Renomme une ville. Les candidatures déjà déposées gardent l'ancien nom. */
export async function renameCity(id: unknown, input: unknown): Promise<CityResult> {
  await requireAdmin()
  const cityId = z.uuid().safeParse(id)
  const name = cityNameSchema.safeParse(input)
  if (!cityId.success) return { ok: false, error: "Ville invalide." }
  if (!name.success) return { ok: false, error: name.error.issues[0]?.message ?? "Nom invalide." }

  try {
    await run("UPDATE cities SET name = ? WHERE id = ?", [name.data, cityId.data])
    return cityChanged()
  } catch (error) {
    return failure(error, "Le renommage a échoué.")
  }
}

/** Active ou désactive une ville (on ne supprime pas : l'historique reste cohérent). */
export async function setCityActive(id: unknown, active: unknown): Promise<CityResult> {
  await requireAdmin()
  const cityId = z.uuid().safeParse(id)
  if (!cityId.success || typeof active !== "boolean") return { ok: false, error: "Requête invalide." }

  try {
    await run("UPDATE cities SET active = ? WHERE id = ?", [active ? 1 : 0, cityId.data])
    return cityChanged()
  } catch (error) {
    return failure(error, "La modification a échoué.")
  }
}
