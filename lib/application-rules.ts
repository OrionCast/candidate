import "server-only"
import { queryOne } from "@/lib/db"
import { applicationState, mapSettings } from "@/lib/site-settings"
import { isValidBacYear } from "@/lib/validation"

/** Règles qui dépendent de la base : période d'appel, ville, spécialité et année de BAC. Retourne un message d'erreur, ou null. */
export async function checkApplicantRules(applicant: { city: string; specialty: string; bacYear: string }) {
  const settings = mapSettings(await queryOne("SELECT * FROM site_settings WHERE id = 1"))
  const state = applicationState(settings, Date.now())
  if (state === "not_yet") return "Les candidatures ne sont pas encore ouvertes."
  if (state === "closed") return "Les candidatures sont closes."

  if (!(await queryOne("SELECT id FROM cities WHERE name = ? AND active = 1", [applicant.city]))) {
    return "Veuillez sélectionner une ville dans la liste."
  }
  if (!(await queryOne("SELECT id FROM specialties WHERE name = ? AND active = 1", [applicant.specialty]))) {
    return "Veuillez sélectionner une spécialité dans la liste."
  }
  if (!isValidBacYear(applicant.bacYear)) return "L'année d'obtention du BAC n'est pas valide."
  return null
}
