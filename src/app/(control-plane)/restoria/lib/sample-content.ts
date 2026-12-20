// ui-text-keep-file: site texts written into a prospect's sample site (Greek and English pairs), not editor text
/**
 * A prospect's sample site (plan 39 task 6, `prospect-sample.ts`) without the doctor example's leftovers:
 * - Contact the prospect did not give is dropped: the example's phone and email, its WhatsApp / Viber mobile, its
 *   social pages, its DoctorAnytime and Google Maps links (and the texts and button that pointed to DoctorAnytime).
 *   A sample must never carry the example's made-up numbers to a real doctor.
 * - For a specialty other than the example's (urology), the texts bound to urology («Κυστεοσκόπηση», «ουρολογική
 *   φροντίδα», the CV's urology titles) become neutral texts that fit any doctor and name his specialty.
 * The example's address stays (a city alone is not an address). Pure: JSON in, JSON out; the site's save checks it.
 */
import { greekNameForms } from "./greek-name-forms";
import { specialtyById, specialtyTitle, type SpecialtyChoice } from "./specialties";

type Json = Record<string, unknown>;

/** What the prospect gave (`Client`'s fields). */
export interface SampleProspect {
  readonly name: string;
  readonly specialtyId: string;
  readonly phone: string;
  readonly email: string;
}

/** The doctor example is a urologist: its specialty texts fit that specialty only. */
export const EXAMPLE_SPECIALTY_ID = "Urologic";
/** Where the header's booking button goes once the example's DoctorAnytime link is gone. */
const CONTACT_PAGE_SLUG = "contact";
const UROLOGY_WORDS = /ουρολογ|urolog/i;
const DOCTORANYTIME = /doctoranytime/i;

/** For a specialty the list lacks («Άλλη»): plain words. */
const ANY_DOCTOR: SpecialtyChoice = { id: "", el: "Ιατρός", en: "Doctor", brandEl: "Ιατρείο", brandEn: "Medical Office", medicalSpecialty: null };

function isJson(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function objectAt(parent: Json, key: string): Json | null {
  const value = parent[key];
  return isJson(value) ? value : null;
}

function listAt(parent: Json, key: string): Json[] {
  const value = parent[key];
  return Array.isArray(value) ? value.filter(isJson) : [];
}

/** Both languages of a site text, as one string («el en»), for a word search. */
function textOf(value: unknown): string {
  return isJson(value) ? `${String(value.el ?? "")} ${String(value.en ?? "")}` : String(value ?? "");
}

/** Every section of every page. */
function sections(site: Json): Json[] {
  return listAt(site, "pages").flatMap((page) => listAt(page, "sections"));
}

function sectionsOfType(site: Json, type: string): Json[] {
  return sections(site).filter((section) => section.type === type);
}

/** Every key of `record` set to `null` (each social page, each listing link). */
function allNull(record: Json | null): Json {
  return Object.fromEntries(Object.keys(record ?? {}).map((key) => [key, null]));
}

// ---------------------------------------------------------------------------------------------------------
// Contact the prospect did not give

/** «… επικοινωνήστε στο info@example.gr.» → «… επικοινωνήστε με το ιατρείο.»: the privacy text names the address. */
function replaceEmailInTexts(value: unknown, email: string): void {
  if (Array.isArray(value)) return value.forEach((item) => replaceEmailInTexts(item, email));
  if (!isJson(value)) return;
  const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (typeof value.el === "string") value.el = value.el.replace(new RegExp(`(?:\\s+(?:στο|στη|στην))?\\s+${escaped}`, "g"), " με το ιατρείο");
  if (typeof value.en === "string") value.en = value.en.replace(new RegExp(escaped, "g"), "the office");
  for (const child of Object.values(value)) replaceEmailInTexts(child, email);
}

function dropExampleContact(site: Json, prospect: SampleProspect): void {
  const contact = objectAt(site, "contact");
  if (contact) {
    // The prospect's own phone and email came in through his client file; without them, none.
    if (!prospect.phone.trim()) contact.phone = "";
    const exampleEmail = !prospect.email.trim() && typeof contact.email === "string" ? contact.email : "";
    if (exampleEmail) replaceEmailInTexts(site, exampleEmail);
    if (!prospect.email.trim()) contact.email = null;
    contact.mobile = null;
    contact.socials = allNull(objectAt(contact, "socials"));
    matchFormNoticeToContact(site, Boolean(prospect.phone.trim()), Boolean(prospect.email.trim()));
  }
  site.presence = allNull(objectAt(site, "presence"));
  dropExampleBooking(site);
  dropReviewLinks(site);
}

/** The example's notice offers a call and an email; a sample without one of them offers only what it shows. */
function formNotice(hasPhone: boolean, hasEmail: boolean): { el: string; en: string } {
  const el = "Η φόρμα δεν είναι διαθέσιμη αυτή τη στιγμή.";
  const en = "The form is not available at the moment.";
  if (hasPhone && hasEmail) return { el: `${el} Καλέστε μας ή στείλτε μας email.`, en: `${en} Please call us or send us an email.` };
  if (hasPhone) return { el: `${el} Καλέστε μας.`, en: `${en} Please call us.` };
  if (hasEmail) return { el: `${el} Στείλτε μας email.`, en: `${en} Please send us an email.` };
  return { el, en };
}

/** The contact form's notice (shown while it cannot send) names only the phone and email the sample keeps. */
function matchFormNoticeToContact(site: Json, hasPhone: boolean, hasEmail: boolean): void {
  if (hasPhone && hasEmail) return;
  for (const form of sectionsOfType(site, "contact-form")) {
    const props = objectAt(form, "props");
    if (props) props.disabledNotice = formNotice(hasPhone, hasEmail);
  }
}

/** The header's booking button pointed to the example's DoctorAnytime page: it goes to the contact page instead. */
function dropExampleBooking(site: Json): void {
  const header = objectAt(objectAt(site, "site") ?? {}, "header");
  const cta = header ? objectAt(header, "cta") : null;
  if (!header || !cta || String(cta.href ?? "").startsWith("/")) return;
  const hasContactPage = listAt(site, "pages").some((page) => page.slug === CONTACT_PAGE_SLUG);
  header.cta = hasContactPage ? { ...cta, href: `/${CONTACT_PAGE_SLUG}` } : null;
  if (hasContactPage) dropSelfLinkingBookingBand(site);
}

/**
 * A `cta-band`'s booking button follows the header's button. Once that button leads to the contact page, the band on
 * the contact page would link to the page it is on: it goes (the page's contact details still give the phone).
 * Shared with the quickstart's booking rule.
 */
export function dropSelfLinkingBookingBand(site: Json): void {
  const contactPage = listAt(site, "pages").find((page) => page.slug === CONTACT_PAGE_SLUG);
  if (!contactPage) return;
  contactPage.sections = (Array.isArray(contactPage.sections) ? contactPage.sections : []).filter(
    (entry) => !(isJson(entry) && entry.type === "cta-band"),
  );
}

/** The example's reviews link to its DoctorAnytime page, and two texts send visitors there. */
function dropReviewLinks(site: Json): void {
  const rating = objectAt(site, "rating");
  for (const review of rating ? listAt(rating, "featuredReviews") : []) {
    review.sourceUrl = "";
    review.source = null;
  }
  neutralDoctorAnytimeTexts(site);
}

/**
 * The two texts that send visitors to the example's DoctorAnytime page (the reviews strip's note and the contact
 * form's introduction), made neutral. Also used for a new site made from a client file without a DoctorAnytime link.
 */
export function neutralDoctorAnytimeTexts(site: Json): void {
  for (const strip of sectionsOfType(site, "reviews-strip")) {
    const props = objectAt(strip, "props");
    if (props && DOCTORANYTIME.test(textOf(props.note))) props.note = { el: "Βαθμολογία και κριτικές ασθενών", en: "Patient rating and reviews" };
  }
  for (const form of sectionsOfType(site, "contact-form")) {
    const props = objectAt(form, "props");
    // Holds whether the form sends or not: a new site's form stays off until sending is set up (UXF2-B6-E review).
    if (props && DOCTORANYTIME.test(textOf(props.intro))) props.intro = { el: "Για ραντεβού ή ερωτήσεις, επικοινωνήστε μαζί μας.", en: "For appointments or questions, please get in touch." };
  }
}

// ---------------------------------------------------------------------------------------------------------
// Neutral texts for another specialty

/** The words a text needs about this doctor. */
interface DoctorWords {
  readonly female: boolean;
  /** «καρδιολόγος» / «cardiologist», as inside a sentence. */
  readonly titleEl: string;
  readonly titleEn: string;
  /** «Καρδιολόγος» / «Cardiologist», as a heading. */
  readonly headingEl: string;
  readonly headingEn: string;
  readonly brandEl: string;
  readonly brandEn: string;
  /** «Η Δρ. Ιωαννίδου» / the name as the English texts have it. */
  readonly subjectEl: string;
  readonly nameEn: string;
}

/** «a cardiologist», «an oncologist». */
function withArticle(word: string): string {
  return /^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`;
}

function doctorWords(site: Json, prospect: SampleProspect): DoctorWords {
  const specialty = specialtyById(prospect.specialtyId) ?? ANY_DOCTOR;
  const forms = greekNameForms(prospect.name);
  const headingEl = specialtyTitle(specialty, forms.female);
  const practice = objectAt(site, "practice");
  const nameEn = String(objectAt(practice ?? {}, "doctorName")?.en ?? "") || prospect.name;
  return {
    female: forms.female,
    titleEl: headingEl.toLocaleLowerCase("el"),
    titleEn: specialty.en.toLowerCase(),
    headingEl,
    headingEn: specialty.en,
    brandEl: specialty.brandEl,
    brandEn: specialty.brandEn,
    subjectEl: `${forms.female ? "Η" : "Ο"} ${forms.short.nominative}`,
    nameEn,
  };
}

/** The example's two services, made neutral: their pictures stay, their texts and addresses change. */
function neutralServices(services: readonly Json[], words: DoctorWords): Json[] {
  const article = words.female ? "η" : "ο";
  const generic: Json[] = [
    {
      slug: "examination",
      name: { el: "Κλινική εξέταση", en: "Clinical Examination" },
      description: { el: "Πλήρης εξέταση και ενημέρωση για τα επόμενα βήματα.", en: "A full examination and a clear talk about the next steps." },
      body: {
        el: `Στην κλινική εξέταση ${article} ${words.titleEl} ακούει το ιστορικό σας, σας εξετάζει και εξηγεί τι χρειάζεται. Το κείμενο αυτό είναι παράδειγμα και δεν αποτελεί ιατρική οδηγία.\n\nΓια να κλείσετε ραντεβού, χρησιμοποιήστε το κουμπί παρακάτω.`,
        en: `In the clinical examination the ${words.titleEn} listens to your history, examines you and explains what is needed. This text is a sample and is not medical advice.\n\nTo book an appointment, use the button below.`,
      },
      seo: {
        title: { el: `Κλινική εξέταση — ${words.headingEl}`, en: `Clinical examination — ${words.headingEn}` },
        description: { el: "Πλήρης εξέταση και ενημέρωση για τα επόμενα βήματα. Κλείστε ραντεβού online.", en: "A full examination and a clear talk about the next steps. Book an appointment online." },
      },
    },
    {
      slug: "consultation",
      name: { el: "Ιατρική συμβουλή", en: "Consultation" },
      description: { el: "Αρχική εκτίμηση και καθοδήγηση.", en: "Initial assessment and guidance." },
      body: null,
      seo: {
        title: { el: `Ιατρική συμβουλή — ${words.headingEl}`, en: `Consultation — ${words.headingEn}` },
        description: { el: "Αρχική εκτίμηση και καθοδήγηση. Κλείστε ραντεβού online.", en: "Initial assessment and guidance. Book an appointment online." },
      },
    },
  ];
  // The example's own pictogram shows its procedure: the neutral ones use the section's default icon.
  return services.slice(0, generic.length).map((service, index) => ({ ...service, ...generic[index], icon: null }));
}

/** A CV or credential title bound to urology, in neutral words; any other stays. */
function neutralTitle(entry: Json, replacement: { el: string; en: string }): Json {
  return UROLOGY_WORDS.test(textOf(entry.title)) ? { ...entry, title: replacement } : entry;
}

function neutralPractice(practice: Json, words: DoctorWords): void {
  practice.services = neutralServices(listAt(practice, "services"), words);
  practice.expertise = [
    { el: "Διάγνωση και θεραπεία", en: "Diagnosis and treatment" },
    { el: "Προληπτικός έλεγχος", en: "Preventive check-ups" },
  ];
  practice.credentials = listAt(practice, "credentials").map((entry) =>
    neutralTitle(entry, { el: `Τίτλος ειδικότητας: ${words.headingEl}`, en: `Specialty title: ${words.headingEn}` }),
  );
  const cv = objectAt(practice, "cv");
  if (!cv) return;
  cv.experience = listAt(cv, "experience").map((entry) =>
    neutralTitle(entry, { el: words.female ? "Επιμελήτρια ιατρός" : "Επιμελητής ιατρός", en: "Attending Physician" }),
  );
  cv.memberships = listAt(cv, "memberships").map((entry) => neutralTitle(entry, { el: "Ιατρικός Σύλλογος", en: "Medical Association" }));
}

function neutralPages(site: Json, words: DoctorWords): void {
  for (const hero of sectionsOfType(site, "doctor-hero")) {
    const props = objectAt(hero, "props");
    if (props) props.trustLine = { el: `Άνω των 15 ετών εμπειρίας ως ${words.titleEl}.`, en: `Over 15 years of experience as ${withArticle(words.titleEn)}.` };
  }
  const pronoun = words.female ? "She" : "He";
  for (const about of sectionsOfType(site, "about-doctor")) {
    const props = objectAt(about, "props");
    if (!props) continue;
    props.body = {
      el: `${words.subjectEl} είναι ${words.titleEl} με πάνω από δεκαπέντε χρόνια εμπειρίας στη διάγνωση και τη θεραπεία. Πιστεύει σε μια σχέση εμπιστοσύνης με κάθε ασθενή: χρόνο για την ακρόαση, σαφείς εξηγήσεις και θεραπευτικό πλάνο που προσαρμόζεται στις ανάγκες του.`,
      en: `${words.nameEn} is ${withArticle(words.titleEn)} with more than fifteen years of experience in diagnosis and treatment. ${pronoun} believes in a relationship of trust with every patient: time to listen, clear explanations and a treatment plan tailored to their needs.`,
    };
  }
  const servicesPage = listAt(site, "pages").find((page) => page.slug === "services");
  const seo = servicesPage ? objectAt(servicesPage, "seo") : null;
  if (seo) {
    seo.description = {
      el: `${words.brandEl}: κλινική εξέταση και ιατρική συμβουλή. Κλείστε ραντεβού online.`,
      en: `${words.brandEn}: clinical examination and consultation. Book an appointment online.`,
    };
  }
}

/** The sample's content (`site`, as JSON) for `prospect`: see the module note. A new object; `site` is not changed. */
export function sampleContent(site: unknown, prospect: SampleProspect): Json {
  const draft = structuredClone(site) as Json;
  dropExampleContact(draft, prospect);
  if (prospect.specialtyId === EXAMPLE_SPECIALTY_ID) return draft;
  const words = doctorWords(draft, prospect);
  const practice = objectAt(draft, "practice");
  if (practice) neutralPractice(practice, words);
  neutralPages(draft, words);
  return draft;
}
