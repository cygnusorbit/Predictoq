export type TelegramOptions = {
  token: string;
  chatId: string;
  text: string;
  fetchImpl?: typeof fetch;
};

/** Sends one Telegram message. Errors never include the bot token. */
export async function sendTelegram(opts: TelegramOptions): Promise<void> {
  const doFetch = opts.fetchImpl ?? fetch;
  let status = 0;
  try {
    const res = await doFetch(`https://api.telegram.org/bot${opts.token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: opts.chatId, text: opts.text }),
    });
    status = res.status;
    if (res.ok) return;
  } catch {
    throw new Error("Telegram send failed: network error");
  }
  throw new Error(`Telegram send failed: HTTP ${status}`);
}
