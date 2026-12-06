"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { IconChevron, IconClose } from "./icons";
import { pos, roleName, usePos, type Staff } from "./store";

const SHOW = ["ube-chiffon", "strawberry-cream", "classic-chiffon", "matcha-cream", "red-velvet-chiffon"];
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export function Login() {
  const s = usePos();
  const [who, setWho] = useState<Staff | null>(null);
  const staff = s.boot.staff;

  return (
    <div className="pos grid min-h-dvh place-items-center p-4">
      <div className="pos-panel pos-dialog w-full max-w-[440px] rounded-[28px] p-7 sm:p-9">
        <div className="-mt-2 mb-5 flex h-28 items-end justify-center" aria-hidden>
          {SHOW.map((id, i) => (
            <Image
              key={id}
              src={`/products/${id}.png`}
              alt=""
              width={120}
              height={120}
              priority
              className="-mx-3 h-auto object-contain"
              style={{ width: i === 2 ? 112 : i % 4 === 0 ? 76 : 92, zIndex: i === 2 ? 3 : i % 4 === 0 ? 1 : 2 }}
            />
          ))}
        </div>
        <h1 className="text-center font-display text-[34px] leading-none font-extrabold tracking-tight">{s.boot.shop || "zeezty"}</h1>

        {s.notice && <p className="mt-3 rounded-xl bg-pink/10 px-3 py-2 text-center text-[14px] pos-low">{s.notice}</p>}
        {s.boot.needsSetup ? (
          <Setup />
        ) : who ? (
          <Pin who={who} back={() => setWho(null)} />
        ) : (
          <>
            <p className="mt-2 text-center text-ink-2">Point of sale. Who is signing in?</p>
            <ul className="mt-7 flex flex-col gap-2">
              {staff.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => setWho(x)} className="pos-key flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left">
                    <span aria-hidden className={`grid h-11 w-11 shrink-0 place-items-center rounded-full font-display text-[17px] font-extrabold ${x.role === "owner" ? "pos-rail text-white" : "bg-frost text-deep"}`}>
                      {x.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="flex-1">
                      <span className="flex items-center gap-2 text-[16px]">
                        {x.name}
                        {x.name !== roleName(x.role) && <span className="pos-count rounded-md px-1.5 py-px text-[12px]">{roleName(x.role)}</span>}
                      </span>
                      <span className="block text-[14px] text-ink-2">{x.role === "owner" ? "Sales, menu, stock and staff" : "Orders and payments"}</span>
                    </span>
                    <IconChevron className="text-ink-2" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

function Pin({ who, back }: { who: Staff; back: () => void }) {
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState("");
  const [busy, setBusy] = useState(false);

  const enter = async (next: string) => {
    if (busy) return;
    setWrong("");
    setPin(next);
    if (next.length < 4) return;
    // four digits typed: try them
    setBusy(true);
    const r = await pos.login(who.id, next);
    setBusy(false);
    if (r === "ok") return;
    setPin("");
    setWrong(r === "wrong" ? "Wrong PIN. Try again." : `Too many tries. Wait ${r.locked} seconds.`);
  };
  const press = (k: string) => k && enter(k === "del" ? pin.slice(0, -1) : (pin + k).slice(0, 4));

  // the keyboard works too
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("del");
      else if (e.key === "Escape") back();
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  });

  return (
    <div className="mt-2">
      <div className="flex items-center justify-center gap-2 text-ink-2">
        <button type="button" onClick={back} aria-label="Pick someone else" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/70">
          <IconClose width={16} height={16} />
        </button>
        <span>
          {who.name}, {roleName(who.role).toLowerCase()}. Enter your PIN.
        </span>
      </div>
      <div className="mt-6 flex justify-center gap-3" aria-live="polite" aria-label={`${pin.length} of 4 digits`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-3.5 w-3.5 rounded-full border transition-colors ${i < pin.length ? "border-deep bg-deep" : wrong ? "border-pink" : "border-line bg-white"}`} />
        ))}
      </div>
      <p className={`mt-3 h-5 text-center text-[14px] ${wrong ? "pos-low" : "text-ink-2"}`}>{wrong || (busy ? "Checking…" : "")}</p>
      <div className="mx-auto mt-2 grid max-w-[280px] grid-cols-3 gap-2">
        {KEYS.map((k, i) =>
          k ? (
            <button key={i} type="button" onClick={() => press(k)} aria-label={k === "del" ? "Delete" : k} className="pos-key num h-14 rounded-2xl text-[20px]">
              {k === "del" ? "⌫" : k}
            </button>
          ) : (
            <span key={i} />
          ),
        )}
      </div>
    </div>
  );
}

/** First visit: the owner creates the admin account. */
function Setup() {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const mismatch = again.length === 4 && pin !== again;
  const ok = name.trim().length > 0 && pin.length === 4 && pin === again;
  const [busy, setBusy] = useState(false);
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 4);
  return (
    <form
      className="mt-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok && !busy) {
          setBusy(true);
          pos.setup(name, pin).finally(() => setBusy(false));
        }
      }}
    >
      <p className="text-center text-ink-2">First time here. Create the admin account.</p>
      <div className="mt-6 grid gap-3">
        <label className="block">
          <span className="mb-1.5 block text-[13px] text-ink-2">Your name</span>
          <span className="pos-slot flex h-12 items-center rounded-xl px-4">
            <input value={name} onChange={(e) => setName(e.target.value.slice(0, 24))} autoComplete="name" className="h-full w-full bg-transparent text-[16px] outline-none" />
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-[13px] text-ink-2">PIN, 4 digits</span>
            <span className="pos-slot flex h-12 items-center rounded-xl px-4">
              <input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(e) => setPin(digits(e.target.value))} className="num h-full w-full bg-transparent text-[16px] tracking-widest outline-none" />
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] text-ink-2">PIN again</span>
            <span className="pos-slot flex h-12 items-center rounded-xl px-4">
              <input type="password" inputMode="numeric" autoComplete="new-password" value={again} onChange={(e) => setAgain(digits(e.target.value))} className="num h-full w-full bg-transparent text-[16px] tracking-widest outline-none" />
            </span>
          </label>
        </div>
      </div>
      <p className={`mt-2 h-5 text-[14px] ${mismatch ? "pos-low" : "text-ink-2"}`} aria-live="polite">
        {mismatch ? "The PINs don't match." : ""}
      </p>
      <button type="submit" disabled={!ok || busy} className="pos-go mt-2 h-12 w-full rounded-2xl text-[15px]">
        {busy ? "Creating…" : "Create admin and sign in"}
      </button>
      <p className="mt-4 text-center text-[13px] text-ink-2">Add cashiers later on the Staff page.</p>
    </form>
  );
}
