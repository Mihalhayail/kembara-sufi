import { Beef, Coffee, CupSoda, Drumstick, EggFried, GlassWater, Milk, Package, Salad, Soup, UtensilsCrossed, type LucideIcon } from "lucide-react";

const icons: Record<string, LucideIcon> = {
  "ayam-ikan": Drumstick, "nasi-goreng": EggFried, "mie-aceh": Soup, indomie: Soup, "sup-tomyam": Soup,
  "paket-hemat": Package, extras: Beef, "lain-lain": Salad, coffee: Coffee, susu: Milk, tea: GlassWater, "juice-drinks": CupSoda,
};

/** Foto menu, atau placeholder berbeda per menu sampai admin meng-upload foto. */
export default function MenuImage({ url, name, slug }: { url: string | null; name: string; slug?: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={name} loading="lazy" className="aspect-[4/3] w-full object-cover" />;
  }
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = 28 + (h % 32);
  const Icon = icons[slug ?? ""] ?? UtensilsCrossed;
  return (
    <div role="img" aria-label={name} className="relative grid aspect-[4/3] w-full place-items-center overflow-hidden"
      style={{ background: `linear-gradient(${h % 360}deg, hsl(${hue} 62% 95%), hsl(${hue + 8} 58% 86%))` }}>
      <span className="absolute -bottom-5 -right-1 font-display text-8xl text-black/[0.04]">{name[0]}</span>
      <Icon size={40} strokeWidth={1.25} className="text-gold-dark" />
    </div>
  );
}
