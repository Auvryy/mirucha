"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { IconCheck, IconClock, IconQueue } from "./icons";
import { PanelItem, PanelSection, Shell } from "./Shell";
import { addon, cupsIn, isToday, pos, product, queue, usePos, type Order, type Stage } from "./store";

/** Minutes since a time, refreshed every 20 seconds. Rendered only in the browser. */
function useMinutes() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(id);
  }, []);
  return (t: number) => Math.max(0, Math.floor((now - t) / 60_000));
}

const COLUMNS: { stage: Stage; title: string; empty: string; next: Stage; action: string }[] = [
  { stage: "making", title: "Being made", empty: "New paid orders show up here.", next: "ready", action: "Mark ready" },
  { stage: "ready", title: "Ready to pick up", empty: "Nothing waiting.", next: "done", action: "Picked up" },
];

export function Queue() {
  const s = usePos();
  const [focus, setFocus] = useState<Stage | "all">("all");
  const handed = s.orders.filter((o) => o.status === "paid" && o.stage === "done" && isToday(o.at)).length;

  const panel = (
    <PanelSection title="Counter">
      <PanelItem icon={IconQueue} label="Both lists" active={focus === "all"} onClick={() => setFocus("all")} />
      <PanelItem icon={IconClock} label="Being made" count={queue(s, "making").length} active={focus === "making"} onClick={() => setFocus("making")} />
      <PanelItem icon={IconCheck} label="Ready to pick up" count={queue(s, "ready").length} active={focus === "ready"} onClick={() => setFocus("ready")} />
      <p className="num px-2.5 pt-2 text-[13px] text-ink-2">{handed} handed over today</p>
    </PanelSection>
  );

  return (
    <Shell title="Queue" panel={panel}>
      <Board focus={focus} />
    </Shell>
  );
}

function Board({ focus }: { focus: Stage | "all" }) {
  const s = usePos();
  const mins = useMinutes();
  const cols = COLUMNS.filter((c) => focus === "all" || c.stage === focus);
  return (
    <div className={`grid min-h-0 flex-1 gap-3 px-4 pb-4 sm:px-6 sm:pb-6 ${cols.length === 2 ? "md:grid-cols-2" : ""}`}>
      {cols.map((c) => {
        // oldest first: they were waiting longest
        const list = queue(s, c.stage).slice().reverse();
        return (
          <section key={c.stage} className="flex min-h-0 flex-col rounded-2xl bg-white/45 p-2.5">
            <h2 className="flex items-center justify-between px-2 pt-1 pb-2.5 text-[15px]">
              {c.title}
              <span className="num pos-count grid h-6 min-w-6 place-items-center rounded-md px-1.5 text-xs">{list.length}</span>
            </h2>
            <div className="pos-scroll flex-1 overflow-y-auto">
              {list.length === 0 ? (
                <p className="mx-1 rounded-xl border border-dashed border-line px-4 py-10 text-center text-[14px] text-ink-2">{c.empty}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {list.map((o) => (
                    <Ticket key={o.id} o={o} waited={mins(c.stage === "ready" ? (o.readyAt ?? o.at) : o.at)} next={c.next} action={c.action} />
                  ))}
                </ul>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Ticket({ o, waited, next, action }: { o: Order; waited: number; next: Stage; action: string }) {
  const late = o.stage === "making" && waited >= 8;
  return (
    <li className="pos-card rounded-2xl p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-[24px] leading-none font-medium tracking-tight">#{o.no}</p>
          {o.name && <p className="mt-1 text-[15px]">{o.name}</p>}
        </div>
        <span className={`num flex items-center gap-1 rounded-md px-2 py-0.5 text-[13px] ${late ? "bg-pink/10 pos-low" : "bg-frost text-ink-2"}`}>
          <IconClock width={14} height={14} /> {waited < 1 ? "now" : `${waited} min`}
        </span>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {o.lines.map((l) => (
          <li key={l.key} className="flex items-center gap-2.5">
            <span className="grid h-10 w-9 shrink-0 place-items-center rounded-lg bg-frost">
              <Image src={`/products/${l.productId}.png`} alt="" width={72} height={72} className="h-9 w-auto object-contain" />
            </span>
            <span className="min-w-0 text-[14px] leading-snug">
              <span className="block">
                <span className="num">{l.qty} ×</span> {product(l.productId).name}
              </span>
              <span className="block text-[13px] text-ink-2">
                {l.size === "large" ? "Large" : "Regular"}, {l.sugar}% sugar, {l.ice.toLowerCase()} ice
                {l.addons.length > 0 && `, ${l.addons.map((a) => addon(a).name.toLowerCase()).join(", ")}`}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="num text-[13px] text-ink-2">
          {cupsIn(o.lines)} {cupsIn(o.lines) === 1 ? "cup" : "cups"}
        </span>
        <div className="flex gap-1.5">
          {o.stage === "ready" && (
            <button type="button" onClick={() => pos.stage(o.id, "making")} className="h-10 rounded-xl px-3 text-[14px] text-ink-2 hover:bg-frost">
              Back
            </button>
          )}
          <button type="button" onClick={() => pos.stage(o.id, next)} className={`${next === "ready" ? "pos-go" : "pos-key"} h-10 rounded-xl px-4 text-[14px]`}>
            {action}
          </button>
        </div>
      </div>
    </li>
  );
}
