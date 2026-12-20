# Greek business-identity footer data — `identity.legal`

`identity.legal` — legal name, ΑΦΜ (VAT number), ΔΟΥ (tax office), ΓΕΜΗ (business
registry number), registered address — for a small footer block most Greek businesses
are expected to carry:

```json
"identity": {
  "legal": {
    "legalName": { "el": "Εταιρεία ΑΕ", "en": "Company SA" },
    "vatNumber": "123456789",
    "doy": "Α' Αθηνών",
    "gemi": "001234567000",
    "registeredAddress": null
  }
}
```

The whole block defaults to `null`, and every field inside it is independently nullable —
[`src/components/layout/footer.tsx`](../../../src/components/layout/footer.tsx) renders a small
line under the footer's columns only when at least one field is set, joining whichever
parts exist with " · ". An empty (or blank) `registeredAddress` prints nothing: the footer never repeats the office
address as the seat (Owner 2026-11-22, replacing UXF-33's fallback), and `legal: null` prints no
line at all. The hand-over guide and «Δημοσίευση στο Google…»
ask for the seat only while the office has no address either (`missingLegalDetails`; the office address already shows in the footer's contact column). *Which* of these fields Greek law actually mandates per entity type (sole
trader vs. ΙΚΕ vs. ΑΕ, etc.) is a separate, still-open question (h22-03) — this schema only
carries whatever values exist, it doesn't decide what launch requires.
