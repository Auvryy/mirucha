"use client";

import { useState, type ReactNode } from "react";
import { ADDONS, type Settings } from "./data";
import { IconLayers, IconPrint, IconSettings } from "./icons";
import { PanelItem, PanelSection, Shell } from "./Shell";
import { pos, usePos } from "./store";

type Tab = "shop" | "addons" | "data";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 sm:grid-cols-[200px_1fr] sm:items-center sm:gap-6">
      <span>
        <span className="block text-[15px]">{label}</span>
        {hint && <span className="block text-[13px] text-ink-2">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

/** A text slot that saves when it loses focus. */
function Text({ k, placeholder, max = 60 }: { k: keyof Settings; placeholder?: string; max?: number }) {
  const s = usePos();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span className="pos-slot flex h-11 items-center rounded-xl px-3.5">
      <input
        value={draft ?? s.settings[k]}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value.slice(0, max))}
        onBlur={() => {
          if (draft !== null) pos.setSettings({ [k]: draft.trim() });
          setDraft(null);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="h-full w-full bg-transparent text-[15px] outline-none placeholder:text-ink-2/60"
      />
    </span>
  );
}

function AddonPrice({ id, name }: { id: string; name: string }) {
  const s = usePos();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <li className="flex items-center justify-between gap-4 border-b border-line/50 py-2.5 last:border-0">
      <span className="text-[15px]">{name}</span>
      <label className="pos-slot flex h-10 w-[100px] items-center gap-1 rounded-lg px-2.5">
        <span className="sr-only">{name} price</span>
        <span aria-hidden className="text-[14px] text-ink-2">
          ₱
        </span>
        <input
          inputMode="numeric"
          value={draft ?? String(s.addonPrices[id])}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 4))}
          onBlur={() => {
            if (draft !== null && draft !== "") pos.setAddonPrice(id, parseInt(draft, 10));
            setDraft(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="num h-full w-full bg-transparent text-[15px] outline-none"
        />
      </label>
    </li>
  );
}

export function SettingsAdmin() {
  const [tab, setTab] = useState<Tab>("shop");
  const [sure, setSure] = useState(false);
  const s = usePos();

  const panel = (
    <PanelSection title="Settings">
      <PanelItem icon={IconPrint} label="Shop and stickers" active={tab === "shop"} onClick={() => setTab("shop")} />
      <PanelItem icon={IconLayers} label="Add-on prices" count={ADDONS.length} active={tab === "addons"} onClick={() => setTab("addons")} />
      <PanelItem icon={IconSettings} label="Data" active={tab === "data"} onClick={() => setTab("data")} />
    </PanelSection>
  );

  return (
    <Shell title="Settings" panel={panel} ownerOnly>
      <div className="pos-scroll flex-1 overflow-auto px-4 pb-6 sm:px-6">
        {/* tabs, when the side panel is hidden */}
        <div className="mb-3 flex gap-1.5 lg:hidden" role="group" aria-label="Section">
          {(["shop", "addons", "data"] as Tab[]).map((t) => (
            <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)} className="pos-key h-10 rounded-xl px-3.5 text-[14px]">
              {t === "shop" ? "Shop" : t === "addons" ? "Add-ons" : "Data"}
            </button>
          ))}
        </div>

        {tab === "shop" && (
          <section className="pos-card max-w-[760px] rounded-2xl p-5 sm:p-6">
            <h2 className="text-[16px]">Shop and stickers</h2>
            <p className="mt-1 text-[14px] text-ink-2">Shown on the cup stickers and the sign-in screen. Saves when you leave a box.</p>
            <div className="mt-6 grid gap-5">
              <Field label="Shop name" hint="Top of every sticker">
                <Text k="shop" placeholder="zeezty" max={24} />
              </Field>
              <Field label="Address">
                <Text k="address" placeholder="Street, city" />
              </Field>
              <Field label="GCash number" hint="For customers paying by GCash">
                <Text k="gcash" placeholder="09XX XXX XXXX" max={16} />
              </Field>
              <Field label="Sticker note" hint="Last line of every sticker">
                <Text k="footer" placeholder="Thank you!" max={40} />
              </Field>
            </div>
            {(s.settings.address || s.settings.gcash) && (
              <p className="mt-6 rounded-xl bg-frost/60 px-4 py-3 text-[14px] text-ink-2">
                {s.settings.address}
                {s.settings.address && s.settings.gcash && <br />}
                {s.settings.gcash && `GCash ${s.settings.gcash}`}
              </p>
            )}
          </section>
        )}

        {tab === "addons" && (
          <section className="pos-card max-w-[560px] rounded-2xl p-5 sm:p-6">
            <h2 className="text-[16px]">Add-on prices</h2>
            <p className="mt-1 text-[14px] text-ink-2">Added to the cup price at the register. Orders already paid keep their price.</p>
            <ul className="mt-4">
              {ADDONS.map((a) => (
                <AddonPrice key={a.id} id={a.id} name={a.name} />
              ))}
            </ul>
          </section>
        )}

        {tab === "data" && (
          <section className="pos-card max-w-[560px] rounded-2xl p-5 sm:p-6">
            <h2 className="text-[16px]">Data</h2>
            <p className="mt-1 text-[14px] text-ink-2">
              Saved in the database: {s.orders.length} {s.orders.length === 1 ? "order" : "orders"} in the last 15 days, {s.staff.length} staff, prices and stock.
            </p>
            {sure ? (
              <div className="mt-5 flex flex-wrap items-center gap-2 text-[14px]">
                <span>Delete all orders and go back to the starting menu and stock? Staff and shop details stay.</span>
                <button
                  type="button"
                  onClick={() => {
                    pos.reset();
                    setSure(false);
                  }}
                  className="h-10 rounded-xl bg-pink px-4 text-white"
                >
                  Reset
                </button>
                <button type="button" onClick={() => setSure(false)} className="pos-key h-10 rounded-xl px-4">
                  Keep
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setSure(true)} className="pos-key mt-5 h-11 rounded-xl px-4 text-[14px]">
                Reset orders and stock
              </button>
            )}
          </section>
        )}
      </div>
    </Shell>
  );
}
