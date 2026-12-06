"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { INGREDIENTS, peso } from "./data";
import { IconAlert, IconChart, IconChevron, IconLayers } from "./icons";
import { PanelItem, PanelSection, Shell } from "./Shell";
import { lowItems, product, roleName, usePos, type Order } from "./store";

type Range = "today" | "week";

const dayKey = (t: number) => new Date(t).toDateString();

function within(o: Order, range: Range, t: number) {
  if (range === "today") return dayKey(o.at) === dayKey(t);
  return t - o.at < 7 * 864e5;
}

export function Sales() {
  const [range, setRange] = useState<Range>("today");
  const panel = (
    <PanelSection title="Range">
      <PanelItem
        icon={IconChart}
        label="Today"
        active={range === "today"}
        onClick={() => setRange("today")}
      />
      <PanelItem
        icon={IconLayers}
        label="Last 7 days"
        active={range === "week"}
        onClick={() => setRange("week")}
      />
    </PanelSection>
  );
  return (
    <Shell title="Sales" panel={panel} ownerOnly>
      <Report range={range} />
    </Shell>
  );
}

/** Rendered only in the browser, after the saved orders are read. */
function Report({ range }: { range: Range }) {
  const s = usePos();
  const [t] = useState(Date.now); // when the page opened
  const paid = s.orders.filter((o) => o.status === "paid");
  const now = paid.filter((o) => within(o, range, t));
  const before = paid.filter((o) =>
    range === "today"
      ? dayKey(o.at) === dayKey(t - 864e5)
      : t - o.at >= 7 * 864e5 && t - o.at < 14 * 864e5,
  );

  const sum = (os: Order[]) => os.reduce((t, o) => t + o.total, 0);
  const total = sum(now);
  const prev = sum(before);
  const cups = now.reduce(
    (t, o) => t + o.lines.reduce((a, l) => a + l.qty, 0),
    0,
  );
  const cash = now.reduce((t, o) => t + o.cash - o.change, 0);
  const gcash = now.reduce((t, o) => t + o.gcash, 0);
  const change = prev > 0 ? Math.round(((total - prev) / prev) * 100) : null;

  // drinks sold
  const byDrink = new Map<string, { cups: number; amount: number }>();
  for (const o of now)
    for (const l of o.lines) {
      const d = byDrink.get(l.productId) ?? { cups: 0, amount: 0 };
      d.cups += l.qty;
      d.amount += l.unit * l.qty;
      byDrink.set(l.productId, d);
    }
  const top = [...byDrink.entries()]
    .sort((a, b) => b[1].cups - a[1].cups)
    .slice(0, 6);

  // by hour, shop hours 9 to 22
  const hours = Array.from({ length: 14 }, (_, i) => 9 + i);
  const perHour = hours.map((h) =>
    sum(now.filter((o) => new Date(o.at).getHours() === h)),
  );
  const peak = Math.max(1, ...perHour);

  const low = lowItems(s);

  // who sold what
  const byStaff = s.staff
    .map((x) => {
      const os = now.filter((o) => o.staff === x.id);
      return { x, orders: os.length, amount: sum(os) };
    })
    .filter((r) => r.orders > 0 || r.x.active)
    .sort((a, b) => b.amount - a.amount);
  const best = Math.max(1, ...byStaff.map((r) => r.amount));

  return (
    <div className="pos-scroll flex-1 overflow-y-auto px-6 pb-6">
      <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        {/* the number that matters */}
        <section className="pos-card flex flex-col justify-between rounded-2xl p-5">
          <h2 className="text-[15px] text-ink-2">
            {range === "today" ? "Sales today" : "Sales, last 7 days"}
          </h2>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <p className="num font-display text-[64px] leading-[0.9] font-medium tracking-tight">
              {peso(total)}
            </p>
            {change !== null && (
              <span
                className={`num mb-1.5 rounded-md px-2 py-0.5 text-[13px] ${change >= 0 ? "bg-cyan/10 text-deep" : "bg-pink/10 pos-low"}`}
              >
                {change >= 0 ? "+" : ""}
                {change}% vs{" "}
                {range === "today" ? "yesterday" : "the week before"}
              </span>
            )}
          </div>
          <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-line/70 pt-4">
            {[
              ["Orders", String(now.length)],
              ["Cups", String(cups)],
              [
                "Average order",
                peso(now.length ? Math.round(total / now.length) : 0),
              ],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[13px] text-ink-2">{k}</dt>
                <dd className="num mt-0.5 text-[20px]">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="pos-card rounded-2xl p-5">
          <h2 className="text-[15px] text-ink-2">Payments</h2>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-frost">
            <span
              className="bg-deep"
              style={{ width: `${total ? (cash / total) * 100 : 0}%` }}
            />
            <span
              className="bg-cyan"
              style={{ width: `${total ? (gcash / total) * 100 : 0}%` }}
            />
          </div>
          <dl className="mt-4 grid gap-2.5 text-[15px]">
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-deep" /> Cash
              </dt>
              <dd className="num">{peso(cash)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-cyan" /> GCash
              </dt>
              <dd className="num">{peso(gcash)}</dd>
            </div>
          </dl>
          <Link
            href="/pos/stock"
            className="mt-5 flex items-center gap-3 rounded-xl border border-line/80 bg-frost/50 px-3.5 py-3 text-[14px] hover:bg-frost"
          >
            <IconAlert
              className={low.length ? "pos-low" : "text-ink-2"}
              width={18}
              height={18}
            />
            <span className="flex-1">
              {low.length
                ? `${low.length} items low on stock`
                : "Stock is fine"}
            </span>
            <IconChevron width={16} height={16} className="text-ink-2" />
          </Link>
        </section>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <section className="pos-card rounded-2xl p-5">
          <h2 className="text-[15px] text-ink-2">
            By hour{range === "week" ? ", all 7 days" : ""}
          </h2>
          <div
            className="mt-5 flex h-44 items-end gap-1.5"
            role="img"
            aria-label="Sales by hour"
          >
            {perHour.map((v, i) => (
              <div
                key={hours[i]}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
              >
                <div
                  className={`w-full rounded-md ${v === peak && v > 0 ? "bg-deep" : "bg-cyan/35"}`}
                  style={{
                    height: `${Math.max(v > 0 ? 6 : 2, (v / peak) * 100)}%`,
                  }}
                  title={`${hours[i]}:00 ${peso(v)}`}
                />
                <span className="num text-[11px] text-ink-2">
                  {hours[i] > 12 ? hours[i] - 12 : hours[i]}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="pos-card rounded-2xl p-5">
          <h2 className="text-[15px] text-ink-2">Top drinks</h2>
          {top.length === 0 ? (
            <p className="mt-6 text-[14px] text-ink-2">
              No sales yet{range === "today" ? " today" : ""}.
            </p>
          ) : (
            <ol className="mt-3 grid gap-1">
              {top.map(([id, d]) => (
                <li key={id} className="flex items-center gap-3 py-1">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-frost">
                    <Image
                      src={`/products/${id}.png`}
                      alt=""
                      width={80}
                      height={80}
                      className="h-9 w-auto object-contain"
                    />
                  </span>
                  <span className="flex-1 truncate text-[15px]">
                    {product(id).name}
                  </span>
                  <span className="num text-[14px] text-ink-2">
                    {d.cups} {d.cups === 1 ? "cup" : "cups"}
                  </span>
                  <span className="num w-16 text-right text-[15px]">
                    {peso(d.amount)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section className="pos-card mt-3 rounded-2xl p-5">
        <h2 className="text-[15px] text-ink-2">By staff</h2>
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {byStaff.map(({ x, orders, amount }) => (
            <li key={x.id} className="flex items-center gap-3">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full font-display font-extrabold ${x.role === "owner" ? "pos-rail text-white" : "bg-frost text-deep"}`}>
                {x.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[15px]">
                    {x.name} {x.name !== roleName(x.role) && <span className="text-[13px] text-ink-2">{roleName(x.role)}</span>}
                  </span>
                  <span className="num text-[15px]">{peso(amount)}</span>
                </span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-frost">
                  <span className="block h-full rounded-full bg-cyan" style={{ width: `${(amount / best) * 100}%` }} />
                </span>
                <span className="num mt-1 block text-[12px] text-ink-2">
                  {orders} {orders === 1 ? "order" : "orders"}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {low.length > 0 && (
        <section className="pos-card mt-3 rounded-2xl p-5">
          <h2 className="text-[15px] text-ink-2">Low stock</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {low.map((i) => (
              <li
                key={i.id}
                className="rounded-lg bg-pink/8 px-3 py-1.5 text-[14px]"
              >
                <span>{i.name}</span>{" "}
                <span className="num pos-low">
                  {s.stock[i.id]} {INGREDIENTS.find((x) => x.id === i.id)!.unit}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
