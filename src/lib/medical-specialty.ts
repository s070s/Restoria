/**
 * The practice's specialty as a schema.org `MedicalSpecialty` member (`practice.medicalSpecialty`, plan 36 WP0):
 * the specialties a Greek private practice has, each spelled exactly as schema.org spells it
 * (https://schema.org/MedicalSpecialty — e.g. `Dermatology` and `Ophthalmology`, not `-ic`; orthopaedics is
 * `Musculoskeletal`), so the structured data can name it without a lookup. A specialty with no member of its own
 * (e.g. general internal medicine) leaves the field unset. Zod-free: the schema and the editor both read it.
 */
export const MEDICAL_SPECIALTIES = [
  "Anesthesia",
  "Cardiovascular",
  "Dentistry",
  "Dermatology",
  "DietNutrition",
  "Endocrine",
  "Gastroenterologic",
  "Geriatric",
  "Gynecologic",
  "Hematologic",
  "Infectious",
  "Musculoskeletal",
  "Neurologic",
  "Obstetric",
  "Oncologic",
  "Ophthalmology",
  "Otolaryngologic",
  "Pediatric",
  "Physiotherapy",
  "PlasticSurgery",
  "PrimaryCare",
  "Psychiatric",
  "Pulmonary",
  "Radiography",
  "Renal",
  "Rheumatologic",
  "SpeechPathology",
  "Surgical",
  "Urologic",
] as const;

export type MedicalSpecialty = (typeof MEDICAL_SPECIALTIES)[number];

/** The Greek name the editor shows for each member (a missing one fails `tsc`). */
export const MEDICAL_SPECIALTY_LABELS: Readonly<Record<MedicalSpecialty, string>> = {
  Anesthesia: "Αναισθησιολογία",
  Cardiovascular: "Καρδιολογία",
  Dentistry: "Οδοντιατρική",
  Dermatology: "Δερματολογία",
  DietNutrition: "Διατροφή",
  Endocrine: "Ενδοκρινολογία",
  Gastroenterologic: "Γαστρεντερολογία",
  Geriatric: "Γηριατρική",
  Gynecologic: "Γυναικολογία",
  Hematologic: "Αιματολογία",
  Infectious: "Λοιμωξιολογία",
  Musculoskeletal: "Ορθοπαιδική",
  Neurologic: "Νευρολογία",
  Obstetric: "Μαιευτική",
  Oncologic: "Ογκολογία",
  Ophthalmology: "Οφθαλμολογία",
  Otolaryngologic: "Ωτορινολαρυγγολογία",
  Pediatric: "Παιδιατρική",
  Physiotherapy: "Φυσικοθεραπεία",
  PlasticSurgery: "Πλαστική χειρουργική",
  PrimaryCare: "Γενική ιατρική",
  Psychiatric: "Ψυχιατρική",
  Pulmonary: "Πνευμονολογία",
  Radiography: "Ακτινολογία",
  Renal: "Νεφρολογία",
  Rheumatologic: "Ρευματολογία",
  SpeechPathology: "Λογοθεραπεία",
  Surgical: "Γενική χειρουργική",
  Urologic: "Ουρολογία",
};
