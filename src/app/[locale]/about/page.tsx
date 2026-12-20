import type { Metadata } from "next";
import { renderSectionPage, sectionPageMetadata } from "../section-page";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/about">): Promise<Metadata> {
  const { locale } = await params;
  return sectionPageMetadata("about", locale);
}

export default async function AboutPage({
  params,
}: PageProps<"/[locale]/about">) {
  const { locale } = await params;
  return renderSectionPage("about", locale);
}
