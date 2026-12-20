import type { Metadata } from "next";
import { renderLegalPage, sectionPageMetadata } from "../section-page";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/terms">): Promise<Metadata> {
  const { locale } = await params;
  return sectionPageMetadata("terms", locale);
}

export default async function TermsPage({
  params,
}: PageProps<"/[locale]/terms">) {
  const { locale } = await params;
  return renderLegalPage("terms", locale);
}
