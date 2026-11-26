"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { createAdmin, deactivateAdmin } from "@/lib/admins"
import { requireAdmin } from "@/lib/auth"
import { invalidate } from "@/lib/cache"
import { isCandidateStatus } from "@/lib/candidate-status"
import { isDuplicateError, queryOne, run } from "@/lib/db"
import { GALLERY_CATEGORY_IDS, GALLERY_SIZES } from "@/lib/gallery"
import { NEWS_CATEGORIES, NEWS_TONES } from "@/lib/news"
import { fromBrazzavilleDate } from "@/lib/site-settings"
import { fileSize, removeStoredFiles } from "@/lib/storage"
import { specialtyNameSchema } from "@/lib/validation"

type Result = { ok: true } | { ok: false; error: string }

const fail = (error: string) => ({ ok: false as const, error })
const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? "Données invalides."

/** Invalide le cache public concerné et rafraîchit l'écran de l'administrateur. */
function changed(tag?: string): Result {
  if (tag) invalidate(tag)
  revalidatePath("/admin")
  return { ok: true }
}

const dbFailure = (error: unknown, fallback: string, duplicate?: string) =>
  fail(isDuplicateError(error) && duplicate ? duplicate : fallback)

// ───────────── Réglages du site ─────────────

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.").or(z.literal(""))

const settingsSchema = z
  .object({
    opensOn: dateField,
    closesOn: dateField,
    enforceWindow: z.boolean(),
    placesCount: z.number().int("Le nombre de places doit être un entier.").min(1, "Le nombre de places doit être positif.").max(100000),
    phonePrimary: z.string().trim().max(40),
    phoneSecondary: z.string().trim().max(40),
    contactEmail: z.email("Adresse e-mail de contact invalide.").max(180),
    address: z.string().trim().min(1, "L'adresse est obligatoire.").max(255),
  })
  .refine((v) => !v.opensOn || !v.closesOn || v.closesOn >= v.opensOn, {
    message: "La date de fin doit être postérieure à la date de début.",
  })

export async function updateSettings(input: unknown): Promise<Result> {
  await requireAdmin()
  const parsed = settingsSchema.safeParse(input)
  if (!parsed.success) return fail(firstIssue(parsed.error))
  const v = parsed.data

  await run(
    `UPDATE site_settings
        SET apply_opens_at = ?, apply_closes_at = ?, enforce_window = ?, places_count = ?,
            phone_primary = ?, phone_secondary = ?, contact_email = ?, address = ?, updated_at = ?
      WHERE id = 1`,
    [
      v.opensOn ? new Date(fromBrazzavilleDate(v.opensOn, false)) : null,
      v.closesOn ? new Date(fromBrazzavilleDate(v.closesOn, true)) : null,
      v.enforceWindow ? 1 : 0,
      v.placesCount,
      v.phonePrimary,
      v.phoneSecondary,
      v.contactEmail,
      v.address,
      new Date(),
    ]
  )
  return changed("settings")
}

// ───────────── Spécialités ─────────────

export async function addSpecialty(input: unknown): Promise<Result> {
  await requireAdmin()
  const name = specialtyNameSchema.safeParse(input)
  if (!name.success) return fail(firstIssue(name.error))

  try {
    await run("INSERT INTO specialties (id, name, active, created_at) VALUES (UUID(), ?, 1, ?)", [name.data, new Date()])
    return changed("specialties")
  } catch (error) {
    return dbFailure(error, "L'ajout a échoué.", "Cette spécialité existe déjà.")
  }
}

/** Renomme une spécialité. Les candidatures déjà déposées gardent l'ancien nom. */
export async function renameSpecialty(id: unknown, input: unknown): Promise<Result> {
  await requireAdmin()
  const specialtyId = z.uuid().safeParse(id)
  const name = specialtyNameSchema.safeParse(input)
  if (!specialtyId.success) return fail("Spécialité invalide.")
  if (!name.success) return fail(firstIssue(name.error))

  try {
    await run("UPDATE specialties SET name = ? WHERE id = ?", [name.data, specialtyId.data])
    return changed("specialties")
  } catch (error) {
    return dbFailure(error, "Le renommage a échoué.", "Cette spécialité existe déjà.")
  }
}

export async function setSpecialtyActive(id: unknown, active: unknown): Promise<Result> {
  await requireAdmin()
  const specialtyId = z.uuid().safeParse(id)
  if (!specialtyId.success || typeof active !== "boolean") return fail("Requête invalide.")

  await run("UPDATE specialties SET active = ? WHERE id = ?", [active ? 1 : 0, specialtyId.data])
  return changed("specialties")
}

// ───────────── Statut des candidatures ─────────────

export async function setCandidateStatus(id: unknown, status: unknown): Promise<Result> {
  await requireAdmin()
  const candidateId = z.uuid().safeParse(id)
  if (!candidateId.success || !isCandidateStatus(status)) return fail("Requête invalide.")

  await run("UPDATE candidates SET status = ? WHERE id = ?", [status, candidateId.data])
  return changed()
}

// ───────────── Actualités ─────────────

const newsSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, "Le titre est obligatoire.").max(200),
  body: z.string().trim().min(1, "Le texte est obligatoire.").max(5000),
  category: z.enum(NEWS_CATEGORIES, "Catégorie invalide."),
  badge: z.string().trim().min(1, "L'étiquette est obligatoire.").max(40),
  tone: z.enum(NEWS_TONES, "Couleur invalide."),
  kicker: z.string().trim().max(80),
  linkLabel: z.string().trim().max(80),
  linkHref: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => v === "" || /^\/[A-Za-z0-9/_#-]*$/.test(v) || /^https:\/\//.test(v),
      "Le lien doit commencer par / (page du site) ou https://."
    ),
  meta: z.string().trim().max(80),
  published: z.boolean(),
})

/** Crée une actualité, ou la met à jour si `id` est fourni. */
export async function saveNews(input: unknown): Promise<Result> {
  await requireAdmin()
  const parsed = newsSchema.safeParse(input)
  if (!parsed.success) return fail(firstIssue(parsed.error))
  const n = parsed.data
  const published = n.published ? 1 : 0

  if (n.id) {
    await run(
      `UPDATE news SET title = ?, body = ?, category = ?, badge = ?, tone = ?, kicker = ?,
              link_label = ?, link_href = ?, meta = ?, published = ? WHERE id = ?`,
      [n.title, n.body, n.category, n.badge, n.tone, n.kicker, n.linkLabel, n.linkHref, n.meta, published, n.id]
    )
  } else {
    const now = new Date()
    await run(
      `INSERT INTO news (id, title, body, category, badge, tone, kicker, link_label, link_href, meta, published, published_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [randomUUID(), n.title, n.body, n.category, n.badge, n.tone, n.kicker, n.linkLabel, n.linkHref, n.meta, published, now, now]
    )
  }
  return changed("news")
}

export async function setNewsPublished(id: unknown, published: unknown): Promise<Result> {
  await requireAdmin()
  const newsId = z.uuid().safeParse(id)
  if (!newsId.success || typeof published !== "boolean") return fail("Requête invalide.")

  await run("UPDATE news SET published = ? WHERE id = ?", [published ? 1 : 0, newsId.data])
  return changed("news")
}

export async function deleteNews(id: unknown): Promise<Result> {
  await requireAdmin()
  const newsId = z.uuid().safeParse(id)
  if (!newsId.success) return fail("Requête invalide.")

  await run("DELETE FROM news WHERE id = ?", [newsId.data])
  return changed("news")
}

// ───────────── Galerie ─────────────

const galleryFields = {
  category: z.enum(GALLERY_CATEGORY_IDS, "Catégorie invalide."),
  title: z.string().trim().min(1, "Le titre est obligatoire.").max(200),
  place: z.string().trim().max(120),
  size: z.enum(GALLERY_SIZES).nullable(),
}

/** Enregistre une photo déjà envoyée par /api/admin/uploads/gallery. */
export async function addGalleryItem(input: unknown): Promise<Result> {
  await requireAdmin()
  const parsed = z
    .object({ ...galleryFields, imagePath: z.string().regex(/^[a-f0-9]{24}\.(jpg|png|webp)$/) })
    .safeParse(input)
  if (!parsed.success) return fail(firstIssue(parsed.error))
  const { imagePath, category, title, place, size } = parsed.data

  if ((await fileSize("gallery", imagePath)) === null) return fail("La photo n'a pas été reçue. Réessayez.")

  try {
    await run(
      `INSERT INTO gallery_items (id, category, title, place, size, image_path, published, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?)`,
      [randomUUID(), category, title, place, size, imagePath, new Date()]
    )
  } catch {
    await removeStoredFiles("gallery", [imagePath])
    return fail("L'enregistrement de la photo a échoué.")
  }
  return changed("gallery")
}

export async function updateGalleryItem(id: unknown, input: unknown): Promise<Result> {
  await requireAdmin()
  const itemId = z.uuid().safeParse(id)
  const parsed = z.object(galleryFields).safeParse(input)
  if (!itemId.success) return fail("Photo invalide.")
  if (!parsed.success) return fail(firstIssue(parsed.error))
  const { category, title, place, size } = parsed.data

  await run("UPDATE gallery_items SET category = ?, title = ?, place = ?, size = ? WHERE id = ?", [
    category,
    title,
    place,
    size,
    itemId.data,
  ])
  return changed("gallery")
}

export async function setGalleryPublished(id: unknown, published: unknown): Promise<Result> {
  await requireAdmin()
  const itemId = z.uuid().safeParse(id)
  if (!itemId.success || typeof published !== "boolean") return fail("Requête invalide.")

  await run("UPDATE gallery_items SET published = ? WHERE id = ?", [published ? 1 : 0, itemId.data])
  return changed("gallery")
}

export async function deleteGalleryItem(id: unknown): Promise<Result> {
  await requireAdmin()
  const itemId = z.uuid().safeParse(id)
  if (!itemId.success) return fail("Requête invalide.")

  const item = await queryOne<{ image_path: string | null }>("SELECT image_path FROM gallery_items WHERE id = ?", [itemId.data])
  await run("DELETE FROM gallery_items WHERE id = ?", [itemId.data])
  await removeStoredFiles("gallery", [item?.image_path])
  return changed("gallery")
}

// ───────────── Administrateurs ─────────────

const newAdminSchema = z.object({
  email: z.email("Adresse e-mail invalide.").max(180),
  password: z.string().min(8, "Le mot de passe doit comporter au moins 8 caractères.").max(72),
})

/** Crée un compte administrateur avec un mot de passe initial. */
export async function createAdminAccount(input: unknown): Promise<Result> {
  await requireAdmin()
  const parsed = newAdminSchema.safeParse(input)
  if (!parsed.success) return fail(firstIssue(parsed.error))

  const outcome = await createAdmin(parsed.data.email, parsed.data.password)
  if (outcome === "duplicate") return fail("Un compte existe déjà avec cette adresse.")
  return changed()
}

/** Retire les droits d'administration d'un compte (le compte est désactivé, pas supprimé). */
export async function revokeAdminAccount(userId: unknown): Promise<Result> {
  const current = await requireAdmin()
  const id = z.uuid().safeParse(userId)
  if (!id.success) return fail("Compte invalide.")
  if (id.data === current.id) return fail("Vous ne pouvez pas retirer vos propres droits.")

  await deactivateAdmin(id.data)
  return changed()
}
