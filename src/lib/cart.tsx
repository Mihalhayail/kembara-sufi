"use client";
import { createContext, useContext, useEffect, useState } from "react";

export type CartLine = {
  key: string; variantId: string; itemName: string; variantName: string;
  priceEgp: number; priceIdr: number; quantity: number; note: string;
};
export type TableSession = { code: string; label: string; savedAt: number };

const CART_KEY = "ks-cart";
const TABLE_KEY = "ks-table";
const TABLE_TTL = 4 * 60 * 60 * 1000; // nomor meja berlaku 4 jam

type Ctx = {
  ready: boolean;
  lines: CartLine[];
  count: number;
  totalEgp: number;
  totalIdr: number;
  add: (line: Omit<CartLine, "key">) => void;
  setQuantity: (key: string, q: number) => void;
  setNote: (key: string, note: string) => void;
  remove: (key: string) => void;
  clear: () => void;
  table: TableSession | null;
  setTable: (t: { code: string; label: string } | null) => void;
};
const CartContext = createContext<Ctx | null>(null);

function read<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [table, setTableState] = useState<TableSession | null>(null);

  useEffect(() => {
    const saved = read<CartLine[]>(CART_KEY);
    if (Array.isArray(saved)) setLines(saved);
    const t = read<TableSession>(TABLE_KEY);
    if (t && Date.now() - t.savedAt < TABLE_TTL) setTableState(t);
    setReady(true);
  }, []);
  useEffect(() => { if (ready) write(CART_KEY, lines); }, [lines, ready]);

  const value: Ctx = {
    ready, lines, table,
    count: lines.reduce((s, l) => s + l.quantity, 0),
    totalEgp: lines.reduce((s, l) => s + l.priceEgp * l.quantity, 0),
    totalIdr: lines.reduce((s, l) => s + l.priceIdr * l.quantity, 0),
    add: (line) => setLines((prev) => {
      const same = prev.find((l) => l.variantId === line.variantId && l.note === line.note);
      if (same) return prev.map((l) => (l === same ? { ...l, ...line, quantity: Math.min(99, l.quantity + line.quantity) } : l));
      return [...prev, { ...line, key: Math.random().toString(36).slice(2) }];
    }),
    setQuantity: (key, q) => setLines((p) => p.map((l) => (l.key === key ? { ...l, quantity: Math.max(1, Math.min(99, q)) } : l))),
    setNote: (key, note) => setLines((p) => p.map((l) => (l.key === key ? { ...l, note } : l))),
    remove: (key) => setLines((p) => p.filter((l) => l.key !== key)),
    clear: () => setLines([]),
    setTable: (t) => {
      const next = t ? { ...t, savedAt: Date.now() } : null;
      write(TABLE_KEY, next);
      setTableState(next);
    },
  };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart harus di dalam CartProvider");
  return ctx;
}
