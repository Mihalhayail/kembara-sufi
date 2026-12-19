"use client";
import Link from "next/link";
import { useState } from "react";
import { Coffee, Menu, ShoppingBag, UtensilsCrossed, X } from "lucide-react";
import { useCart } from "@/lib/cart";

export default function Header({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const { count } = useCart();
  return (
    <header className="sticky top-0 z-30 border-b border-neutral-100 bg-white">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-2">
        <button className="grid size-11 place-items-center" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
        <Link href="/menu" className="font-display text-xl tracking-wide">
          {name}<span className="text-gold">.</span>
        </Link>
        <Link href="/cart" className="relative grid size-11 place-items-center" aria-label={`Keranjang, ${count} item`}>
          <ShoppingBag size={22} />
          {count > 0 && (
            <span data-testid="cart-count" className="absolute right-0.5 top-0.5 min-w-5 rounded-full bg-gold px-1 text-center text-[11px] font-bold leading-5">{count}</span>
          )}
        </Link>
      </div>
      {open && (
        <nav className="absolute inset-x-0 border-b border-neutral-100 bg-white px-4 py-2 shadow-sm">
          <div className="mx-auto max-w-5xl">
            {[
              { href: "/menu?kind=food", label: "Makanan", Icon: UtensilsCrossed },
              { href: "/menu?kind=drink", label: "Minuman", Icon: Coffee },
            ].map(({ href, label, Icon }) => (
              <Link key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-12 items-center gap-3 font-medium">
                <Icon size={20} className="text-gold-dark" /> {label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
