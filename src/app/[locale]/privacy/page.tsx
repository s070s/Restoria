import type { Metadata } from "next";
import { renderLegalPage, sectionPageMetadata } from "../section-page";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const { locale } = await params;
  return sectionPageMetadata("privacy", locale);
}

export default async function PrivacyPage({
  params,
}: PageProps<"/[locale]/privacy">) {
  const { locale } = await params;
  return renderLegalPage("privacy", locale);
}
