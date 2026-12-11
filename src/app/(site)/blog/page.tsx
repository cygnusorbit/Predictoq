import type { Metadata } from "next";
import Link from "next/link";
import { tr } from "@/lib/adminT";
import { categoriesOf } from "@/lib/builder/feed";
import { listPosts } from "@/lib/builder/store";
import { getSettingValues } from "@/lib/settings";
import { getT } from "@/lib/t";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ category?: string; page?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: tr(t, "app.blog.title", "Blog"), alternates: { types: { "application/rss+xml": "/blog/rss.xml" } } };
}

const day = (iso: string): string => iso.slice(0, 10);

/** Blog list (Phase B4): published posts, newest first, with a category filter and pages of posts. */
export default async function BlogPage({ searchParams }: Props) {
  const [sp, t, s, posts] = await Promise.all([searchParams, getT(), getSettingValues(), listPosts()]);
  const per = Math.max(3, Math.min(50, Number(s["blog.perPage"]) || 10));
  const cats = categoriesOf(posts);
  const active = cats.find((c) => c.name === sp.category)?.name;
  const inCat = active ? posts.filter((p) => p.category === active) : posts;
  const pages = Math.max(1, Math.ceil(inCat.length / per));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(sp.page) || 1)));
  const shown = inCat.slice((page - 1) * per, page * per);
  const href = (n: number) => `/blog?${new URLSearchParams({ ...(active ? { category: active } : {}), ...(n > 1 ? { page: String(n) } : {}) }).toString()}`.replace(/\?$/, "");
  return (
    <div className="stack" style={{ maxWidth: 760 }}>
      <div className="row">
        <h1 className="grow">{tr(t, "app.blog.title", "Blog")}</h1>
        <a className="btn" href="/blog/rss.xml">{tr(t, "app.blog.rss", "RSS feed")}</a>
      </div>
      {cats.length > 0 ? (
        <nav className="tabs" aria-label={tr(t, "app.blog.categories", "Categories")}>
          <Link href="/blog" aria-current={active ? undefined : "page"}>{tr(t, "app.blog.all", "All")} {posts.length}</Link>
          {cats.map((c) => (
            <Link key={c.name} href={`/blog?category=${encodeURIComponent(c.name)}`} aria-current={active === c.name ? "page" : undefined}>{c.name} {c.count}</Link>
          ))}
        </nav>
      ) : null}
      {shown.length === 0 ? <div className="panel empty">{tr(t, "app.blog.empty", "No posts yet.")}</div> : null}
      {shown.map((p) => (
        <article key={p.slug} className="panel stack">
          <div className="muted pb-small">
            <time dateTime={p.publishedAt}>{day(p.publishedAt)}</time>
            {p.category ? <> · <Link href={`/blog?category=${encodeURIComponent(p.category)}`}>{p.category}</Link></> : null}
          </div>
          <h2><Link href={`/blog/${p.slug}`}>{p.title}</Link></h2>
          {p.excerpt ? <p className="muted">{p.excerpt}</p> : null}
          <p><Link href={`/blog/${p.slug}`}>{tr(t, "app.blog.read", "Read the post")}</Link></p>
        </article>
      ))}
      {pages > 1 ? (
        <nav className="row" aria-label={tr(t, "app.blog.pages", "More posts")}>
          {page > 1 ? <Link className="btn" href={href(page - 1)}>← {tr(t, "app.blog.newer", "Newer posts")}</Link> : null}
          <span className="grow muted">{tr(t, "app.blog.pageOf", "Page {n} of {total}", { n: page, total: pages })}</span>
          {page < pages ? <Link className="btn" href={href(page + 1)}>{tr(t, "app.blog.older", "Older posts")} →</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}
