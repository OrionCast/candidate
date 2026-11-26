import "server-only"
import { query, queryOne } from "@/lib/db"
import { mapGallery, type GalleryEntry } from "@/lib/gallery"
import { mapNews, type NewsRecord } from "@/lib/news"
import { mapSettings, type SiteSettings } from "@/lib/site-settings"

/** Lectures de l'administration : valeurs fraîches, y compris les contenus masqués ou désactivés. */

export async function adminSettings(): Promise<SiteSettings> {
  const row = await queryOne<Parameters<typeof mapSettings>[0] & object>("SELECT * FROM site_settings WHERE id = 1")
  return mapSettings(row)
}

type NamedRow = { id: string; name: string; active: number | boolean }

export type NamedItem = { id: string; name: string; active: boolean }

const toNamed = (rows: NamedRow[]): NamedItem[] => rows.map((row) => ({ ...row, active: Boolean(row.active) }))

export async function adminCities() {
  return toNamed(await query<NamedRow>("SELECT id, name, active FROM cities ORDER BY name"))
}

export async function adminSpecialties() {
  return toNamed(await query<NamedRow>("SELECT id, name, active FROM specialties ORDER BY name"))
}

export async function adminNews(): Promise<NewsRecord[]> {
  const rows = await query<Parameters<typeof mapNews>[0]>("SELECT * FROM news ORDER BY published_at DESC")
  return rows.map(mapNews)
}

export async function adminGallery(): Promise<GalleryEntry[]> {
  const rows = await query<Parameters<typeof mapGallery>[0]>(
    "SELECT * FROM gallery_items ORDER BY sort_order ASC, created_at DESC"
  )
  return rows.flatMap((row) => mapGallery(row) ?? [])
}

export async function adminPublication() {
  const row = await queryOne<{ content: string; pdf_file: string | null }>(
    "SELECT content, pdf_file FROM publication WHERE id = 1"
  )
  return { content: row?.content ?? "", hasPdf: Boolean(row?.pdf_file) }
}
