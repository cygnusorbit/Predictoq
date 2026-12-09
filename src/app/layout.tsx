import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import "@/styles/tokens.css";
import "./globals.css";
import { getBrand } from "@/lib/brand";
import { getLocale, getT } from "@/lib/t";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [brand, t] = await Promise.all([getBrand(), getT()]);
  return {
    title: brand.appName,
    description: t("app.home.intro"),
    icons: brand.iconId !== null ? { icon: `/brand/icon?v=${brand.iconId}` } : undefined,
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [brand, locale] = await Promise.all([getBrand(), getLocale()]);
  // Only an admin-saved primary color overrides the theme file, and only after the contrast check.
  const style =
    brand.primary && brand.primaryText
      ? ({ "--brand-primary": brand.primary, "--brand-primary-text": brand.primaryText } as CSSProperties)
      : undefined;
  return (
    <html lang={locale} data-theme={brand.mode} style={style}>
      <body>
        {brand.css ? <style dangerouslySetInnerHTML={{ __html: brand.css }} /> : null}
        {children}
      </body>
    </html>
  );
}
