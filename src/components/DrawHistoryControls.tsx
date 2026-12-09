import Link from "next/link";
import { pageWindow } from "@/lib/lottery/view";

type PagerProps = {
  page: number;
  pages: number;
  href: (page: number) => string;
  labels: { prev: string; next: string; count: string; nav: string };
};

/** Pagination kept on one row: previous, a short window of page numbers, next. */
export function Pager({ page, pages, href, labels }: PagerProps) {
  if (pages <= 1) return null;
  const items = pageWindow(page, pages);
  return (
    <nav className="pager" aria-label={labels.nav}>
      {page > 1 ? <Link className="pagerbtn" href={href(page - 1)} rel="prev" aria-label={labels.prev} scroll={false}>‹</Link> : <span className="pagerbtn off" aria-hidden="true">‹</span>}
      <span className="pagerpages">
        {items.map((it, i) =>
          it === null ? (
            <span key={`gap-${i}`} className="pagergap" aria-hidden="true">…</span>
          ) : it === page ? (
            <span key={it} className="pagerbtn on" aria-current="page">{it}</span>
          ) : (
            <Link key={it} className="pagerbtn" href={href(it)} scroll={false}>{it}</Link>
          ),
        )}
      </span>
      <span className="pagercount muted">{labels.count}</span>
      {page < pages ? <Link className="pagerbtn" href={href(page + 1)} rel="next" aria-label={labels.next} scroll={false}>›</Link> : <span className="pagerbtn off" aria-hidden="true">›</span>}
    </nav>
  );
}
