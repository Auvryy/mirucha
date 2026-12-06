"use client";

import { addon, product, usePos, type Order } from "./store";

/** One 58 mm thermal label per cup. Black on white, like the printer makes it. */
export function Stickers({ order }: { order: Order }) {
  const { settings } = usePos();
  const cups = order.lines.flatMap((l) => Array.from({ length: l.qty }, () => l));
  const time = new Date(order.at).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });
  return (
    <div className="print-area flex flex-wrap gap-3">
      {cups.map((l, i) => (
        <div
          key={i}
          className="w-[58mm] break-inside-avoid rounded-md border border-line bg-white px-3.5 pt-3 pb-3.5 text-black shadow-[0_1px_2px_rgba(0,0,0,0.04)] print:rounded-none print:border-0 print:border-b print:border-dashed print:shadow-none"
        >
          <div className="flex items-baseline justify-between border-b border-dashed border-black/40 pb-1.5">
            <span className="font-display text-[17px] leading-none font-extrabold">{settings.shop || "zeezty"}</span>
            <span className="num font-mono text-[12px]">#{order.no}</span>
          </div>
          {order.name && <p className="mt-2 text-[13px] leading-none">For {order.name}</p>}
          <p className="mt-2 text-[15px] leading-tight font-medium">{product(l.productId).name}</p>
          <p className="mt-0.5 text-[12px] leading-snug">
            {l.size === "large" ? "Large 22 oz" : "Regular 16 oz"}
            <br />
            Sugar {l.sugar}%, {l.ice} ice
            {l.addons.length > 0 && (
              <>
                <br />+ {l.addons.map((a) => addon(a).name).join(", ")}
              </>
            )}
          </p>
          <div className="num mt-2 flex justify-between font-mono text-[11px]">
            <span>
              Cup {i + 1} of {cups.length}
            </span>
            <span>{time}</span>
          </div>
          {settings.footer && <p className="mt-1.5 border-t border-dashed border-black/40 pt-1.5 text-center text-[11px]">{settings.footer}</p>}
        </div>
      ))}
    </div>
  );
}
