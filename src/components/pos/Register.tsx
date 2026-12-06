"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { ADDONS, CATEGORIES, ICE, PRODUCTS, SIZES, SUGAR, peso, type Category, type Ice, type Product, type Size, type Sugar } from "./data";
import { IconBag, IconCheck, IconClock, IconClose, IconCup, IconLayers, IconMinus, IconPlus, IconPrint, IconQueue, IconSearch } from "./icons";
import { PanelItem, PanelSection, Shell } from "./Shell";
import { Stickers } from "./Sticker";
import { addon, canMake, pos, product, queue, ticketTotal, unitPrice, usePos, type Order } from "./store";

type Filter = "all" | Category;

/** close on Escape */
function useEscape(on: boolean, close: () => void) {
  useEffect(() => {
    if (!on) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [on, close]);
}

export function Register() {
  const s = usePos();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Product | null>(null);
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState<Order | null>(null);
  const [sheet, setSheet] = useState(false); // ticket on small screens

  const list = PRODUCTS.filter((p) => (filter === "all" || p.category === filter) && p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const count = (c: Filter) => (c === "all" ? PRODUCTS.length : PRODUCTS.filter((p) => p.category === c).length);
  const cups = s.ticket.reduce((t, l) => t + l.qty, 0);
  const total = ticketTotal(s.ticket);

  const panel = (
    <>
      <PanelSection title="Menu">
        <PanelItem icon={IconLayers} label="All drinks" count={count("all")} active={filter === "all"} onClick={() => setFilter("all")} />
        {CATEGORIES.map((c) => (
          <PanelItem key={c.id} icon={IconCup} label={c.name} count={count(c.id)} active={filter === c.id} onClick={() => setFilter(c.id)} />
        ))}
      </PanelSection>
      <PanelSection title="Counter">
        <PanelItem icon={IconClock} label="Being made" count={queue(s, "making").length} href="/pos/queue" />
        <PanelItem icon={IconQueue} label="Ready to pick up" count={queue(s, "ready").length} href="/pos/queue" />
      </PanelSection>
      <PanelSection title="Sizes">
        {SIZES.map((z) => (
          <div key={z.id} className="flex h-9 items-center justify-between px-2.5 text-[15px] text-ink/80">
            <span>{z.name}</span>
            <span className="num text-ink-2">{z.oz} oz</span>
          </div>
        ))}
      </PanelSection>
    </>
  );

  const ticket = (
    <Ticket
      onPay={() => {
        setSheet(false);
        setPaying(true);
      }}
      onClose={sheet ? () => setSheet(false) : undefined}
    />
  );

  return (
    <Shell
      title="Register"
      panel={panel}
      aside={<aside className="pos-panel hidden w-[340px] shrink-0 flex-col overflow-hidden rounded-[20px] xl:flex">{ticket}</aside>}
    >
      <div className="flex flex-wrap items-center gap-2 px-4 pb-4 sm:gap-3 sm:px-6">
        <label className="pos-slot flex h-11 min-w-[200px] flex-1 items-center gap-2.5 rounded-xl px-3.5">
          <IconSearch className="text-ink-2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search drinks"
            className="h-full flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-2/70"
          />
        </label>
        {/* categories, when the side panel is hidden */}
        <div className="flex gap-1.5 lg:hidden" role="group" aria-label="Category">
          {(["all", ...CATEGORIES.map((c) => c.id)] as Filter[]).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className="pos-key h-11 rounded-xl px-3.5 text-[14px]">
              {f === "all" ? "All" : f === "chiffon" ? "Chiffon" : "Cream"}
            </button>
          ))}
        </div>
      </div>

      <div className="pos-scroll flex-1 overflow-y-auto px-4 pb-28 sm:px-6 xl:pb-6">
        {list.length === 0 ? (
          <p className="py-16 text-center text-ink-2">No drinks match “{q}”.</p>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(146px,1fr))] gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(168px,1fr))] sm:gap-3">
            {list.map((p) => {
              const left = canMake(s, p.id);
              const out = s.off.includes(p.id) || left === 0;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={out}
                    onClick={() => setPicked(p)}
                    className="pos-card group relative flex w-full flex-col rounded-2xl p-2.5 text-left transition-transform active:scale-[0.985] disabled:cursor-not-allowed"
                  >
                    <span className="relative grid aspect-square place-items-center overflow-hidden rounded-xl bg-[radial-gradient(circle_at_50%_60%,var(--white),var(--frost)_70%)]">
                      <Image
                        src={`/products/${p.id}.png`}
                        alt=""
                        width={300}
                        height={300}
                        sizes="200px"
                        className={`h-[92%] w-auto object-contain transition-transform duration-300 group-hover:-translate-y-1 ${out ? "opacity-40 grayscale" : ""}`}
                      />
                      {out ? (
                        <span className="absolute top-2 left-2 rounded-md bg-white/90 px-2 py-0.5 text-xs text-ink-2">Sold out</span>
                      ) : (
                        left <= 10 && <span className="pos-low absolute top-2 left-2 rounded-md bg-white/90 px-2 py-0.5 text-xs">{left} left</span>
                      )}
                    </span>
                    <span className="mt-2.5 block truncate px-1 text-[15px] leading-tight">{p.name}</span>
                    <span className="flex items-baseline justify-between px-1 pt-1 pb-0.5">
                      <span className="num text-[15px] text-ink">{peso(s.prices[p.id].regular)}</span>
                      <span className="text-xs text-ink-2">{p.category === "chiffon" ? "Chiffon" : "Cream"}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* small screens: the ticket opens as a sheet */}
      {cups > 0 && (
        <button
          type="button"
          onClick={() => setSheet(true)}
          className="pos-go fixed right-4 bottom-4 left-4 z-30 flex h-14 items-center justify-between rounded-2xl px-5 xl:hidden md:left-[88px]"
        >
          <span className="flex items-center gap-2">
            <IconBag /> {cups} {cups === 1 ? "cup" : "cups"}
          </span>
          <span className="num text-lg">{peso(total)}</span>
        </button>
      )}
      {sheet && (
        <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
          <button type="button" aria-label="Close ticket" className="pos-scrim absolute inset-0" onClick={() => setSheet(false)} />
          <div className="pos-panel pos-drawer relative m-3 flex w-full max-w-[380px] flex-col overflow-hidden rounded-[20px]">{ticket}</div>
        </div>
      )}

      {picked && <Customize key={picked.id} p={picked} onClose={() => setPicked(null)} />}
      {paying && (
        <Pay
          total={total}
          onClose={() => setPaying(false)}
          onPaid={(o) => {
            setPaying(false);
            setDone(o);
          }}
        />
      )}
      {done && <Done order={done} onClose={() => setDone(null)} />}
    </Shell>
  );
}

// ---------------------------------------------------------------- ticket

function Ticket({ onPay, onClose }: { onPay: () => void; onClose?: () => void }) {
  const s = usePos();
  const total = ticketTotal(s.ticket);
  const cups = s.ticket.reduce((t, l) => t + l.qty, 0);
  return (
    <>
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <div>
          <h2 className="text-[17px]">Order #{s.nextNo}</h2>
          <p className="text-[13px] text-ink-2">
            {cups} {cups === 1 ? "cup" : "cups"}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {s.ticket.length > 0 && (
            <button type="button" onClick={pos.clear} className="h-9 rounded-lg px-3 text-[14px] text-ink-2 hover:bg-white/70">
              Clear
            </button>
          )}
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-lg text-ink-2 hover:bg-white/70">
              <IconClose />
            </button>
          )}
        </div>
      </div>

      <div className="pos-scroll flex-1 overflow-y-auto px-3">
        {s.ticket.length === 0 ? (
          <div className="mx-2 mt-2 grid place-items-center rounded-2xl border border-dashed border-line px-6 py-12 text-center">
            <IconCup className="text-ink-2" width={28} height={28} />
            <p className="mt-3 text-[15px]">No drinks yet</p>
            <p className="mt-1 text-[13px] text-ink-2">Tap a drink to add it.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2 pb-3">
            {s.ticket.map((l) => {
              const p = product(l.productId);
              return (
                <li key={l.key} className="pos-card flex gap-3 rounded-2xl p-2.5">
                  <span className="grid h-16 w-14 shrink-0 place-items-center rounded-xl bg-frost">
                    <Image src={`/products/${p.id}.png`} alt="" width={120} height={120} className="h-14 w-auto object-contain" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[15px]">{p.name}</p>
                      <p className="num shrink-0 text-[15px]">{peso(l.unit * l.qty)}</p>
                    </div>
                    <p className="mt-0.5 text-[13px] leading-snug text-ink-2">
                      {l.size === "large" ? "Large" : "Regular"}, {l.sugar}% sugar, {l.ice.toLowerCase()} ice
                      {l.addons.length > 0 && <>, {l.addons.map((a) => addon(a).name.toLowerCase()).join(", ")}</>}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5">
                      <button type="button" aria-label="One less" onClick={() => pos.qty(l.key, l.qty - 1)} className="pos-key grid h-8 w-8 place-items-center rounded-lg">
                        <IconMinus width={16} height={16} />
                      </button>
                      <span className="num w-7 text-center text-[15px]">{l.qty}</span>
                      <button type="button" aria-label="One more" onClick={() => pos.qty(l.key, l.qty + 1)} className="pos-key grid h-8 w-8 place-items-center rounded-lg">
                        <IconPlus width={16} height={16} />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-line/80 px-5 pt-4 pb-5">
        <div className="flex items-baseline justify-between">
          <span className="text-ink-2">Total</span>
          <span className="num font-display text-[30px] leading-none font-medium tracking-tight">{peso(total)}</span>
        </div>
        <button type="button" disabled={s.ticket.length === 0} onClick={onPay} className="pos-go mt-4 h-13 w-full rounded-2xl text-[16px]">
          Charge {peso(total)}
        </button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- customize

function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
  show = (v) => String(v),
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  show?: (v: T) => string;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] text-ink-2">{label}</legend>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="radiogroup">
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(o)} className="pos-key h-11 rounded-xl text-[14px]">
            {show(o)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Customize({ p, onClose }: { p: Product; onClose: () => void }) {
  const s = usePos();
  const [size, setSize] = useState<Size>("regular");
  const [sugar, setSugar] = useState<Sugar>(50);
  const [ice, setIce] = useState<Ice>("Normal");
  const [addons, setAddons] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  useEscape(true, onClose);
  const unit = unitPrice(s, p.id, size, addons);
  const toggle = (id: string) => setAddons((a) => (a.includes(id) ? a.filter((x) => x !== id) : ADDONS.map((x) => x.id).filter((x) => x === id || a.includes(x))));
  const add = () => {
    pos.add({ productId: p.id, size, sugar, ice, addons, qty, unit });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Close" className="pos-scrim absolute inset-0" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={p.name} className="pos-panel pos-drawer relative m-3 flex w-full max-w-[420px] flex-col overflow-hidden rounded-[24px]">
        <div className="relative h-52 shrink-0 bg-[radial-gradient(circle_at_50%_65%,var(--white),var(--frost)_72%)]">
          <Image src={`/products/${p.id}.png`} alt="" width={600} height={600} priority className="absolute inset-x-0 bottom-0 mx-auto h-[96%] w-auto object-contain" />
          <button type="button" onClick={onClose} aria-label="Close" className="pos-key absolute top-4 right-4 grid h-10 w-10 place-items-center rounded-xl">
            <IconClose />
          </button>
        </div>
        <div className="pos-scroll flex-1 overflow-y-auto px-6 pt-5 pb-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-[26px] leading-tight font-medium tracking-tight">{p.name}</h2>
            <span className="num shrink-0 text-ink-2">{peso(s.prices[p.id][size])}</span>
          </div>
          <p className="text-[14px] text-ink-2">{p.category === "chiffon" ? "Chiffon Cake Frost" : "Cream Frost"}</p>

          <div className="mt-5 flex flex-col gap-5">
            <Choice
              label="Size"
              options={SIZES.map((z) => z.id)}
              value={size}
              onChange={setSize}
              show={(v) => {
                const z = SIZES.find((x) => x.id === v)!;
                return `${z.name} ${z.oz} oz`;
              }}
            />
            <Choice label="Sugar" options={SUGAR} value={sugar} onChange={setSugar} show={(v) => `${v}%`} />
            <Choice label="Ice" options={ICE} value={ice} onChange={setIce} />
            <fieldset>
              <legend className="mb-2 text-[13px] text-ink-2">Add-ons</legend>
              <div className="grid grid-cols-2 gap-1.5">
                {ADDONS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={addons.includes(a.id)}
                    onClick={() => toggle(a.id)}
                    className="pos-key flex h-11 items-center justify-between gap-2 rounded-xl px-3 text-left text-[14px]"
                  >
                    <span className="truncate">{a.name}</span>
                    <span className="num shrink-0 text-ink-2">+{s.addonPrices[a.id]}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        </div>
        <div className="flex items-center gap-3 border-t border-line/80 px-6 py-4">
          <div className="pos-slot flex h-13 items-center rounded-2xl p-1">
            <button type="button" aria-label="One less" disabled={qty <= 1} onClick={() => setQty(qty - 1)} className="grid h-11 w-10 place-items-center rounded-xl text-ink-2 disabled:opacity-40">
              <IconMinus />
            </button>
            <span className="num w-7 text-center text-[16px]">{qty}</span>
            <button type="button" aria-label="One more" onClick={() => setQty(qty + 1)} className="grid h-11 w-10 place-items-center rounded-xl text-ink-2">
              <IconPlus />
            </button>
          </div>
          <button type="button" onClick={add} className="pos-go flex h-13 flex-1 items-center justify-between rounded-2xl px-5 text-[16px]">
            <span>Add</span>
            <span className="num">{peso(unit * qty)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- pay

function Money({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] text-ink-2">{label}</span>
      <span className="pos-slot flex h-13 items-center gap-1 rounded-xl px-4">
        <span aria-hidden className="text-ink-2">₱</span>
        <input
          inputMode="decimal"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1"))}
          placeholder="0"
          className="num h-full w-full bg-transparent text-[20px] outline-none placeholder:text-ink-2/50"
        />
      </span>
    </label>
  );
}

function Pay({ total, onClose, onPaid }: { total: number; onClose: () => void; onPaid: (o: Order) => void }) {
  const [cash, setCash] = useState("");
  const [gcash, setGcash] = useState("");
  const [ref, setRef] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEscape(true, onClose);
  const c = parseFloat(cash) || 0;
  const g = parseFloat(gcash) || 0;
  const paid = c + g;
  const due = Math.max(0, total - paid);
  const change = Math.max(0, paid - total);
  const problem =
    g > total ? "GCash is more than the total." : g > 0 && ref.trim().length < 4 ? "Enter the GCash reference number." : due > 0 ? `${peso(due)} still due.` : change > c ? "Change can only come from cash." : "";
  const quick = useMemo(() => {
    const rest = Math.max(0, total - g);
    return [...new Set([rest, ...[100, 200, 500, 1000].filter((n) => n > rest)].slice(0, 4))];
  }, [total, g]);
  const confirm = async () => {
    if (problem || busy) return;
    setBusy(true);
    const order = await pos.checkout({ cash: c, gcash: g, gcashRef: g > 0 ? ref.trim() : "", name });
    setBusy(false);
    if (order) onPaid(order);
  };
  const form = useRef<HTMLFormElement>(null);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <button type="button" aria-label="Close" className="pos-scrim absolute inset-0" onClick={onClose} />
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          confirm();
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Payment"
        className="pos-panel pos-dialog relative w-full max-w-[460px] rounded-[24px] p-6"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-[17px]">Payment</h2>
            <p className="num mt-1 font-display text-[40px] leading-none font-medium tracking-tight">{peso(total)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="pos-key grid h-10 w-10 place-items-center rounded-xl">
            <IconClose />
          </button>
        </div>

        <div className="mt-6 grid gap-4">
          <label className="block">
            <span className="mb-1.5 block text-[13px] text-ink-2">Name to call out (optional)</span>
            <span className="pos-slot flex h-11 items-center rounded-xl px-4">
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 20))}
                placeholder="Customer name"
                className="h-full w-full bg-transparent text-[15px] outline-none placeholder:text-ink-2/50"
              />
            </span>
          </label>
          <div>
            <Money label="Cash" value={cash} onChange={setCash} />
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {quick.map((n, i) => (
                <button key={n} type="button" onClick={() => setCash(String(n))} className="pos-key num h-10 rounded-xl text-[14px]">
                  {i === 0 && n === Math.max(0, total - g) ? "Exact" : peso(n)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-[1fr_1fr] gap-3">
            <Money label="GCash" value={gcash} onChange={setGcash} />
            <label className="block">
              <span className="mb-1.5 block text-[13px] text-ink-2">GCash ref no.</span>
              <span className="pos-slot flex h-13 items-center rounded-xl px-4">
                <input
                  value={ref}
                  onChange={(e) => setRef(e.target.value.replace(/\D/g, "").slice(0, 13))}
                  inputMode="numeric"
                  disabled={g <= 0}
                  placeholder={g > 0 ? "0000" : "Not needed"}
                  className="num h-full w-full bg-transparent text-[16px] outline-none placeholder:text-ink-2/50 disabled:cursor-not-allowed"
                />
              </span>
            </label>
          </div>
          <button type="button" onClick={() => { setGcash(String(total)); setCash(""); }} className="-mt-1 justify-self-start text-[14px] text-deep underline-offset-4 hover:underline">
            All by GCash
          </button>
        </div>

        <dl className="mt-5 grid gap-1.5 rounded-2xl bg-white/70 px-4 py-3 text-[15px]">
          <div className="flex justify-between">
            <dt className="text-ink-2">Paid</dt>
            <dd className="num">{peso(paid)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-2">Change</dt>
            <dd className="num font-medium">{peso(change)}</dd>
          </div>
        </dl>

        <p className={`mt-3 h-5 text-[14px] ${problem && paid > 0 ? "pos-low" : "text-ink-2"}`} aria-live="polite">
          {paid > 0 ? problem : ""}
        </p>
        <button type="submit" disabled={!!problem || busy} className="pos-go mt-2 h-13 w-full rounded-2xl text-[16px]">
          {busy ? "Saving…" : "Confirm payment"}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------- done

function Done({ order, onClose }: { order: Order; onClose: () => void }) {
  useEscape(true, onClose);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <button type="button" aria-label="Close" className="pos-scrim absolute inset-0" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Order paid" className="pos-panel pos-dialog relative flex max-h-[92dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-[24px]">
        <div className="flex items-center gap-3 px-6 pt-6">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-deep text-white">
            <IconCheck />
          </span>
          <div className="flex-1">
            <h2 className="text-[17px]">
              Order #{order.no} paid{order.name && ` for ${order.name}`}
            </h2>
            <p className="num text-[14px] text-ink-2">
              {peso(order.total)}
              {order.cash > 0 && `, cash ${peso(order.cash)}`}
              {order.gcash > 0 && `, GCash ${peso(order.gcash)}`}
              {order.change > 0 && `, change ${peso(order.change)}`}
            </p>
          </div>
        </div>
        <p className="mt-5 px-6 text-[13px] text-ink-2">Cup stickers</p>
        <div className="pos-scroll mt-2 overflow-y-auto px-6 pb-2">
          <Stickers order={order} />
        </div>
        <div className="flex gap-2 border-t border-line/80 px-6 py-4">
          <button type="button" onClick={() => window.print()} className="pos-key flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-[15px]">
            <IconPrint /> Print stickers
          </button>
          <button type="button" onClick={onClose} autoFocus className="pos-go h-12 flex-1 rounded-2xl text-[15px]">
            New order
          </button>
        </div>
      </div>
    </div>
  );
}
