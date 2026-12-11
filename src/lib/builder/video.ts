/** Video widget: only YouTube (shown through youtube-nocookie.com) and Vimeo. Returns the embed address, or null. */
export function videoEmbed(raw: unknown): { src: string; provider: "youtube" | "vimeo" } | null {
  if (typeof raw !== "string") return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let id: string | null = null;
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.pathname === "/watch" ? u.searchParams.get("v") : (/^\/(?:embed|shorts|live)\/([^/]+)/.exec(u.pathname)?.[1] ?? null);
  } else if (host === "youtu.be") {
    id = u.pathname.slice(1).split("/")[0] ?? null;
  } else if (host === "vimeo.com" || host === "player.vimeo.com") {
    const v = /^\/(?:video\/)?(\d{6,12})$/.exec(u.pathname)?.[1];
    return v ? { src: `https://player.vimeo.com/video/${v}`, provider: "vimeo" } : null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? { src: `https://www.youtube-nocookie.com/embed/${id}`, provider: "youtube" } : null;
}
