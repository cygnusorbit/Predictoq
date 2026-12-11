import Link from "next/link";
import type { ReactNode } from "react";
import { tr } from "@/lib/adminT";
import { safeNext } from "@/lib/auth/memberRules";

type T = (key: string, values?: Record<string, string | number>) => string;

/** Shown in place of a members-only feature to visitors: what it is, and a sign-in button that comes back here. */
export function SignInToUse({ t, next, what }: { t: T; next: string; what?: string }) {
  return (
    <section className="panel stack signinuse">
      <h2>{tr(t, "app.members.signInTitle", "Sign in to use this")}</h2>
      <p className="muted">{what ?? tr(t, "app.members.signInText", "This part of Predictoq is for signed-in members. Signing in is free with Telegram or Google.")}</p>
      <p><Link className="btn primary" href={`/login?next=${encodeURIComponent(safeNext(next))}`}>{tr(t, "app.members.signInButton", "Sign in")}</Link></p>
    </section>
  );
}

/** Renders the children, or the sign-in panel when the feature is locked for this visitor. */
export function MembersGate({ locked, t, next, children }: { locked: boolean; t: T; next: string; children: ReactNode }) {
  return locked ? <SignInToUse t={t} next={next} /> : <>{children}</>;
}
