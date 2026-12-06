"use client";

import Image from "next/image";
import { useState } from "react";
import { CATEGORIES, PRODUCTS, type Category, type Size } from "./data";
import { IconCup, IconLayers } from "./icons";
import { PanelItem, PanelSection, Shell } from "./Shell";
import { canMake, pos, usePos } from "./store";

/** A price slot that saves on Enter or when it loses focus. */
function PriceInput({ value, onSave, label }: { value: number; onSave: (n: number) => void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    if (draft === null) return;
    const n = Math.round(parseFloat(draft));
    if (n >= 0) onSave(n);
    setDraft(null);
  };
  return (
    <label className="pos-slot flex h-10 w-[96px] items-center gap-1 rounded-lg px-2.5">
      <span className="sr-only">{label}</span>
      <span aria-hidden className="text-[14px] text-ink-2">₱</span>
      <input
        inputMode="numeric"
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 5))}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="num h-full w-full bg-transparent text-[15px] outline-none"
      />
    </label>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 rounded-full border transition-colors ${on ? "border-deep bg-deep" : "border-line bg-line/60"}`}
    >
      <span className={`absolute top-0.5 left-0.5 h-5.5 w-5.5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

export function MenuAdmin() {
  const s = usePos();
  const [filter, setFilter] = useState<"all" | Category>("all");
  const list = PRODUCTS.filter((p) => filter === "all" || p.category === filter);

  const panel = (
    <PanelSection title="Menu">
      <PanelItem icon={IconLayers} label="All drinks" count={PRODUCTS.length} active={filter === "all"} onClick={() => setFilter("all")} />
      {CATEGORIES.map((c) => (
        <PanelItem key={c.id} icon={IconCup} label={c.name} count={PRODUCTS.filter((p) => p.category === c.id).length} active={filter === c.id} onClick={() => setFilter(c.id)} />
      ))}
    </PanelSection>
  );

  return (
    <Shell title="Menu" panel={panel} ownerOnly>
      <div className="pos-scroll flex-1 overflow-auto px-6 pb-6">
        <div className="pos-card min-w-[640px] overflow-hidden rounded-2xl">
          <div className="grid grid-cols-[1fr_110px_110px_110px_70px] items-center gap-3 border-b border-line/70 px-4 py-2.5 text-[13px] text-ink-2">
            <span>Drink</span>
            <span>Regular</span>
            <span>Large</span>
            <span>Can make</span>
            <span>On menu</span>
          </div>
          <ul>
            {list.map((p) => {
              const on = !s.off.includes(p.id);
              const n = canMake(s, p.id);
              return (
                <li key={p.id} className="grid grid-cols-[1fr_110px_110px_110px_70px] items-center gap-3 border-b border-line/50 px-4 py-2 last:border-0">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-frost">
                      <Image src={`/products/${p.id}.png`} alt="" width={96} height={96} className={`h-11 w-auto object-contain ${on ? "" : "opacity-40 grayscale"}`} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px]">{p.name}</span>
                      <span className="block text-[13px] text-ink-2">{p.category === "chiffon" ? "Chiffon Cake Frost" : "Cream Frost"}</span>
                    </span>
                  </span>
                  {(["regular", "large"] as Size[]).map((z) => (
                    <PriceInput key={z} label={`${p.name} ${z} price`} value={s.prices[p.id][z]} onSave={(v) => pos.setPrice(p.id, z, v)} />
                  ))}
                  <span className={`num text-[15px] ${n <= 10 ? "pos-low" : "text-ink-2"}`}>{n} cups</span>
                  <Switch on={on} label={`${p.name} on menu`} onChange={(v) => pos.setAvailable(p.id, v)} />
                </li>
              );
            })}
          </ul>
        </div>
        <p className="mt-3 text-[13px] text-ink-2">Prices save when you press Enter or leave the box. “Can make” counts regular cups from current stock.</p>
      </div>
    </Shell>
  );
}
