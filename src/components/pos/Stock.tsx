"use client";

import { useState } from "react";
import { INGREDIENTS, type Ingredient } from "./data";
import { IconAlert, IconBox, IconPlus } from "./icons";
import { PanelItem, PanelSection, Shell } from "./Shell";
import { pos, usePos } from "./store";

/** 3200 g -> 3.2 kg, 18000 ml -> 18 L */
function amount(n: number, unit: string) {
  if (unit === "g" && n >= 1000) return `${+(n / 1000).toFixed(2)} kg`;
  if (unit === "ml" && n >= 1000) return `${+(n / 1000).toFixed(2)} L`;
  return `${n} ${unit}`;
}

/** what one restock tap adds */
const STEP: Record<string, number> = { pcs: 50, g: 1000, ml: 5000 };

function Restock({ i }: { i: Ingredient }) {
  const [v, setV] = useState("");
  const add = (n: number) => {
    pos.restock(i.id, n);
    setV("");
  };
  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Math.round(parseFloat(v));
        if (n > 0) add(n);
      }}
    >
      <label className="pos-slot flex h-10 w-[86px] items-center rounded-lg px-2.5">
        <span className="sr-only">Amount to add to {i.name}</span>
        <input
          inputMode="numeric"
          value={v}
          onChange={(e) => setV(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder={String(STEP[i.unit])}
          className="num h-full w-full bg-transparent text-[14px] outline-none placeholder:text-ink-2/60"
        />
        <span className="text-[13px] text-ink-2">{i.unit}</span>
      </label>
      <button
        type={v ? "submit" : "button"}
        onClick={v ? undefined : () => add(STEP[i.unit])}
        aria-label={`Add to ${i.name}`}
        className="pos-key flex h-10 items-center gap-1 rounded-lg px-3 text-[14px]"
      >
        <IconPlus width={16} height={16} /> Add
      </button>
    </form>
  );
}

function LowInput({ i, value }: { i: Ingredient; value: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="pos-slot flex h-10 w-[96px] items-center rounded-lg px-2.5">
      <span className="sr-only">Warn when {i.name} is at or below</span>
      <input
        inputMode="numeric"
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 6))}
        onBlur={() => {
          if (draft !== null && draft !== "") pos.setLow(i.id, parseInt(draft, 10));
          setDraft(null);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="num h-full w-full bg-transparent text-[14px] outline-none"
      />
      <span className="text-[13px] text-ink-2">{i.unit}</span>
    </label>
  );
}

export function Stock() {
  const s = usePos();
  const [view, setView] = useState<"all" | "low">("all");
  const isLow = (i: Ingredient) => s.stock[i.id] <= s.low[i.id];
  const low = INGREDIENTS.filter(isLow);
  const list = (view === "low" ? low : INGREDIENTS).slice().sort((a, b) => Number(isLow(b)) - Number(isLow(a)));

  const panel = (
    <>
      <PanelSection title="Stock">
        <PanelItem icon={IconBox} label="All items" count={INGREDIENTS.length} active={view === "all"} onClick={() => setView("all")} />
        <PanelItem icon={IconAlert} label="Low stock" count={low.length} warn active={view === "low"} onClick={() => setView("low")} />
      </PanelSection>
    </>
  );

  return (
    <Shell title="Stock" panel={panel} ownerOnly>
      <div className="pos-scroll flex-1 overflow-auto px-6 pb-6">
        <p className="mb-3 text-[14px] text-ink-2">Each sale takes its cup, lid, straw and ingredients off the stock. Voids put them back.</p>
        <div className="pos-card min-w-[600px] overflow-hidden rounded-2xl">
          <div className="grid grid-cols-[1fr_150px_100px_174px] items-center gap-4 border-b border-line/70 px-4 py-2.5 text-[13px] text-ink-2">
            <span>Item</span>
            <span>In stock</span>
            <span>Warn at</span>
            <span>Restock</span>
          </div>
          {list.length === 0 && <p className="px-4 py-10 text-center text-ink-2">Nothing is low.</p>}
          <ul>
            {list.map((i) => {
              const q = s.stock[i.id];
              const lo = isLow(i);
              const full = Math.max(i.qty, s.low[i.id] * 3, q);
              return (
                <li key={i.id} className="grid grid-cols-[1fr_150px_100px_174px] items-center gap-4 border-b border-line/50 px-4 py-2.5 last:border-0">
                  <span className="flex items-center gap-2 text-[15px]">
                    {lo && <IconAlert width={16} height={16} className="pos-low" aria-label="Low" />}
                    {i.name}
                  </span>
                  <span>
                    <span className={`num block text-[15px] ${lo ? "pos-low" : ""}`}>{amount(q, i.unit)}</span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-frost">
                      <span className={`block h-full rounded-full ${lo ? "bg-pink" : "bg-cyan"}`} style={{ width: `${Math.min(100, (q / full) * 100)}%` }} />
                    </span>
                  </span>
                  <LowInput i={i} value={s.low[i.id]} />
                  <Restock i={i} />
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Shell>
  );
}
