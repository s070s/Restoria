/**
 * How wide an editor field is (plan 64): a box sized to what usually goes in it, so a name is not as wide as a
 * paragraph. The size is a class on the control (`field-size-<size>`, rules in `ui-kit/styles.ts`); every size is
 * `width: 100%` with a cap, so a narrow panel still fills its column.
 */
export type FieldSize = "xs" | "s" | "m" | "l" | "full";

/** The kinds of control the editor draws: the default size comes from the kind. */
type FieldControl = "text" | "number" | "date" | "time" | "tel" | "email" | "url" | "select" | "multiline" | "rich";

const DEFAULT_SIZE: Record<Exclude<FieldControl, "select">, FieldSize> = {
  text: "m",
  number: "xs",
  date: "s",
  time: "s",
  tel: "s",
  email: "m",
  url: "l",
  multiline: "full",
  rich: "full",
};

/** A dropdown is as wide as its longest option (capped at its column), not a size of the scale. */
const SELECT_CLASS = "field-size-fit";

/** Sizes by the last part of a field's path (without its `.el` / `.en`), for single-line text and number fields. */
const SIZE_BY_FIELD_NAME: Readonly<Record<string, FieldSize>> = {
  // Short codes and figures.
  zip: "xs",
  year: "xs",
  duration: "xs",
  order: "xs",
  limit: "xs",
  count: "xs",
  port: "xs",
  average: "xs",
  stars: "xs",
  period: "s",
  vatNumber: "s",
  gemi: "s",
  doy: "s",
  registrationNo: "s",
  phone: "s",
  mobile: "s",
  lat: "s",
  lng: "s",
  asOf: "s",
  originalDate: "s",
  reviewedAt: "s",
  slug: "m",
  seed: "s",
  // Names.
  name: "m",
  doctorName: "m",
  specialty: "m",
  group: "m",
  city: "m",
  area: "m",
  institution: "m",
  author: "m",
  label: "m",
  // Titles, headlines, addresses and links.
  title: "l",
  heading: "l",
  headline: "l",
  kicker: "l",
  subtitle: "l",
  trustLine: "l",
  brandLine: "l",
  legalName: "l",
  street: "l",
  full: "l",
  registeredAddress: "l",
  domain: "l",
  url: "l",
  href: "l",
  path: "l",
  link: "l",
  linkHref: "l",
  embedUrl: "l",
  sourceUrl: "l",
  alt: "l",
  imageAlt: "l",
  caption: "l",
  message: "l",
  successMessage: "l",
  q: "l",
  key: "l",
  token: "l",
  // Running text, also when a spec keeps it on one line.
  description: "full",
  body: "full",
  text: "full",
  intro: "full",
  blurb: "full",
  note: "full",
  serviceNote: "full",
  consentText: "full",
  a: "full",
  robotsExtra: "full",
};

/** Sizes of single fields by their whole path, where the last part alone would mislead. */
const SIZE_BY_PATH: Readonly<Record<string, FieldSize>> = {
  "contact.address.full": "l",
  "identity.legal.legalName.el": "l",
  "identity.legal.legalName.en": "l",
};

const LOCALE_SUFFIX = /\.(el|en)$/;

function lastFieldName(path: string): string {
  const withoutLocale = path.replace(LOCALE_SUFFIX, "");
  return withoutLocale.slice(withoutLocale.lastIndexOf(".") + 1);
}

/** The size of the field at a label path drawn as `control`. Running text (multiline, rich) is always full width. */
export function fieldSizeFor(path: string, control: Exclude<FieldControl, "select">): FieldSize {
  const defaultSize = DEFAULT_SIZE[control];
  if (control !== "text" && control !== "number") return defaultSize;
  return SIZE_BY_PATH[path] ?? SIZE_BY_FIELD_NAME[lastFieldName(path)] ?? defaultSize;
}

/** The class to put on a control, next to `field-input`. */
export function fieldSizeClass(path: string, control: FieldControl): string {
  if (control === "select") return SELECT_CLASS;
  return `field-size-${fieldSizeFor(path, control)}`;
}
