// ui-text-keep-file: the doctor titles and practice lines are site texts (Greek and English pairs written into new sites), not editor text
/**
 * The specialties «Νέος πελάτης…» offers in its dropdown (plan 39 task 2a): the doctor's title in Greek and English
 * («Ουρολόγος», «Urologist»), the practice's line under its name («Ουρολογικό Ιατρείο»), and the schema.org member
 * (`MEDICAL_SPECIALTIES`) the structured data names — `null` where schema.org has none (internal medicine,
 * psychology). Pure: the form and its tests read it.
 */
import type { MedicalSpecialty } from "@/lib/medical-specialty";

export interface SpecialtyChoice {
  readonly id: string;
  /** The doctor's title, as a man's; `elFemale` when a woman's differs («Γενική Χειρουργός»). */
  readonly el: string;
  readonly elFemale?: string;
  readonly en: string;
  /** The line under the practice's name. */
  readonly brandEl: string;
  readonly brandEn: string;
  readonly medicalSpecialty: MedicalSpecialty | null;
}

/** The dropdown's choice for a specialty the list lacks: two text boxes instead. */
export const OTHER_SPECIALTY = "other";

function choice(
  id: string,
  el: string,
  en: string,
  brandEl: string,
  brandEn: string,
  medicalSpecialty: MedicalSpecialty | null,
  elFemale?: string,
): SpecialtyChoice {
  return elFemale ? { id, el, elFemale, en, brandEl, brandEn, medicalSpecialty } : { id, el, en, brandEl, brandEn, medicalSpecialty };
}

/** The choices as written below; `SPECIALTY_CHOICES` sorts them. */
const CHOICES: readonly SpecialtyChoice[] = [
  choice("Radiography", "Ακτινολόγος", "Radiologist", "Ακτινολογικό Εργαστήριο", "Radiology Office", "Radiography"),
  choice("Hematologic", "Αιματολόγος", "Hematologist", "Αιματολογικό Ιατρείο", "Hematology Office", "Hematologic"),
  choice("Anesthesia", "Αναισθησιολόγος", "Anesthesiologist", "Αναισθησιολογικό Ιατρείο", "Anesthesiology Office", "Anesthesia"),
  choice("Gastroenterologic", "Γαστρεντερολόγος", "Gastroenterologist", "Γαστρεντερολογικό Ιατρείο", "Gastroenterology Office", "Gastroenterologic"),
  choice("PrimaryCare", "Γενικός Ιατρός", "General Practitioner", "Ιατρείο Γενικής Ιατρικής", "General Medicine Office", "PrimaryCare", "Γενική Ιατρός"),
  choice("Surgical", "Γενικός Χειρουργός", "General Surgeon", "Χειρουργικό Ιατρείο", "Surgical Office", "Surgical", "Γενική Χειρουργός"),
  choice("Geriatric", "Γηρίατρος", "Geriatrician", "Γηριατρικό Ιατρείο", "Geriatric Office", "Geriatric"),
  choice("Gynecologic", "Γυναικολόγος", "Gynecologist", "Γυναικολογικό Ιατρείο", "Gynecology Office", "Gynecologic"),
  choice("Dermatology", "Δερματολόγος", "Dermatologist", "Δερματολογικό Ιατρείο", "Dermatology Office", "Dermatology"),
  choice("DietNutrition", "Διαιτολόγος", "Dietitian", "Γραφείο Διατροφής", "Nutrition Office", "DietNutrition"),
  choice("Endocrine", "Ενδοκρινολόγος", "Endocrinologist", "Ενδοκρινολογικό Ιατρείο", "Endocrinology Office", "Endocrine"),
  choice("Cardiovascular", "Καρδιολόγος", "Cardiologist", "Καρδιολογικό Ιατρείο", "Cardiology Office", "Cardiovascular"),
  choice("SpeechPathology", "Λογοθεραπευτής", "Speech Therapist", "Γραφείο Λογοθεραπείας", "Speech Therapy Office", "SpeechPathology", "Λογοθεραπεύτρια"),
  choice("Infectious", "Λοιμωξιολόγος", "Infectious Disease Specialist", "Λοιμωξιολογικό Ιατρείο", "Infectious Diseases Office", "Infectious"),
  choice("Obstetric", "Μαιευτήρας Γυναικολόγος", "Obstetrician Gynecologist", "Μαιευτικό Γυναικολογικό Ιατρείο", "Obstetrics & Gynecology Office", "Obstetric"),
  choice("Neurologic", "Νευρολόγος", "Neurologist", "Νευρολογικό Ιατρείο", "Neurology Office", "Neurologic"),
  choice("Renal", "Νεφρολόγος", "Nephrologist", "Νεφρολογικό Ιατρείο", "Nephrology Office", "Renal"),
  choice("Oncologic", "Ογκολόγος", "Oncologist", "Ογκολογικό Ιατρείο", "Oncology Office", "Oncologic"),
  choice("Dentistry", "Οδοντίατρος", "Dentist", "Οδοντιατρείο", "Dental Office", "Dentistry"),
  choice("Musculoskeletal", "Ορθοπαιδικός", "Orthopedic Surgeon", "Ορθοπαιδικό Ιατρείο", "Orthopedic Office", "Musculoskeletal"),
  choice("Urologic", "Ουρολόγος", "Urologist", "Ουρολογικό Ιατρείο", "Urology Office", "Urologic"),
  choice("Ophthalmology", "Οφθαλμίατρος", "Ophthalmologist", "Οφθαλμολογικό Ιατρείο", "Ophthalmology Office", "Ophthalmology"),
  choice("internal-medicine", "Παθολόγος", "Internal Medicine Physician", "Παθολογικό Ιατρείο", "Internal Medicine Office", null),
  choice("Pediatric", "Παιδίατρος", "Pediatrician", "Παιδιατρικό Ιατρείο", "Pediatric Office", "Pediatric"),
  choice("PlasticSurgery", "Πλαστικός Χειρουργός", "Plastic Surgeon", "Ιατρείο Πλαστικής Χειρουργικής", "Plastic Surgery Office", "PlasticSurgery", "Πλαστική Χειρουργός"),
  choice("Pulmonary", "Πνευμονολόγος", "Pulmonologist", "Πνευμονολογικό Ιατρείο", "Pulmonology Office", "Pulmonary"),
  choice("Rheumatologic", "Ρευματολόγος", "Rheumatologist", "Ρευματολογικό Ιατρείο", "Rheumatology Office", "Rheumatologic"),
  choice("Physiotherapy", "Φυσικοθεραπευτής", "Physiotherapist", "Φυσικοθεραπευτήριο", "Physiotherapy Office", "Physiotherapy", "Φυσικοθεραπεύτρια"),
  choice("psychology", "Ψυχολόγος", "Psychologist", "Γραφείο Ψυχολογίας", "Psychology Office", null),
  choice("Psychiatric", "Ψυχίατρος", "Psychiatrist", "Ψυχιατρικό Ιατρείο", "Psychiatry Office", "Psychiatric"),
  choice("Otolaryngologic", "Ωτορινολαρυγγολόγος", "ENT Specialist", "Ωτορινολαρυγγολογικό Ιατρείο", "ENT Office", "Otolaryngologic"),
];

/** In Greek alphabetical order of the title, as the dropdowns show them (Αιματολόγος before Ακτινολόγος). */
export const SPECIALTY_CHOICES: readonly SpecialtyChoice[] = [...CHOICES].sort((first, second) => first.el.localeCompare(second.el, "el"));

export function specialtyById(id: string): SpecialtyChoice | null {
  return SPECIALTY_CHOICES.find((specialty) => specialty.id === id) ?? null;
}

/** The title for this doctor: the woman's form when the specialty has one and the name reads as a woman's. */
export function specialtyTitle(specialty: SpecialtyChoice, female: boolean): string {
  return female && specialty.elFemale ? specialty.elFemale : specialty.el;
}
