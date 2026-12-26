export type OrderType = "dine_in" | "takeaway" | "delivery";
export type OrderStatus = "pending" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
export type StaffRole = "admin" | "cashier" | "driver";
export type DeliveryPaymentMethod = "cash" | "transfer";

export type Category = {
  id: string; slug: string; name: string; kind: "food" | "drink"; note: string | null; sort_order: number;
};
export type Variant = {
  id: string; name: string; price_egp: number; price_idr: number; is_available: boolean; sort_order: number;
};
export type MenuItem = {
  id: string; category_id: string; name: string; description: string | null; image_url: string | null;
  is_available: boolean; sort_order: number; menu_variants: Variant[];
};
export type Zone = {
  id: string; name: string; fee_egp: number | null; fee_idr: number | null; is_active: boolean; sort_order: number;
};
export type DeliveryStaffAssignment = {
  delivery_zone_id: string; staff_name: string | null; staff_phone: string | null; is_active: boolean;
};
export type Settings = {
  restaurant_name: string; payment_info: string; egp_to_idr: number;
  store_opens_at: string; store_closes_at: string;
  temporarily_closed: boolean;
  saturday_open: boolean;
};
export type TableRow = { id: string; code: string; label: string; is_active: boolean };

export type OrderItem = {
  id: string; item_name: string; variant_name: string;
  unit_price_egp: number; unit_price_idr: number; quantity: number; note: string | null;
};
export type Order = {
  id: string; order_number: string; type: OrderType; status: OrderStatus;
  table_id: string | null; table_label: string | null;
  completed_by: string | null; completed_by_name: string | null;
  completed_by_role: StaffRole | null; completed_at: string | null;
  payment_method: DeliveryPaymentMethod | null;
  customer_name: string | null; customer_phone: string | null; arrival_time: string | null;
  delivery_address: string | null; delivery_zone: string | null;
  delivery_staff_name: string | null; delivery_staff_phone: string | null;
  delivery_fee_egp: number | null; delivery_fee_idr: number | null; note: string | null;
  subtotal_egp: number; subtotal_idr: number; total_egp: number; total_idr: number;
  created_at: string; order_items: OrderItem[];
};
