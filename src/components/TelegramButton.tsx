"use client";

import { useEffect, useRef } from "react";

/**
 * Telegram's official login button (telegram.org widget script). It only works on the domain set for the bot
 * with @BotFather (/setdomain), so it shows nothing on localhost.
 */
export function TelegramButton({ bot, authUrl, label }: { bot: string; authUrl: string; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || el.childElementCount > 0) return;
    const s = document.createElement("script");
    s.src = "https://telegram.org/js/telegram-widget.js?22";
    s.async = true;
    s.setAttribute("data-telegram-login", bot);
    s.setAttribute("data-size", "large");
    s.setAttribute("data-auth-url", authUrl);
    el.appendChild(s);
  }, [bot, authUrl]);
  return <div ref={box} className="tgbtn" aria-label={label} />;
}
