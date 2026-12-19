import type { OrderStatus, OrderType } from "./types";

export const egp = (n: number) => `EGP ${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
export const idr = (n: number) => `IDR ${Number(n).toLocaleString("id-ID")}`;

export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo",
  }).format(new Date(iso));

export const typeLabel: Record<OrderType, string> = {
  dine_in: "Dine-in", takeaway: "Takeaway", delivery: "Delivery",
};
export const statusLabel: Record<OrderStatus, string> = {
  pending: "Pending", accepted: "Accepted", preparing: "Preparing",
  ready: "Ready", completed: "Completed", cancelled: "Cancelled",
};
