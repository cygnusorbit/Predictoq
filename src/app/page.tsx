import messages from "../../messages/en.json";
import { getTranslator } from "@/lib/i18n";

export default function HomePage() {
  const t = getTranslator("en", { en: messages });
  return (
    <main style={{ maxWidth: 640, margin: "15vh auto", padding: 24 }}>
      <h1>{t("home.title")}</h1>
      <p>{t("home.subtitle")}</p>
      <p style={{ fontSize: 13, opacity: 0.7 }}>{t("home.disclaimer")}</p>
    </main>
  );
}
