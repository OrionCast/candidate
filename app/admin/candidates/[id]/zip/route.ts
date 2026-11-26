import { strToU8, zipSync } from "fflate"
import { z } from "zod"
import { getAdmin } from "@/lib/auth"
import { STATUS_LABEL, isCandidateStatus } from "@/lib/candidate-status"
import { formatDateOnly, formatDateTime } from "@/lib/format"
import { getCandidate, type CandidateRecord } from "@/lib/candidates"
import { readStoredFile } from "@/lib/storage"

function infoSheet(c: CandidateRecord) {
  return [
    "CANDIDATURE - RÉPUBLIQUE DU CONGO",
    "========================================",
    `Référence          : ${c.ref}`,
    `Nom complet        : ${c.full_name}`,
    `Email              : ${c.email || "Non renseigné"}`,
    `Téléphone          : ${c.phone}`,
    `Date de naissance  : ${formatDateOnly(c.date_of_birth)}`,
    `Lieu de naissance  : ${c.place_of_birth || "—"}`,
    `Type de BAC        : ${c.bac_type || "—"}`,
    `Année d'obtention  : ${c.bac_year ?? "—"}`,
    `Spécialité         : ${c.specialty || "—"}`,
    `Ville              : ${c.city}`,
    `Adresse            : ${c.address || "Non renseignée"}`,
    `Date de dépôt      : ${formatDateTime(c.created_at)}`,
    `Statut             : ${isCandidateStatus(c.status) ? STATUS_LABEL[c.status] : c.status}`,
    "",
    "FICHIERS INCLUS",
    "----------------------------------------",
    "0_photo_profil         → Photo de profil (facultatif)",
    "1_piece_identite       → Pièce d'identité",
    "2_diplome              → Diplôme / attestation",
    "3_CV                   → CV",
    "4_lettre_motivation    → Lettre de motivation",
    "",
    "Document généré automatiquement par le Portail de candidature.",
  ].join("\n")
}

/** Archive ZIP d'un candidat : fiche de renseignements + tous ses documents. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await getAdmin())) {
    return Response.json({ error: "Connexion administrateur requise." }, { status: 401 })
  }

  const { id } = await context.params
  if (!z.uuid().safeParse(id).success) {
    return Response.json({ error: "Identifiant invalide." }, { status: 400 })
  }

  const row = await getCandidate(id)
  if (!row) return Response.json({ error: "Candidat introuvable." }, { status: 404 })

  const folder = row.ref
  const entries: Record<string, Uint8Array> = {
    [`${folder}/INFORMATIONS_CANDIDAT.txt`]: strToU8(infoSheet(row)),
  }

  const documents = [
    { path: row.photo_file, name: "0_photo_profil" },
    { path: row.id_file, name: "1_piece_identite" },
    { path: row.diploma_file, name: "2_diplome" },
    { path: row.cv_file, name: "3_CV" },
    { path: row.motivation_file, name: "4_lettre_motivation" },
  ]

  for (const { path, name } of documents) {
    if (!path) continue
    try {
      const extension = path.includes(".") ? path.slice(path.lastIndexOf(".")) : ".pdf"
      entries[`${folder}/${name}${extension}`] = new Uint8Array(await readStoredFile("documents", path))
    } catch {
      // Fichier absent du disque : on l'omet de l'archive plutôt que d'échouer.
    }
  }

  // Niveau 0 : les PDF et images sont déjà compressés, inutile de les recompresser.
  const archive = zipSync(entries, { level: 0 })
  const safeName = String(row.full_name).replace(/[^a-zA-Z0-9-_]/g, "_").trim() || "candidat"

  return new Response(new Blob([archive as unknown as BlobPart]), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${folder}_${safeName}.zip"`,
    },
  })
}
