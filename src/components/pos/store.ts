"use client";

// The point of sale's data. Everything shared (staff, menu, stock, orders)
// lives in Supabase and is changed only through the pos_* database functions
// (see supabase/schema.sql), which check the signed-in staff member and role.
// Only the sign-in token and the order being rung up stay on this device.

import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import {
  ADDONS,
  ICE_FACTOR,
  INGREDIENTS,
  LARGE_FACTOR,
  PER_CUP,
  PRODUCTS,
  SETTINGS,
  type Ice,
  type Settings,
  type Size,
  type Staff as StaffFull,
  type Sugar,
} from "./data";

export type Role = StaffFull["role"];
export type Staff = Omit<StaffFull, "pin">; // PINs never leave the database

export type Line = {
  key: string;
  productId: string;
  size: Size;
  sugar: Sugar;
  ice: Ice;
  addons: string[];
  qty: number;
  unit: number; // price of one cup with add-ons (the database sets the final one)
};

/** Where an order is on the counter: being made, waiting to be picked up, handed over. */
export type Stage = "making" | "ready" | "done";

export type Order = {
  id: string;
  no: number;
  at: number;
  staff: string; // staff id
  name: string; // customer name for calling out, may be empty
  lines: Line[];
  total: number;
  cash: number;
  gcash: number;
  gcashRef: string;
  change: number;
  status: "paid" | "void";
  stage: Stage;
  readyAt?: number | null;
};

export type State = {
  /** loading: reading the session; signin: nobody signed in; ready: signed in; offline: no database settings */
  phase: "loading" | "signin" | "ready" | "offline";
  boot: { needsSetup: boolean; staff: Staff[]; shop: string };
  user: string | null;
  staff: Staff[];
  settings: Settings;
  prices: Record<string, { regular: number; large: number }>;
  addonPrices: Record<string, number>;
  off: string[];
  stock: Record<string, number>;
  low: Record<string, number>;
  orders: Order[];
  ticket: Line[];
  nextNo: number;
  notice: string; // a short message for the person at the till
};

const TOKEN = "zeezty-pos-session";
const TICKET = "zeezty-pos-ticket";

// starting values from data.ts, used to fill in anything the database does not have yet
const DEFAULTS = {
  prices: Object.fromEntries(PRODUCTS.map((p) => [p.id, { ...p.price }])),
  addonPrices: Object.fromEntries(ADDONS.map((a) => [a.id, a.price])),
  stock: Object.fromEntries(INGREDIENTS.map((i) => [i.id, { qty: i.qty, low: i.low }])),
  settings: { ...SETTINGS },
};

function blank(): State {
  return {
    phase: "loading",
    boot: { needsSetup: false, staff: [], shop: "" },
    user: null,
    staff: [],
    settings: { ...SETTINGS },
    prices: { ...DEFAULTS.prices },
    addonPrices: { ...DEFAULTS.addonPrices },
    off: [],
    stock: Object.fromEntries(INGREDIENTS.map((i) => [i.id, 0])),
    low: Object.fromEntries(INGREDIENTS.map((i) => [i.id, i.low])),
    orders: [],
    ticket: [],
    nextNo: 1,
    notice: "",
  };
}

type Server = {
  me: { id: string; name: string; role: Role };
  staff: Staff[];
  settings: Partial<Settings>;
  prices: State["prices"];
  off: string[];
  addonPrices: State["addonPrices"];
  stock: Record<string, number | string>;
  low: Record<string, number | string>;
  orders: (Omit<Order, "total" | "cash" | "gcash" | "change"> & Record<"total" | "cash" | "gcash" | "change", number | string>)[];
  nextNo: number;
};

const num = (r: Record<string, number | string>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)]));

/** The database's answer, shaped for the screens. */
function fromServer(sv: Server): Partial<State> {
  const b = blank();
  return {
    phase: "ready",
    user: sv.me.id,
    staff: sv.staff,
    settings: { ...SETTINGS, ...sv.settings },
    prices: { ...b.prices, ...sv.prices },
    addonPrices: { ...b.addonPrices, ...sv.addonPrices },
    off: sv.off,
    stock: { ...b.stock, ...num(sv.stock) },
    low: { ...b.low, ...num(sv.low) },
    orders: sv.orders.map((o) => ({ ...o, total: +o.total, cash: +o.cash, gcash: +o.gcash, change: +o.change })),
    nextNo: sv.nextNo,
  };
}

let state: State = blank();
const initial = state;
const listeners = new Set<() => void>();
let started = false;
let db: SupabaseClient | null = null;
let channel: RealtimeChannel | null = null;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;

function set(next: Partial<State>) {
  state = { ...state, ...next };
  if ("ticket" in next) {
    try {
      localStorage.setItem(TICKET, JSON.stringify(state.ticket));
    } catch {
      /* private mode: the ticket just isn't kept */
    }
  }
  listeners.forEach((l) => l());
}

function say(notice: string) {
  clearTimeout(noticeTimer);
  set({ notice });
  noticeTimer = setTimeout(() => set({ notice: "" }), 4500);
}

const token = () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN));

/** Plain words for what the database said no to. */
function explain(message: string) {
  const m: Record<string, string> = {
    admin_only: "Only the admin can do that.",
    bad_payment: "The payment doesn't cover the total.",
    gcash_ref: "Enter the GCash reference number.",
    unavailable: "A drink in this order is sold out or not on the menu.",
    bad_input: "Check the name and the 4-digit PIN.",
    bad_pin: "The PIN must be 4 digits.",
    not_yourself: "You can't switch yourself off or remove your own admin role.",
    already_set_up: "The admin account already exists.",
    empty_order: "The order is empty.",
  };
  const key = Object.keys(m).find((k) => message.includes(k));
  if (key) return m[key];
  if (/fetch|network|Failed to/i.test(message)) return "Can't reach the database. Check the internet connection.";
  return "Something went wrong. Try again.";
}

async function rpc<T = Server>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  if (!db) return null;
  const { data, error } = await db.rpc(fn, args);
  if (error) {
    if (error.message.includes("signed_out")) {
      localStorage.removeItem(TOKEN);
      await loadBoot();
      say("Signed out. Sign in again.");
      return null;
    }
    say(explain(error.message));
    return null;
  }
  return data as T;
}

/** Let the other screens (queue, phone) know something changed. */
function ping() {
  channel?.send({ type: "broadcast", event: "sync", payload: {} });
}

async function loadBoot() {
  const b = await rpc<State["boot"]>("pos_bootstrap");
  set({ ...blank(), ticket: state.ticket, phase: "signin", boot: b ?? { needsSetup: false, staff: [], shop: "" } });
}

async function refresh() {
  const t = token();
  if (!t) return loadBoot();
  const sv = await rpc("pos_state", { p_token: t, p_defaults: DEFAULTS });
  if (sv) set(fromServer(sv));
}

/** Run a database change, show the new state and tell the other screens. */
async function change(fn: string, args: Record<string, unknown>) {
  const sv = await rpc(fn, { p_token: token(), ...args });
  if (sv) {
    set(fromServer(sv));
    ping();
  }
  return !!sv;
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  try {
    const saved = localStorage.getItem(TICKET);
    if (saved) state = { ...state, ticket: JSON.parse(saved) };
  } catch {
    /* ignore a broken saved ticket */
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    state = { ...state, phase: "offline" };
    return;
  }
  db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  channel = db
    .channel("zeezty-pos")
    .on("broadcast", { event: "sync" }, () => state.phase === "ready" && refresh())
    .subscribe();
  // a safety net if a live update is missed, and when the tablet wakes up
  setInterval(() => state.phase === "ready" && document.visibilityState === "visible" && refresh(), 20_000);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && state.phase === "ready" && refresh());
  void refresh();
}

function subscribe(l: () => void) {
  start();
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePos(): State {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => initial,
  );
}

/** Whether the first answer from the database is in. */
export function useLoaded() {
  return usePos().phase !== "loading";
}

// ---- derived ----

export const product = (id: string) => PRODUCTS.find((p) => p.id === id)!;
export const addon = (id: string) => ADDONS.find((a) => a.id === id)!;
export const me = (s: State) => s.staff.find((x) => x.id === s.user) ?? null;
export const role = (s: State): Role | null => me(s)?.role ?? null;
export const staffName = (s: State, id: string) => s.staff.find((x) => x.id === id)?.name ?? "Staff";
export const roleName = (r: Role) => (r === "owner" ? "Admin" : "Cashier");

export function unitPrice(s: State, productId: string, size: Size, addons: string[]) {
  return s.prices[productId][size] + addons.reduce((t, a) => t + s.addonPrices[a], 0);
}

/** Ingredients one line uses. */
export function usage(line: Line) {
  const out: Record<string, number> = {};
  const add = (id: string, n: number) => (out[id] = (out[id] ?? 0) + n);
  const p = product(line.productId);
  const k = line.size === "large" ? LARGE_FACTOR : 1;
  for (const [id, n] of Object.entries(p.recipe)) add(id, n * k * (id === "frost-base" ? ICE_FACTOR[line.ice] : 1));
  for (const [id, n] of Object.entries(PER_CUP[line.size])) add(id, n);
  for (const a of line.addons) for (const [id, n] of Object.entries(addon(a).uses)) add(id, n);
  for (const id in out) out[id] = Math.round(out[id] * line.qty);
  return out;
}

export const ticketTotal = (lines: Line[]) => lines.reduce((t, l) => t + l.unit * l.qty, 0);
export const cupsIn = (lines: Line[]) => lines.reduce((t, l) => t + l.qty, 0);

export function lowItems(s: State) {
  return INGREDIENTS.filter((i) => s.stock[i.id] <= s.low[i.id]);
}

/** Cups that can still be made, limited by the scarcest ingredient. */
export function canMake(s: State, productId: string, size: Size = "regular") {
  const u = usage({ key: "", productId, size, sugar: 50, ice: "Normal", addons: [], qty: 1, unit: 0 });
  let n = Infinity;
  for (const [id, need] of Object.entries(u)) n = Math.min(n, Math.floor(s.stock[id] / need));
  return n;
}

export const isToday = (t: number) => new Date(t).toDateString() === new Date().toDateString();

export const queue = (s: State, stage: Stage) => s.orders.filter((o) => o.status === "paid" && o.stage === stage);

// ---- actions ----

const newKey = () => Math.random().toString(36).slice(2, 10);

export const pos = {
  /** First visit only: creates the admin account and signs in. */
  async setup(name: string, pin: string) {
    const r = await rpc<{ token: string; state: Server }>("pos_setup", { p_name: name, p_pin: pin, p_defaults: DEFAULTS });
    if (!r) return false;
    localStorage.setItem(TOKEN, r.token);
    set(fromServer(r.state));
    ping();
    return true;
  },
  async login(staffId: string, pin: string): Promise<"ok" | "wrong" | { locked: number }> {
    const r = await rpc<{ token?: string; state?: Server; error?: string; seconds?: number }>("pos_login", { p_staff: staffId, p_pin: pin });
    if (!r) return "wrong";
    if (r.error === "locked") return { locked: r.seconds ?? 60 };
    if (!r.token || !r.state) return "wrong";
    localStorage.setItem(TOKEN, r.token);
    set(fromServer(r.state));
    return "ok";
  },
  async logout() {
    const t = token();
    localStorage.removeItem(TOKEN);
    set({ ticket: [] });
    if (t) await rpc<null>("pos_logout", { p_token: t });
    await loadBoot();
  },

  // the order being rung up stays on this device until it is paid
  add(line: Omit<Line, "key">) {
    const same = state.ticket.find(
      (l) =>
        l.productId === line.productId &&
        l.size === line.size &&
        l.sugar === line.sugar &&
        l.ice === line.ice &&
        l.addons.join() === line.addons.join(),
    );
    if (same) return pos.qty(same.key, same.qty + line.qty);
    set({ ticket: [...state.ticket, { ...line, key: newKey() }] });
  },
  qty(key: string, qty: number) {
    set({ ticket: qty <= 0 ? state.ticket.filter((l) => l.key !== key) : state.ticket.map((l) => (l.key === key ? { ...l, qty } : l)) });
  },
  clear() {
    set({ ticket: [] });
  },

  /** Sends the order; the database prices it, takes the stock and numbers it. */
  async checkout(pay: { cash: number; gcash: number; gcashRef: string; name: string }): Promise<Order | null> {
    const used: Record<string, number> = {};
    for (const l of state.ticket) for (const [k, n] of Object.entries(usage(l))) used[k] = (used[k] ?? 0) + n;
    const r = await rpc<{ order: Server["orders"][number]; state: Server }>("pos_checkout", {
      p_token: token(),
      p_lines: state.ticket,
      p_usage: used,
      p_cash: pay.cash,
      p_gcash: pay.gcash,
      p_ref: pay.gcashRef,
      p_name: pay.name,
    });
    if (!r) return null;
    set({ ...fromServer(r.state), ticket: [] });
    ping();
    const o = r.order;
    return { ...o, total: +o.total, cash: +o.cash, gcash: +o.gcash, change: +o.change };
  },
  stage: (orderId: string, stage: Stage) => change("pos_stage", { p_order: orderId, p_stage: stage }),
  void: (orderId: string) => change("pos_void", { p_order: orderId }),
  setPrice: (productId: string, size: Size, price: number) => change("pos_set_price", { p_product: productId, p_size: size, p_price: price }),
  setAddonPrice: (addonId: string, price: number) => change("pos_set_addon_price", { p_addon: addonId, p_price: price }),
  setAvailable: (productId: string, on: boolean) => change("pos_set_available", { p_product: productId, p_on: on }),
  restock: (item: string, amount: number) => change("pos_restock", { p_item: item, p_amount: amount }),
  setLow: (item: string, low: number) => change("pos_set_low", { p_item: item, p_low: low }),
  addStaff: (s: { name: string; role: Role; pin: string }) => change("pos_add_staff", { p_name: s.name, p_role: s.role, p_pin: s.pin }),
  updateStaff: (staffId: string, patch: Partial<{ name: string; role: Role; pin: string; active: boolean }>) =>
    change("pos_update_staff", { p_staff: staffId, p_patch: patch }),
  setSettings: (patch: Partial<Settings>) => change("pos_set_settings", { p_patch: patch }),
  reset: () => change("pos_reset", { p_defaults: DEFAULTS }),
};
