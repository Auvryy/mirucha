"use client";

import { useState } from "react";
import { IconPlus, IconUser, IconUsers } from "./icons";
import { PanelItem, PanelSection, Shell } from "./Shell";
import { isToday, pos, roleName, usePos, type Role, type Staff } from "./store";

type View = "all" | "active" | "off";

export function StaffAdmin() {
  const s = usePos();
  const [view, setView] = useState<View>("all");
  const list = s.staff.filter((x) => view === "all" || (view === "active" ? x.active : !x.active));

  const panel = (
    <PanelSection title="Staff">
      <PanelItem icon={IconUsers} label="Everyone" count={s.staff.length} active={view === "all"} onClick={() => setView("all")} />
      <PanelItem icon={IconUser} label="Can sign in" count={s.staff.filter((x) => x.active).length} active={view === "active"} onClick={() => setView("active")} />
      <PanelItem icon={IconUser} label="Switched off" count={s.staff.filter((x) => !x.active).length} active={view === "off"} onClick={() => setView("off")} />
    </PanelSection>
  );

  return (
    <Shell title="Staff" panel={panel} ownerOnly>
      <div className="pos-scroll flex-1 overflow-auto px-4 pb-6 sm:px-6">
        <div className="grid gap-3 xl:grid-cols-[1fr_320px]">
          <ul className="flex flex-col gap-2">
            {list.map((x) => (
              <Person key={x.id} x={x} self={x.id === s.user} />
            ))}
            {list.length === 0 && <li className="rounded-2xl border border-dashed border-line px-6 py-12 text-center text-ink-2">No one here.</li>}
          </ul>
          <AddPerson />
        </div>
      </div>
    </Shell>
  );
}

function Person({ x, self }: { x: Staff; self: boolean }) {
  const s = usePos();
  const [name, setName] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [saved, setSaved] = useState(false);
  const today = s.orders.filter((o) => o.staff === x.id && o.status === "paid" && isToday(o.at)).length;

  return (
    <li className={`pos-card flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl p-3.5 ${x.active ? "" : "opacity-60"}`}>
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full font-display text-[17px] font-extrabold ${x.role === "owner" ? "pos-rail text-white" : "bg-frost text-deep"}`}>
        {x.name.slice(0, 1).toUpperCase()}
      </span>
      <div className="min-w-[140px] flex-1">
        <label className="pos-slot flex h-10 items-center rounded-lg px-3">
          <span className="sr-only">Name</span>
          <input
            value={name ?? x.name}
            onChange={(e) => setName(e.target.value.slice(0, 24))}
            onBlur={() => {
              if (name?.trim()) pos.updateStaff(x.id, { name: name.trim() });
              setName(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            className="h-full w-full bg-transparent text-[15px] outline-none"
          />
        </label>
        <p className="num mt-1 px-1 text-[12px] text-ink-2">
          {today} {today === 1 ? "order" : "orders"} today{self && ", signed in now"}
        </p>
      </div>

      <div className="flex rounded-xl" role="radiogroup" aria-label={`${x.name} role`}>
        {(["cashier", "owner"] as const).map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={x.role === r}
            disabled={self}
            onClick={() => pos.updateStaff(x.id, { role: r })}
            className="pos-key h-10 px-3 text-[14px] first:rounded-l-xl last:rounded-r-xl disabled:cursor-not-allowed"
          >
            {roleName(r)}
          </button>
        ))}
      </div>

      {/* PINs are never shown, only replaced */}
      <label className="pos-slot flex h-10 w-[150px] items-center gap-1 rounded-lg px-3">
        <span className="sr-only">New PIN for {x.name}, 4 digits</span>
        <input
          inputMode="numeric"
          type="password"
          autoComplete="new-password"
          value={pin}
          placeholder={saved ? "PIN changed" : "New PIN"}
          onChange={(e) => (setPin(e.target.value.replace(/\D/g, "").slice(0, 4)), setSaved(false))}
          onBlur={async () => {
            if (pin.length === 4 && (await pos.updateStaff(x.id, { pin }))) setSaved(true);
            setPin("");
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          className="num h-full w-full bg-transparent text-[15px] tracking-widest outline-none placeholder:tracking-normal placeholder:text-ink-2/60"
        />
      </label>

      <button
        type="button"
        role="switch"
        aria-checked={x.active}
        aria-label={`${x.name} can sign in`}
        disabled={self}
        onClick={() => pos.updateStaff(x.id, { active: !x.active })}
        title={self ? "You can't switch yourself off" : x.active ? "Can sign in" : "Switched off"}
        className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${x.active ? "border-deep bg-deep" : "border-line bg-line/60"}`}
      >
        <span className={`absolute top-0.5 left-0.5 h-5.5 w-5.5 rounded-full bg-white shadow transition-transform ${x.active ? "translate-x-5" : ""}`} />
      </button>
    </li>
  );
}

function AddPerson() {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [role, setRole] = useState<Role>("cashier");
  const [done, setDone] = useState("");
  const ok = name.trim().length > 0 && pin.length === 4;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        pos.addStaff({ name: name.trim(), pin, role });
        setDone(`${name.trim()} can sign in now.`);
        setName("");
        setPin("");
        setRole("cashier");
      }}
      className="pos-card h-fit rounded-2xl p-5"
    >
      <h2 className="text-[16px]">Add staff</h2>
      <label className="mt-4 block">
        <span className="mb-1.5 block text-[13px] text-ink-2">Name</span>
        <span className="pos-slot flex h-11 items-center rounded-xl px-3.5">
          <input value={name} onChange={(e) => (setName(e.target.value.slice(0, 24)), setDone(""))} className="h-full w-full bg-transparent text-[15px] outline-none" />
        </span>
      </label>
      <label className="mt-3 block">
        <span className="mb-1.5 block text-[13px] text-ink-2">PIN, 4 digits</span>
        <span className="pos-slot flex h-11 items-center rounded-xl px-3.5">
          <input
            inputMode="numeric"
            value={pin}
            onChange={(e) => (setPin(e.target.value.replace(/\D/g, "").slice(0, 4)), setDone(""))}
            className="num h-full w-full bg-transparent text-[15px] tracking-widest outline-none"
          />
        </span>
      </label>
      <fieldset className="mt-3">
        <legend className="mb-1.5 text-[13px] text-ink-2">Role</legend>
        <div className="grid grid-cols-2 gap-1.5" role="radiogroup">
          {(["cashier", "owner"] as const).map((r) => (
            <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)} className="pos-key h-10 rounded-xl text-[14px]">
              {roleName(r)}
            </button>
          ))}
        </div>
      </fieldset>
      <button type="submit" disabled={!ok} className="pos-go mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px]">
        <IconPlus width={18} height={18} /> Add staff
      </button>
      <p className="mt-2 h-5 text-[13px] text-deep" aria-live="polite">
        {done}
      </p>
    </form>
  );
}
