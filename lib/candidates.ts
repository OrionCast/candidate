import "server-only"
import { query, queryOne } from "@/lib/db"
import type { CandidateStatus } from "@/lib/candidate-status"
import { toIso } from "@/lib/iso"

export type CandidateRow = {
  id: string
  ref: string
  full_name: string
  email: string | null
  phone: string
  city: string
  address: string
  date_of_birth: string | null
  place_of_birth: string | null
  bac_type: string | null
  bac_year: number | null
  specialty: string | null
  photo_file: string | null
  status: CandidateStatus
  /** Adresse (réservée à l'administrateur connecté) de la photo, pour les vignettes du tableau. */
  photo_url: string | null
  created_at: string
}

/** Fiche complète telle qu'elle est stockée en base (utile pour le ZIP et l'aperçu des documents). */
export type CandidateRecord = Omit<CandidateRow, "photo_url"> & {
  id_file: string
  diploma_file: string
  cv_file: string
  motivation_file: string
}

type Raw = Omit<CandidateRecord, "created_at" | "bac_year"> & { created_at: string; bac_year: number | null }

const normalize = (row: Raw): CandidateRecord => ({
  ...row,
  bac_year: row.bac_year === null ? null : Number(row.bac_year),
  created_at: toIso(row.created_at) ?? row.created_at,
})

export const adminFileUrl = (candidateId: string, kind: string) => `/api/admin/files/${candidateId}/${kind}`

/** Toutes les candidatures, de la plus récente à la plus ancienne. */
export async function fetchAllCandidates(): Promise<CandidateRow[]> {
  const rows = await query<Raw>("SELECT * FROM candidates ORDER BY created_at DESC")
  return rows.map(normalize).map((row) => ({
    id: row.id,
    ref: row.ref,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    city: row.city,
    address: row.address,
    date_of_birth: row.date_of_birth,
    place_of_birth: row.place_of_birth,
    bac_type: row.bac_type,
    bac_year: row.bac_year,
    specialty: row.specialty,
    photo_file: row.photo_file,
    status: row.status,
    photo_url: row.photo_file ? adminFileUrl(row.id, "photo") : null,
    created_at: row.created_at,
  }))
}

export async function getCandidate(id: string): Promise<CandidateRecord | null> {
  const row = await queryOne<Raw>("SELECT * FROM candidates WHERE id = ?", [id])
  return row ? normalize(row) : null
}
