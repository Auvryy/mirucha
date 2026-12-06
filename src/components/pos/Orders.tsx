"use client";

import Image from "next/image";
import { useState } from "react";
import { peso } from "./data";
import { IconCheck, IconLayers, IconPrint, IconReceipt, IconUndo } from "./icons";
import { PanelItem, PanelSection, Shell } from "./Shell";
import { Stickers } from "./Sticker";
import { addon, isToday, pos, product, role, staffName, usePos, type Order } from "./store";

type View = "today" | "all" | "void";

export function Orders() {
  const s = usePos();
  const [view, setView] = useState<View>("today");
  const [open, setOpen] = useState<string | null>(null);
  const [confirmVoid, setConfirmVoid] = useState<string | null>(null);
  const owner = role(s) === "owner";

  const today = s.orders.filter((o) => isToday(o.at));
  const list = view === "today" ? today : view === "void" ? s.orders.filter((o) => o.status === "void") : s.orders;

  const panel = (
    <PanelSection title="Orders">
      <PanelItem icon={IconReceipt} label="Today" count={today.length} active={view === "today"} onClick={() => setView("today")} />
      <PanelItem icon={IconLayers} label="All orders" count={s.orders.length} active={view === "all"} onClick={() => setView("all")} />
      <PanelItem icon={IconUndo} label="Voided" count={s.orders.filter((o) => o.status === "void").length} active={view === "void"} onClick={() => setView("void")} />
    </PanelSection>
  );

  return (
    <Shell title="Orders" panel={panel}>
      <div className="pos-scroll flex-1 overflow-y-auto px-6 pb-6">
        {!owner && <p className="mb-3 text-[14px] text-ink-2">Only the admin can void a paid order.</p>}
        {list.length === 0 ? (
          <div className="mt-2 grid place-items-center rounded-2xl border border-dashed border-line px-6 py-16 text-center">
            <IconReceipt className="text-ink-2" width={28} height={28} />
            <p className="mt-3">No orders here yet</p>
            <p className="mt-1 text-[14px] text-ink-2">Paid orders from the register show up here.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((o) => (
              <Row
                key={o.id}
                o={o}
                open={open === o.id}
                toggle={() => setOpen(open === o.id ? null : o.id)}
                owner={owner}
                by={staffName(s, o.staff)}
                confirming={confirmVoid === o.id}
                askVoid={() => setConfirmVoid(o.id)}
                cancelVoid={() => setConfirmVoid(null)}
              />
            ))}
          </ul>
        )}
      </div>
    </Shell>
  );
}

function Row({
  o,
  open,
  toggle,
  owner,
  by,
  confirming,
  askVoid,
  cancelVoid,
}: {
  by: string;
  o: Order;
  open: boolean;
  toggle: () => void;
  owner: boolean;
  confirming: boolean;
  askVoid: () => void;
  cancelVoid: () => void;
}) {
  const cups = o.lines.reduce((t, l) => t + l.qty, 0);
  const when = new Date(o.at);
  const voided = o.status === "void";
  return (
    <li className={`pos-card overflow-hidden rounded-2xl ${voided ? "opacity-70" : ""}`}>
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center gap-4 px-4 py-3 text-left">
        <span className="num w-12 text-[15px] text-ink-2">#{o.no}</span>
        <span className="flex -space-x-3">
          {o.lines.slice(0, 4).map((l) => (
            <span key={l.key} className="grid h-11 w-11 place-items-center rounded-full border-2 border-white bg-frost">
              <Image src={`/products/${l.productId}.png`} alt="" width={80} height={80} className="h-9 w-auto object-contain" />
            </span>
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px]">{o.lines.map((l) => `${l.qty} ${product(l.productId).name}`).join(", ")}</span>
          <span className="num block text-[13px] text-ink-2">
            {when.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" })}
            {!isToday(o.at) && `, ${when.toLocaleDateString("en-PH", { month: "short", day: "numeric" })}`}, {cups} {cups === 1 ? "cup" : "cups"},{" "}
            {o.cash > 0 && o.gcash > 0 ? "Cash and GCash" : o.gcash > 0 ? "GCash" : "Cash"}, by {by}
            {o.name && `, for ${o.name}`}
          </span>
        </span>
        {voided ? (
          <span className="rounded-md bg-pink/10 px-2 py-0.5 text-[13px] pos-low">Voided</span>
        ) : (
          <span className="flex items-center gap-1 text-[13px] text-ink-2">
            <IconCheck width={16} height={16} /> Paid
          </span>
        )}
        <span className={`num w-20 text-right text-[16px] ${voided ? "line-through" : ""}`}>{peso(o.total)}</span>
      </button>

      {open && (
        <div className="border-t border-line/70 bg-frost/40 px-4 pt-3 pb-4">
          <ul className="grid gap-1 text-[14px]">
            {o.lines.map((l) => (
              <li key={l.key} className="flex justify-between gap-4">
                <span>
                  {l.qty} × {product(l.productId).name}
                  <span className="text-ink-2">
                    {" "}
                    {l.size === "large" ? "Large" : "Regular"}, {l.sugar}% sugar, {l.ice.toLowerCase()} ice
                    {l.addons.length > 0 && `, ${l.addons.map((a) => addon(a).name.toLowerCase()).join(", ")}`}
                  </span>
                </span>
                <span className="num shrink-0">{peso(l.unit * l.qty)}</span>
              </li>
            ))}
          </ul>
          <p className="num mt-2 text-[13px] text-ink-2">
            {o.cash > 0 && `Cash ${peso(o.cash)}. `}
            {o.gcash > 0 && `GCash ${peso(o.gcash)}, ref ${o.gcashRef}. `}
            {o.change > 0 && `Change ${peso(o.change)}.`}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {!voided && (
              <button type="button" onClick={() => window.print()} className="pos-key flex h-10 items-center gap-2 rounded-xl px-3.5 text-[14px]">
                <IconPrint width={18} height={18} /> Reprint stickers
              </button>
            )}
            {owner && !voided && !confirming && (
              <button type="button" onClick={askVoid} className="pos-key flex h-10 items-center gap-2 rounded-xl px-3.5 text-[14px]">
                <IconUndo width={18} height={18} /> Void order
              </button>
            )}
            {owner && confirming && (
              <span className="flex items-center gap-2 text-[14px]">
                <span>Void #{o.no}? Its stock goes back.</span>
                <button
                  type="button"
                  onClick={() => {
                    pos.void(o.id);
                    cancelVoid();
                  }}
                  className="h-10 rounded-xl bg-pink px-3.5 text-white"
                >
                  Void
                </button>
                <button type="button" onClick={cancelVoid} className="pos-key h-10 rounded-xl px-3.5">
                  Keep
                </button>
              </span>
            )}
          </div>
          <PrintSlot order={o} />
        </div>
      )}
    </li>
  );
}

// Only the open order is in the page, so printing prints its stickers.
function PrintSlot({ order }: { order: Order }) {
  return (
    <div className="hidden print:block">
      <Stickers order={order} />
    </div>
  );
}
