import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BuilderBody, builderMetadata, loadBuilderPage } from "@/lib/builder/loadPage";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string; lang?: string }> };

/**
 * A page made in Settings > Website > Pages, at predictoq.com/<slug>. Rendered on the server from the saved data, so no editor
 * code reaches visitors. App pages (markets, library, ...) are static routes and always win over this one.
 */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const page = await loadBuilderPage(slug, sp.preview === "1", sp.lang, "page");
  return page ? builderMetadata(page) : {};
}

export default async function BuilderPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const page = await loadBuilderPage(slug, sp.preview === "1", sp.lang, "page");
  if (!page) notFound();
  return <BuilderBody page={page} />;
}
