import type { ReactNode } from "react";
import messages from "../../messages/en.json";

export const metadata = { title: messages.home.title, description: messages.home.subtitle };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0 }}>{children}</body>
    </html>
  );
}
