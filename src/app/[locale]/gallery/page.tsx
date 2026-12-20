import type { Metadata } from "next";
import { renderSectionPage, sectionPageMetadata } from "../section-page";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/gallery">): Promise<Metadata> {
  const { locale } = await params;
  return sectionPageMetadata("gallery", locale);
}

export default async function GalleryPage({
  params,
}: PageProps<"/[locale]/gallery">) {
  const { locale } = await params;
  return renderSectionPage("gallery", locale);
}
