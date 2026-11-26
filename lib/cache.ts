import "server-only"

/**
 * Petit cache en mémoire pour les contenus publics (réglages, actualités, galerie…).
 * Une entrée vit au plus `ttlMs` ; `invalidate(tag)` la supprime tout de suite dans ce processus.
 * Si l'hébergeur lance plusieurs processus, les autres rattrapent au plus tard à l'expiration.
 */
type Entry = { expires: number; value: unknown }

const globalForCache = globalThis as unknown as {
  appCache?: { entries: Map<string, Entry>; tags: Map<string, Set<string>> }
}

const store = (globalForCache.appCache ??= {
  entries: new Map<string, Entry>(),
  tags: new Map<string, Set<string>>(),
})

export const DEFAULT_TTL_MS = 60_000

export async function cached<T>(tag: string, key: string, load: () => Promise<T>, ttlMs = DEFAULT_TTL_MS): Promise<T> {
  const id = `${tag}:${key}`
  const hit = store.entries.get(id)
  if (hit && hit.expires > Date.now()) return hit.value as T

  const value = await load()
  store.entries.set(id, { expires: Date.now() + ttlMs, value })
  if (!store.tags.has(tag)) store.tags.set(tag, new Set())
  store.tags.get(tag)!.add(id)
  return value
}

export function invalidate(...tags: string[]) {
  for (const tag of tags) {
    store.tags.get(tag)?.forEach((id) => store.entries.delete(id))
    store.tags.delete(tag)
  }
}
