import { describe, expect, it } from "vitest";
import { videoEmbed } from "@/lib/builder/video";

describe("video addresses", () => {
  it("accepts YouTube and Vimeo links and embeds YouTube without cookies", () => {
    const yt = "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ";
    for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ", "https://youtube.com/shorts/dQw4w9WgXcQ", "https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=10"]) expect(videoEmbed(u)?.src).toBe(yt);
    expect(videoEmbed("https://vimeo.com/76979871")).toEqual({ src: "https://player.vimeo.com/video/76979871", provider: "vimeo" });
  });
  it("refuses everything else", () => {
    for (const u of ["http://youtu.be/dQw4w9WgXcQ", "https://evil.example/watch?v=dQw4w9WgXcQ", "https://youtube.com/watch?v=short", "javascript:alert(1)", "https://vimeo.com/abc", 5]) expect(videoEmbed(u)).toBeNull();
  });
});
