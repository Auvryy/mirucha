"use client";

import { useSyncExternalStore } from "react";
import {
  ADDONS,
  ICE_FACTOR,
  INGREDIENTS,
  LARGE_FACTOR,
  PER_CUP,
  PRODUCTS,
  SETTINGS,
  STAFF,
  type Ice,
  type Settings,
  type Size,
  type Staff,
  type Sugar,
} from "./data";

export type Role = Staff["role"];

export type Line = {
  key: string;
  productId: string;
  size: Size;
  sugar: Sugar;
  ice: Ice;
  addons: string[];
  qty: number;
  unit: number; // price of one cup with add-ons, fixed when added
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
  readyAt?: number;
};

export type State = {
  user: string | null; // staff id
  staff: Staff[];
  settings: Settings;
  prices: Record<string, { regular: number; large: number }>;
  addonPrices: Record<string, number>;
  off: string[]; // products marked sold out
  stock: Record<string, number>;
  low: Record<string, number>;
  orders: Order[];
  ticket: Line[];
  nextNo: number;
};

const KEY = "zeezty-pos-v2";

function fresh(): State {
  return {
    user: null,
    staff: STAFF.map((s) => ({ ...s })),
    settings: { ...SETTINGS },
    prices: Object.fromEntries(PRODUCTS.map((p) => [p.id, { ...p.price }])),
    addonPrices: Object.fromEntries(ADDONS.map((a) => [a.id, a.price])),
    off: [],
    stock: Object.fromEntries(INGREDIENTS.map((i) => [i.id, i.qty])),
    low: Object.fromEntries(INGREDIENTS.map((i) => [i.id, i.low])),
    orders: [],
    ticket: [],
    nextNo: 1,
  };
}

/** Saved data plus anything added since it was saved (new drinks, new stock items). */
function merge(saved: Partial<State>): State {
  const f = fresh();
  return {
    ...f,
    ...saved,
    prices: { ...f.prices, ...saved.prices },
    addonPrices: { ...f.addonPrices, ...saved.addonPrices },
    stock: { ...f.stock, ...saved.stock },
    low: { ...f.low, ...saved.low },
    settings: { ...f.settings, ...saved.settings },
  };
}

const initial = fresh();
let state: State = initial;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = merge(JSON.parse(raw));
  } catch {
    state = fresh();
  }
}

function set(next: Partial<State>) {
  state = { ...state, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: keep working in memory */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  load();
  listeners.add(l);
  // another tab (say the queue screen) changed the data
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY || !e.newValue) return;
    state = merge(JSON.parse(e.newValue));
    l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function usePos(): State {
  return useSyncExternalStore(
    subscribe,
    () => {
      load();
      return state;
    },
    () => initial,
  );
}

/** Whether the saved data has been read (false during the first server-matching render). */
export function useLoaded() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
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

const isAdmin = () => role(state) === "owner";
const id = () => Math.random().toString(36).slice(2, 10);

export const pos = {
  /** First visit only: creates the admin account and signs it in. */
  setup(name: string, pin: string) {
    if (state.staff.length > 0 || !name.trim() || !/^\d{4}$/.test(pin)) return false;
    const admin: Staff = { id: id(), name: name.trim(), role: "owner", pin, active: true };
    set({ staff: [admin], user: admin.id });
    return true;
  },
  /** Returns false if the PIN is wrong. */
  login(staffId: string, pin: string) {
    const u = state.staff.find((x) => x.id === staffId && x.active);
    if (!u || u.pin !== pin) return false;
    set({ user: u.id });
    return true;
  },
  logout() {
    set({ user: null, ticket: [] });
  },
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
    set({ ticket: [...state.ticket, { ...line, key: id() }] });
  },
  qty(key: string, qty: number) {
    set({ ticket: qty <= 0 ? state.ticket.filter((l) => l.key !== key) : state.ticket.map((l) => (l.key === key ? { ...l, qty } : l)) });
  },
  clear() {
    set({ ticket: [] });
  },
  checkout(pay: { cash: number; gcash: number; gcashRef: string; name: string }): Order {
    const total = ticketTotal(state.ticket);
    const order: Order = {
      id: id(),
      no: state.nextNo,
      at: Date.now(),
      staff: state.user ?? "",
      name: pay.name.trim(),
      lines: state.ticket,
      total,
      cash: pay.cash,
      gcash: pay.gcash,
      gcashRef: pay.gcashRef,
      change: Math.max(0, pay.cash + pay.gcash - total),
      status: "paid",
      stage: "making",
    };
    const stock = { ...state.stock };
    for (const l of order.lines) for (const [k, n] of Object.entries(usage(l))) stock[k] = Math.max(0, stock[k] - n);
    set({ orders: [order, ...state.orders], ticket: [], stock, nextNo: state.nextNo + 1 });
    return order;
  },
  stage(orderId: string, stage: Stage) {
    set({ orders: state.orders.map((o) => (o.id === orderId ? { ...o, stage, readyAt: stage === "ready" ? Date.now() : o.readyAt } : o)) });
  },
  /** Admin only: cancels a paid order and puts its ingredients back. */
  void(orderId: string) {
    if (!isAdmin()) return;
    const o = state.orders.find((x) => x.id === orderId);
    if (!o || o.status === "void") return;
    const stock = { ...state.stock };
    for (const l of o.lines) for (const [k, n] of Object.entries(usage(l))) stock[k] += n;
    set({ orders: state.orders.map((x) => (x.id === orderId ? { ...x, status: "void" } : x)), stock });
  },
  setPrice(productId: string, size: Size, price: number) {
    if (!isAdmin() || !(price >= 0)) return;
    set({ prices: { ...state.prices, [productId]: { ...state.prices[productId], [size]: price } } });
  },
  setAddonPrice(addonId: string, price: number) {
    if (!isAdmin() || !(price >= 0)) return;
    set({ addonPrices: { ...state.addonPrices, [addonId]: price } });
  },
  setAvailable(productId: string, on: boolean) {
    if (!isAdmin()) return;
    set({ off: on ? state.off.filter((x) => x !== productId) : [...state.off, productId] });
  },
  restock(item: string, amount: number) {
    if (!isAdmin() || !(amount > 0)) return;
    set({ stock: { ...state.stock, [item]: state.stock[item] + amount } });
  },
  setLow(item: string, low: number) {
    if (!isAdmin() || !(low >= 0)) return;
    set({ low: { ...state.low, [item]: low } });
  },
  addStaff(s: Omit<Staff, "id" | "active">) {
    if (!isAdmin()) return;
    set({ staff: [...state.staff, { ...s, id: id(), active: true }] });
  },
  /** The signed-in admin cannot switch themselves off or drop their own admin role. */
  updateStaff(staffId: string, patch: Partial<Omit<Staff, "id">>) {
    if (!isAdmin()) return;
    if (staffId === state.user && (patch.active === false || patch.role === "cashier")) return;
    set({ staff: state.staff.map((x) => (x.id === staffId ? { ...x, ...patch } : x)) });
  },
  setSettings(patch: Partial<Settings>) {
    if (!isAdmin()) return;
    set({ settings: { ...state.settings, ...patch } });
  },
  /** Clears orders and goes back to the starting menu and stock. Staff and shop details stay. */
  reset() {
    if (!isAdmin()) return;
    const { user, staff, settings } = state;
    set({ ...fresh(), user, staff, settings });
  },
};
