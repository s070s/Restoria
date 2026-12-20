import type { Metadata } from "next";
import { renderLegalPage, sectionPageMetadata } from "../section-page";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/cookies">): Promise<Metadata> {
  const { locale } = await params;
  return sectionPageMetadata("cookies", locale);
}

export default async function CookiesPage({
  params,
}: PageProps<"/[locale]/cookies">) {
  const { locale } = await params;
  return renderLegalPage("cookies", locale);
}
