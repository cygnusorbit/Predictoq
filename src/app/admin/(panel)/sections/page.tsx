import { PageList } from "../pages/PageList";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ tab?: string; saved?: string; error?: string; confirm?: string }> };

/** Admin > Sections (Phase B6): saved sections, shown on many pages through the Saved section widget. */
export default async function SectionsPage({ searchParams }: Props) {
  return <PageList kind="section" sp={await searchParams} />;
}
