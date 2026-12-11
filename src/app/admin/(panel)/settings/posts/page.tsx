import { PageList } from "../pages/PageList";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ tab?: string; saved?: string; error?: string; confirm?: string }> };

/** Settings > Website > Blog (Phase B4): blog posts, made with the page builder and shown at /blog. */
export default async function PostsPage({ searchParams }: Props) {
  return <PageList kind="post" sp={await searchParams} />;
}
