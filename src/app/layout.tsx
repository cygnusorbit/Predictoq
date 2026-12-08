import type { ReactNode } from "react";
import "@/styles/tokens.css";
import "./globals.css";
import { t } from "@/lib/t";

export const metadata = { title: t("app.name"), description: t("app.home.intro") };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark">
      <body>{children}</body>
    </html>
  );
}
