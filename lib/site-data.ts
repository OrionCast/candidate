import "server-only"
import { cached } from "@/lib/cache"
import { query, queryOne } from "@/lib/db"
import { mapGallery, type GalleryEntry } from "@/lib/gallery"
import { mapNews, type NewsItem } from "@/lib/news"
import { DEFAULT_SETTINGS, mapSettings, type SiteSettings } from "@/lib/site-settings"

/**
 * Lecture du contenu public, mise en cache une minute (et vidée dès qu'un administrateur
 * modifie le contenu correspondant). Si la base est indisponible, on retombe sur des valeurs
 * par défaut plutôt que de casser la page.
 */

export const getSiteSettings = (): Promise<SiteSettings> =>
  cached("settings", "public", async () => {
    try {
      const row = await queryOne<Parameters<typeof mapSettings>[0] & object>("SELECT * FROM site_settings WHERE id = 1")
      return row ? mapSettings(row) : DEFAULT_SETTINGS
    } catch {
      return DEFAULT_SETTINGS
    }
  })

export const getActiveCities = (): Promise<string[]> =>
  cached("cities", "active", async () => {
    try {
      const rows = await query<{ name: string }>("SELECT name FROM cities WHERE active = 1 ORDER BY name")
      return rows.map((row) => row.name)
    } catch {
      return []
    }
  })

export const getActiveSpecialties = (): Promise<string[]> =>
  cached("specialties", "active", async () => {
    try {
      const rows = await query<{ name: string }>("SELECT name FROM specialties WHERE active = 1 ORDER BY name")
      return rows.map((row) => row.name)
    } catch {
      return []
    }
  })

export const getPublishedNews = (): Promise<NewsItem[]> =>
  cached("news", "published", async () => {
    try {
      const rows = await query<Parameters<typeof mapNews>[0]>(
        "SELECT * FROM news WHERE published = 1 ORDER BY published_at DESC"
      )
      return rows.map(mapNews)
    } catch {
      return []
    }
  })

export const getPublishedGallery = (): Promise<GalleryEntry[]> =>
  cached("gallery", "published", async () => {
    try {
      const rows = await query<Parameters<typeof mapGallery>[0]>(
        "SELECT * FROM gallery_items WHERE published = 1 ORDER BY sort_order ASC, created_at DESC"
      )
      return rows.flatMap((row) => mapGallery(row) ?? [])
    } catch {
      return []
    }
  })

export type Publication = { content: string; pdfName: string | null }

export const getPublication = (): Promise<Publication> =>
  cached("publication", "public", async () => {
    try {
      const row = await queryOne<{ content: string; pdf_file: string | null }>(
        "SELECT content, pdf_file FROM publication WHERE id = 1"
      )
      return { content: row?.content || "Les résultats ne sont pas encore publiés.", pdfName: row?.pdf_file ?? null }
    } catch {
      return { content: "Les résultats ne sont pas encore publiés.", pdfName: null }
    }
  })
