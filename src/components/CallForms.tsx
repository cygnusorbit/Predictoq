"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PickCell, fill, type Choice } from "@/components/FourDSearch";
import { Toggle } from "@/components/Toggle";
import { createMyBot, lockDigitCalls, lockNextDraw, removeMyBot, saveLeagueProfile, toggleMyBot, type GameActionResult } from "@/app/actions/games";
import { NUMBERS_PER_ENTRY, callPoints, encodeDigitCall, type DigitCall } from "@/lib/lottery/predict";

/** Text for a failed action, by the short code the action returns. "failed" is the fallback. */
export type ErrorLabels = Record<string, string>;

/** Runs one action: shows the error under the form, or refreshes the page so it shows the locked state. */
function useAction(errors: ErrorLabels) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<GameActionResult>, done?: () => void): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const res = await action();
      if (res.ok) {
        done?.();
        router.refresh();
      } else setError(errors[res.error] ?? errors.failed ?? "");
    } catch {
      setError(errors.failed ?? "");
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

const Err = ({ text }: { text: string | null }) => (text ? <p className="drawfind-error" role="alert">{text}</p> : null);

/** Five different random 4-digit numbers, from the browser's secure random source. */
function quickPick(): string[] {
  const out: string[] = [];
  const buf = new Uint32Array(1);
  while (out.length < NUMBERS_PER_ENTRY) {
    crypto.getRandomValues(buf);
    if (buf[0]! >= 4_294_960_000) continue; // keeps every number equally likely
    const n = String(buf[0]! % 10000).padStart(4, "0");
    if (!out.includes(n)) out.push(n);
  }
  return out;
}

// ---- Call the Next Draw --------------------------------------------------------------------------------------------

export type NextDrawLabels = { numberLabel: string; quick: string; lock: string; bad: string; errors: ErrorLabels };

export function NextDrawForm({ game, drawDate, labels }: { game: string; drawDate: string; labels: NextDrawLabels }) {
  const [nums, setNums] = useState<string[]>(Array(NUMBERS_PER_ENTRY).fill(""));
  const { busy, error, setError, run } = useAction(labels.errors);
  const set = (i: number, v: string) => setNums((a) => a.map((x, j) => (j === i ? v.replace(/\D/g, "").slice(0, 4) : x)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (nums.some((n) => !/^\d{4}$/.test(n)) || new Set(nums).size !== nums.length) {
      setError(labels.bad);
      return;
    }
    void run(() => lockNextDraw(game, drawDate, nums));
  };
  return (
    <form className="callform stack" onSubmit={submit} noValidate>
      <div className="callnums" role="group" aria-label={labels.numberLabel.replace("{n}", "1-5")}>
        {nums.map((n, i) => (
          <input
            key={i}
            className="input callinput"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={n}
            placeholder="0000"
            aria-label={fill(labels.numberLabel, { n: String(i + 1) })}
            onChange={(e) => set(i, e.target.value)}
          />
        ))}
      </div>
      <div className="gamebar">
        <button type="button" className="btn" onClick={() => setNums(quickPick())}>{labels.quick}</button>
        <button type="submit" className="btn primary" aria-busy={busy} disabled={busy}>{labels.lock}</button>
      </div>
      <Err text={error} />
    </form>
  );
}

// ---- Digit Forecast ---------------------------------------------------------------------------------------------------

export type DigitLabels = {
  parity: string; size: string; lead: string; exact: string;
  odd: string; even: string; big: string; small: string; high: string; low: string;
  position: string; digit: string; points: string; use: string; lock: string; none: string; errors: ErrorLabels;
};

/** One kind of call: a switch to include it and a choice. */
type Slot = { on: boolean; pick: string; pos: string; digit: string };
const START: Slot = { on: false, pick: "", pos: "1", digit: "0" };

function Seg({ value, options, onChange, name }: { value: string; options: Choice[]; onChange: (v: string) => void; name: string }) {
  return (
    <span className="seg" role="group" aria-label={name}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.text}</button>
      ))}
    </span>
  );
}

export function DigitForm({ game, drawDate, labels }: { game: string; drawDate: string; labels: DigitLabels }) {
  const [slots, setSlots] = useState<Record<"parity" | "size" | "lead" | "exact", Slot>>({
    parity: { ...START, pick: "odd" }, size: { ...START, pick: "big" }, lead: { ...START, pick: "high" }, exact: { ...START },
  });
  const { busy, error, setError, run } = useAction(labels.errors);
  const patch = (k: keyof typeof slots, p: Partial<Slot>) => setSlots((s) => ({ ...s, [k]: { ...s[k], ...p } }));
  const callOf = (k: keyof typeof slots): DigitCall => {
    const s = slots[k];
    if (k === "parity") return { kind: "parity", pick: s.pick === "even" ? "even" : "odd" };
    if (k === "size") return { kind: "size", pick: s.pick === "small" ? "small" : "big" };
    if (k === "lead") return { kind: "lead", pick: s.pick === "low" ? "low" : "high" };
    return { kind: "exact", pos: Number(s.pos) as 1 | 2 | 3 | 4, digit: Number(s.digit) };
  };
  const kinds = ["parity", "size", "lead", "exact"] as const;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const chosen = kinds.filter((k) => slots[k].on).map((k) => encodeDigitCall(callOf(k)));
    if (chosen.length === 0) {
      setError(labels.none);
      return;
    }
    void run(() => lockDigitCalls(game, drawDate, chosen));
  };
  const opt = (a: string, b: string, ta: string, tb: string): Choice[] => [{ value: a, text: ta }, { value: b, text: tb }];
  const digits: Choice[] = Array.from({ length: 10 }, (_, i) => ({ value: String(i), text: String(i) }));
  const positions: Choice[] = [1, 2, 3, 4].map((n) => ({ value: String(n), text: fill(labels.position, { n: String(n) }) }));
  const row = (k: (typeof kinds)[number], title: string, control: React.ReactNode) => (
    <div className="forecastrow">
      <span className="digittitle">
        <Toggle name={`use-${k}`} label={fill(labels.use, { call: title })} onChange={(on) => patch(k, { on })} />
        <span>{title}</span>
      </span>
      <span className="digitcontrol">{control}</span>
      <span className="muted digitpts">{fill(labels.points, { points: String(callPoints(callOf(k))) })}</span>
    </div>
  );
  return (
    <form className="callform stack" onSubmit={submit} noValidate>
      {row("parity", labels.parity, <Seg name={labels.parity} value={slots.parity.pick} onChange={(v) => patch("parity", { pick: v })} options={opt("odd", "even", labels.odd, labels.even)} />)}
      {row("size", labels.size, <Seg name={labels.size} value={slots.size.pick} onChange={(v) => patch("size", { pick: v })} options={opt("big", "small", labels.big, labels.small)} />)}
      {row("lead", labels.lead, <Seg name={labels.lead} value={slots.lead.pick} onChange={(v) => patch("lead", { pick: v })} options={opt("high", "low", labels.high, labels.low)} />)}
      {row(
        "exact",
        labels.exact,
        <span className="pairbar" role="group" aria-label={labels.exact}>
          <PickCell label={labels.position.replace("{n}", "")} value={slots.exact.pos} options={positions} onChange={(v) => patch("exact", { pos: v })} />
          <PickCell label={labels.digit} value={slots.exact.digit} options={digits} onChange={(v) => patch("exact", { digit: v })} />
        </span>,
      )}
      <div className="gamebar">
        <button type="submit" className="btn primary" aria-busy={busy} disabled={busy}>{labels.lock}</button>
      </div>
      <Err text={error} />
    </form>
  );
}

// ---- Bot Lab ----------------------------------------------------------------------------------------------------------

export type BotFormLabels = {
  name: string; rule: string; create: string; birthday: string; day: string; month: string;
  strategies: Choice[]; months: Choice[]; errors: ErrorLabels;
};

export function BotForm({ game, labels }: { game: string; labels: BotFormLabels }) {
  const [name, setName] = useState("");
  const [strategy, setStrategy] = useState(labels.strategies[0]?.value ?? "");
  const [day, setDay] = useState("1");
  const [month, setMonth] = useState("1");
  const { busy, error, run } = useAction(labels.errors);
  const days: Choice[] = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), text: String(i + 1) }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const param = strategy === "birthday" ? `${day.padStart(2, "0")}${month.padStart(2, "0")}` : "";
    void run(() => createMyBot(game, name, strategy, param), () => setName(""));
  };
  return (
    <form className="callform stack" onSubmit={submit} noValidate>
      <div className="gamebar">
        <input className="input botname" value={name} maxLength={30} placeholder={labels.name} aria-label={labels.name} onChange={(e) => setName(e.target.value)} />
        <span className="pairbar" role="group" aria-label={labels.rule}>
          <PickCell label={labels.rule} value={strategy} options={labels.strategies} onChange={setStrategy} />
        </span>
        {strategy === "birthday" ? (
          <span className="pairbar" role="group" aria-label={labels.birthday}>
            <PickCell label={labels.day} value={day} options={days} onChange={setDay} />
            <PickCell label={labels.month} value={month} options={labels.months} onChange={setMonth} />
          </span>
        ) : null}
        <button type="submit" className="btn primary" aria-busy={busy} disabled={busy}>{labels.create}</button>
      </div>
      <Err text={error} />
    </form>
  );
}

export type BotRowLabels = { active: string; remove: string; confirm: string; errors: ErrorLabels };

/** The switch and delete button of one of the member's bots. Delete asks first and names the bot. */
export function BotControls({ game, botId, name, active, labels }: { game: string; botId: number; name: string; active: boolean; labels: BotRowLabels }) {
  const { busy, error, run } = useAction(labels.errors);
  const [asking, setAsking] = useState(false);
  return (
    <span className="botcontrols">
      <Toggle name={`bot-${botId}`} label={fill(labels.active, { name })} defaultChecked={active} disabled={busy} onChange={(on) => void run(() => toggleMyBot(game, botId, on))} />
      {asking ? (
        <>
          <span className="muted">{fill(labels.confirm, { name })}</span>
          <button type="button" className="btn danger" disabled={busy} onClick={() => void run(() => removeMyBot(game, botId), () => setAsking(false))}>{labels.remove}</button>
          <button type="button" className="btn" onClick={() => setAsking(false)}>×</button>
        </>
      ) : (
        <button type="button" className="btn" onClick={() => setAsking(true)} aria-label={fill(labels.remove, { name })}>{labels.remove}</button>
      )}
      <Err text={error} />
    </span>
  );
}

// ---- League -------------------------------------------------------------------------------------------------------------

export type LeagueFormLabels = { show: string; name: string; save: string; saved: string; errors: ErrorLabels };

export function LeagueForm({ game, name: start, show: showStart, labels }: { game: string; name: string; show: boolean; labels: LeagueFormLabels }) {
  const [name, setName] = useState(start);
  const [show, setShow] = useState(showStart);
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction(labels.errors);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setDone(false);
    void run(() => saveLeagueProfile(game, name, show), () => setDone(true));
  };
  return (
    <form className="callform stack" onSubmit={submit} noValidate>
      <label className="switchrow">
        <Toggle name="show" label={labels.show} defaultChecked={showStart} onChange={setShow} />
        <span>{labels.show}</span>
      </label>
      <div className="gamebar">
        <input className="input botname" value={name} maxLength={30} placeholder={labels.name} aria-label={labels.name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="btn primary" aria-busy={busy} disabled={busy}>{labels.save}</button>
      </div>
      <Err text={error} />
      {done ? <p className="muted" role="status">{labels.saved}</p> : null}
    </form>
  );
}
