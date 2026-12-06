"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { IconBox, IconChart, IconCup, IconLogout, IconMenu, IconQueue, IconReceipt, IconSettings, IconUsers } from "./icons";
import { Login } from "./Login";
import { isToday, lowItems, me, pos, queue, roleName, usePos, useLoaded } from "./store";

const NAV = [
  { href: "/pos", name: "Register", icon: IconCup, owner: false },
  { href: "/pos/queue", name: "Queue", icon: IconQueue, owner: false },
  { href: "/pos/orders", name: "Orders", icon: IconReceipt, owner: false },
  { href: "/pos/sales", name: "Sales", icon: IconChart, owner: true },
  { href: "/pos/menu", name: "Menu", icon: IconMenu, owner: true },
  { href: "/pos/stock", name: "Stock", icon: IconBox, owner: true },
  { href: "/pos/staff", name: "Staff", icon: IconUsers, owner: true },
];
const SETTINGS_HREF = "/pos/settings";

/** A titled group in the side panel. */
export function PanelSection({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="border-t border-line/80 pt-4 first:border-0 first:pt-0">
      <div className="mb-1.5 flex items-center justify-between px-2">
        <h2 className="text-[13px] text-ink-2">{title}</h2>
        {action}
      </div>
      <div className="flex flex-col gap-0.5">{children}</div>
    </section>
  );
}

/** A row in the side panel: icon, label, count. */
export function PanelItem({
  icon: Icon,
  label,
  count,
  active,
  warn,
  onClick,
  href,
}: {
  icon: (p: { className?: string }) => ReactNode;
  label: string;
  count?: number;
  active?: boolean;
  warn?: boolean;
  onClick?: () => void;
  href?: string;
}) {
  const cls = `flex h-10 w-full items-center gap-3 rounded-xl px-2.5 text-left text-[15px] transition-colors ${
    active ? "pos-card text-ink" : "border border-transparent text-ink/80 hover:bg-white/60"
  }`;
  const inner = (
    <>
      <Icon className={warn ? "pos-low" : "text-ink-2"} />
      <span className="flex-1 truncate">{label}</span>
      {count !== undefined && (
        <span className={`num grid h-6 min-w-6 place-items-center rounded-md px-1.5 text-xs ${warn && count > 0 ? "bg-pink/12 pos-low" : "pos-count"}`}>
          {count}
        </span>
      )}
    </>
  );
  return href ? (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls} aria-pressed={active}>
      {inner}
    </button>
  );
}

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, []);
  if (!now) return <span className="h-5" />;
  return (
    <span className="num hidden text-[15px] text-ink-2 sm:inline">
      {now.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric" })},{" "}
      {now.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" })}
    </span>
  );
}

export function Shell({
  title,
  panel,
  children,
  ownerOnly,
  aside,
}: {
  title: string;
  panel?: ReactNode;
  children: ReactNode;
  ownerOnly?: boolean;
  aside?: ReactNode;
}) {
  const s = usePos();
  const loaded = useLoaded();
  const path = usePathname();

  if (!loaded) return <div className="pos h-dvh" />;
  if (s.phase === "offline")
    return (
      <div className="pos grid h-dvh place-items-center p-6 text-center">
        <div className="pos-panel max-w-[420px] rounded-[24px] p-8">
          <p className="text-lg">The database isn&rsquo;t connected</p>
          <p className="mt-2 text-[15px] text-ink-2">Add the Supabase URL and publishable key to .env.local, then restart the app.</p>
        </div>
      </div>
    );
  const user = me(s);
  if (!user) return <Login />;

  const owner = user.role === "owner";
  const making = queue(s, "making").length;
  const ready = queue(s, "ready").length;
  const low = lowItems(s).length;
  const ordersToday = s.orders.filter((o) => isToday(o.at) && o.status === "paid").length;
  const nav = NAV.filter((n) => owner || !n.owner);
  const all = owner ? [...nav, { href: SETTINGS_HREF, name: "Settings", icon: IconSettings, owner: true }] : nav;

  return (
    <div className="pos flex h-dvh gap-3 overflow-hidden p-3">
      {/* icon rail */}
      <div className="hidden w-[60px] shrink-0 flex-col gap-3 md:flex">
        <nav aria-label="Sections" className="pos-rail flex flex-col items-center gap-1.5 rounded-[20px] px-2 py-3">
          <Link href="/pos" aria-label="Zeezty register" className="mb-2 grid h-11 w-11 place-items-center font-display text-xl font-extrabold text-white">
            z
          </Link>
          <span className="mb-2 h-px w-7 bg-white/12" />
          {nav.map((n) => {
            const on = path === n.href;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-label={n.name}
                aria-current={on ? "page" : undefined}
                title={n.name}
                className={`relative grid h-11 w-11 place-items-center rounded-xl transition-colors ${
                  on ? "bg-white/14 text-white" : "text-white/55 hover:bg-white/8 hover:text-white"
                }`}
              >
                <n.icon />
                {n.href === "/pos/stock" && low > 0 && <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-pink ring-2 ring-ink" />}
                {n.href === "/pos/queue" && making + ready > 0 && (
                  <span className="num absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-cyan px-1 text-[11px] text-white ring-2 ring-ink">
                    {making + ready}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="pos-panel flex flex-1 flex-col items-center justify-between gap-3 rounded-[20px] py-4">
          <span className="text-[11px] tracking-[0.2em] text-ink-2/70 [writing-mode:vertical-rl] rotate-180 select-none">
            {s.settings.shop || "zeezty"} point of sale
          </span>
          <div className="flex flex-col items-center gap-2">
            {owner && (
              <Link
                href={SETTINGS_HREF}
                aria-label="Settings"
                title="Settings"
                aria-current={path === SETTINGS_HREF ? "page" : undefined}
                className={`grid h-11 w-11 place-items-center rounded-xl transition-colors ${path === SETTINGS_HREF ? "pos-rail text-white" : "pos-key text-ink-2 hover:text-ink"}`}
              >
                <IconSettings />
              </Link>
            )}
          <button
            type="button"
            onClick={pos.logout}
            aria-label="Switch user"
            title="Switch user"
            className="pos-rail grid h-11 w-11 place-items-center rounded-xl text-white/80 hover:text-white"
          >
            <IconLogout />
          </button>
          </div>
        </div>
      </div>

      {/* side panel */}
      {panel !== undefined && (owner || !ownerOnly) && (
        <aside className="pos-panel pos-scroll hidden w-[216px] shrink-0 flex-col gap-4 xl:w-[248px] overflow-y-auto rounded-[20px] p-3 lg:flex">
          <div className="flex items-center gap-3 px-1.5 pt-1 pb-2">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-ink font-display text-base font-extrabold text-white">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] leading-tight">{user.name}</p>
              <p className="text-[13px] text-ink-2">
                {roleName(user.role)}, {ordersToday} {ordersToday === 1 ? "order" : "orders"} today
              </p>
            </div>
          </div>
          {panel}
        </aside>
      )}

      {/* main */}
      <main className="pos-panel flex min-w-0 flex-1 flex-col overflow-hidden rounded-[20px]">
        <header className="flex items-center justify-between gap-4 px-4 pt-5 pb-3 sm:px-6">
          <h1 className="font-display text-[28px] leading-none font-medium tracking-tight">{title}</h1>
          <div className="flex items-center gap-3">
            <Clock />
          </div>
        </header>
        {/* small screens: section links live here, in a row that scrolls sideways */}
        <nav aria-label="Sections" className="pos-scroll -mt-1 flex shrink-0 gap-1 overflow-x-auto px-4 pb-3 md:hidden">
          {all.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={path === n.href ? "page" : undefined}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[14px] ${path === n.href ? "bg-ink text-white" : "pos-key text-ink-2"}`}
            >
              <n.icon width={16} height={16} /> {n.name}
            </Link>
          ))}
          <button type="button" onClick={pos.logout} className="pos-key flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[14px] text-ink-2">
            <IconLogout width={16} height={16} /> Switch user
          </button>
        </nav>
        {ownerOnly && !owner ? (
          <div className="grid flex-1 place-items-center p-8 text-center">
            <div>
              <p className="text-lg">Admin only</p>
              <p className="mt-1 text-ink-2">Switch user to open this page.</p>
            </div>
          </div>
        ) : (
          children
        )}
      </main>

      {aside}

      {s.notice && (
        <div role="status" className="pos-dialog fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-ink px-4 py-3 text-[14px] text-white shadow-lg">
          {s.notice}
        </div>
      )}
    </div>
  );
}
