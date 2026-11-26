import "server-only"
import { createReadStream } from "node:fs"
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import { Readable } from "node:stream"

/**
 * Fichiers stockés sur le disque du serveur, hors du dossier public :
 *   documents/<ref>/…  pièces des candidats (privées, servies à l'admin seulement)
 *   results/…          PDF des résultats (publics)
 *   gallery/…          photos de la galerie (publiques)
 */
export type StorageArea = "documents" | "results" | "gallery"

// STORAGE_DIR est à définir en production. Le repli sur ./storage est signalé à Next.js pour qu'il
// n'embarque pas tout le projet dans le paquet de déploiement.
export const STORAGE_ROOT = path.resolve(
  process.env.STORAGE_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "storage")
)

/** Chemin absolu d'un fichier, en refusant toute sortie du dossier de stockage. */
function resolveSafe(area: StorageArea, relative: string) {
  const base = path.join(STORAGE_ROOT, area)
  const full = path.resolve(base, relative)
  if (full !== base && !full.startsWith(base + path.sep)) throw new Error("Chemin de fichier invalide.")
  return full
}

export async function saveFile(area: StorageArea, relative: string, data: Uint8Array) {
  const full = resolveSafe(area, relative)
  await mkdir(path.dirname(full), { recursive: true })
  await writeFile(full, data, { flag: "wx" })
}

export async function fileSize(area: StorageArea, relative: string) {
  try {
    const info = await stat(resolveSafe(area, relative))
    return info.isFile() ? info.size : null
  } catch {
    return null
  }
}

export async function readStoredFile(area: StorageArea, relative: string) {
  return readFile(resolveSafe(area, relative))
}

/** Flux de lecture adapté à une `Response`. */
export function streamStoredFile(area: StorageArea, relative: string) {
  return Readable.toWeb(createReadStream(resolveSafe(area, relative))) as unknown as ReadableStream
}

export async function removeStoredFiles(area: StorageArea, relatives: (string | null | undefined)[]) {
  await Promise.all(
    relatives
      .filter((name): name is string => Boolean(name))
      .map((name) => rm(resolveSafe(area, name), { force: true }).catch(() => undefined))
  )
}

/** Supprime le dossier d'une candidature (utile si l'enregistrement échoue). */
export async function removeFolder(area: StorageArea, relative: string) {
  await rm(resolveSafe(area, relative), { recursive: true, force: true }).catch(() => undefined)
}

export type DetectedType = { mime: "application/pdf" | "image/jpeg" | "image/png" | "image/webp"; extension: "pdf" | "jpg" | "png" | "webp" }

/** Identifie le vrai type d'un fichier d'après ses premiers octets (le type déclaré par le navigateur ne prouve rien). */
export function detectFileType(bytes: Uint8Array): DetectedType | null {
  const startsWith = (signature: number[], offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte)
  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return { mime: "application/pdf", extension: "pdf" } // %PDF-
  if (startsWith([0xff, 0xd8, 0xff])) return { mime: "image/jpeg", extension: "jpg" }
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: "image/png", extension: "png" }
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return { mime: "image/webp", extension: "webp" }
  return null
}

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
}

export const mimeFromName = (name: string) =>
  MIME_BY_EXTENSION[name.slice(name.lastIndexOf(".") + 1).toLowerCase()] ?? "application/octet-stream"
