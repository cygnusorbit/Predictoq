import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { tr } from "@/lib/adminT";
import { BuilderBody, builderMetadata, loadBuilderPage } from "@/lib/builder/loadPage";
import { fromDbTime } from "@/lib/time";
import { getT } from "@/lib/t";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string; lang?: string }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const page = await loadBuilderPage(slug, sp.preview === "1", sp.lang, "post");
  return page ? builderMetadata(page) : {};
}

/** One blog post (Phase B4), made with the same builder as pages. */
export default async function PostPage({ params, searchParams }: Props) {
  const [{ slug }, sp, t] = await Promise.all([params, searchParams, getT()]);
  const page = await loadBuilderPage(slug, sp.preview === "1", sp.lang, "post");
  if (!page) notFound();
  const when = page.row.firstPublishedAt ? fromDbTime(page.row.firstPublishedAt) : null;
  const category = typeof page.data.root.props.category === "string" ? page.data.root.props.category : "";
  return (
    <article className="stack">
      <p className="muted navline">
        <Link href="/blog">{tr(t, "app.blog.title", "Blog")}</Link>
        {category ? <> / <Link href={`/blog?category=${encodeURIComponent(category)}`}>{category}</Link></> : null}
        {when ? <> · <time dateTime={when}>{when.slice(0, 10)}</time></> : null}
      </p>
      {/* A post's title is its heading, so writers start straight with the text. */}
      <h1>{page.title}</h1>
      <BuilderBody page={page} />
    </article>
  );
}
