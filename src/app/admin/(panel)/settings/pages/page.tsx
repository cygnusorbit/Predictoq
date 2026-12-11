import { PageList } from "./PageList";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ tab?: string; saved?: string; error?: string; confirm?: string }> };

export default async function PagesPage({ searchParams }: Props) {
  return <PageList kind="page" sp={await searchParams} />;
}
