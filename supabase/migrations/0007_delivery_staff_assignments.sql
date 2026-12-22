create table public.delivery_staff_assignments (
  delivery_zone_id uuid primary key references public.delivery_zones(id) on delete cascade,
  staff_name text check (staff_name is null or length(trim(staff_name)) between 1 and 100),
  staff_phone text check (
    staff_phone is null or (
      staff_phone ~ '^[+]?[0-9 ()-]{7,30}$'
      and staff_phone ~ '[0-9]'
    )
  ),
  is_active boolean not null default true
);

alter table public.delivery_staff_assignments enable row level security;
revoke all on public.delivery_staff_assignments from anon, authenticated;
grant select, insert, update on public.delivery_staff_assignments to authenticated;
grant all on public.delivery_staff_assignments to service_role;

create policy "staff: baca semua tujuan delivery" on public.delivery_zones for select to authenticated
  using (public.is_staff());

create policy "staff: kelola petugas delivery" on public.delivery_staff_assignments for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

alter table public.orders
  add column delivery_staff_name text,
  add column delivery_staff_phone text;

create or replace function public.create_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_type    public.order_type := (p->>'type')::public.order_type;
  v_ref     uuid := (p->>'client_ref')::uuid;
  v_table   public.restaurant_tables;
  v_zone    public.delivery_zones;
  v_name    text := nullif(trim(p->>'customer_name'), '');
  v_phone   text := nullif(trim(p->>'customer_phone'), '');
  v_address text := nullif(trim(p->>'delivery_address'), '');
  v_order   public.orders;
  v_sub_egp numeric(12,2) := 0;
  v_sub_idr bigint := 0;
  v_line    jsonb;
  v_row     record;
  v_qty     int;
  v_day     date := (now() at time zone 'Africa/Cairo')::date;
  v_no      int;
  v_id      uuid := gen_random_uuid();
  v_lines   jsonb := '[]';
  v_delivery_staff_name text;
  v_delivery_staff_phone text;
begin
  perform pg_advisory_xact_lock(hashtextextended(v_ref::text, 0));
  select * into v_order from public.orders where client_ref = v_ref;
  if found then return jsonb_build_object('token', v_order.public_token); end if;

  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') not between 1 and 100 then
    raise exception 'EMPTY_CART';
  end if;

  if v_type = 'dine_in' then
    select * into v_table from public.restaurant_tables
      where code = p->>'table_code' and is_active;
    if not found then raise exception 'INVALID_TABLE'; end if;
  elsif v_type = 'takeaway' then
    if v_name is null then raise exception 'NAME_REQUIRED'; end if;
  else
    if v_name is null or v_phone is null or v_address is null then
      raise exception 'DELIVERY_FIELDS_REQUIRED';
    end if;
    select * into v_zone from public.delivery_zones
      where id = (p->>'zone_id')::uuid and is_active;
    if not found then raise exception 'INVALID_ZONE'; end if;
    select a.staff_name, a.staff_phone
      into v_delivery_staff_name, v_delivery_staff_phone
      from public.delivery_staff_assignments a
      where a.delivery_zone_id = v_zone.id and a.is_active;
  end if;

  for v_line in select * from jsonb_array_elements(p->'items') loop
    v_qty := (v_line->>'quantity')::int;
    if v_qty is null or v_qty not between 1 and 99 then raise exception 'INVALID_QUANTITY'; end if;
    select v.id, v.name as variant_name, v.price_egp, v.price_idr, m.name as item_name
      into v_row
      from public.menu_variants v join public.menu_items m on m.id = v.menu_item_id
      where v.id = (v_line->>'variant_id')::uuid
        and v.is_available and m.is_available and not m.is_deleted;
    if not found then raise exception 'ITEM_UNAVAILABLE'; end if;
    v_sub_egp := v_sub_egp + v_row.price_egp * v_qty;
    v_sub_idr := v_sub_idr + v_row.price_idr * v_qty;
    v_lines := v_lines || jsonb_build_object(
      'variant_id', v_row.id, 'item_name', v_row.item_name, 'variant_name', v_row.variant_name,
      'egp', v_row.price_egp, 'idr', v_row.price_idr, 'qty', v_qty,
      'note', nullif(trim(v_line->>'note'), ''));
  end loop;

  if v_sub_egp + coalesce(v_zone.fee_egp, 0) <> (p->>'expected_total_egp')::numeric
     or v_sub_idr + coalesce(v_zone.fee_idr, 0) <> (p->>'expected_total_idr')::bigint then
    raise exception 'PRICE_CHANGED';
  end if;

  insert into public.order_counters as c (day, last_no) values (v_day, 1)
    on conflict (day) do update set last_no = c.last_no + 1
    returning last_no into v_no;

  insert into public.orders (
    id, order_number, client_ref, type, table_id, table_label,
    customer_name, customer_phone, delivery_address, delivery_zone,
    delivery_staff_name, delivery_staff_phone,
    delivery_fee_egp, delivery_fee_idr, note,
    subtotal_egp, subtotal_idr, total_egp, total_idr)
  values (
    v_id, 'KS-' || to_char(v_day, 'YYYYMMDD') || '-' || lpad(v_no::text, greatest(3, length(v_no::text)), '0'),
    v_ref, v_type, v_table.id, v_table.label,
    v_name, v_phone,
    case when v_type = 'delivery' then v_address end, v_zone.name,
    v_delivery_staff_name, v_delivery_staff_phone,
    v_zone.fee_egp, v_zone.fee_idr, nullif(trim(p->>'note'), ''),
    v_sub_egp, v_sub_idr,
    v_sub_egp + coalesce(v_zone.fee_egp, 0), v_sub_idr + coalesce(v_zone.fee_idr, 0))
  returning * into v_order;

  insert into public.order_items
    (order_id, variant_id, item_name, variant_name, unit_price_egp, unit_price_idr, quantity, note)
  select v_id, (l->>'variant_id')::uuid, l->>'item_name', l->>'variant_name',
         (l->>'egp')::numeric, (l->>'idr')::bigint, (l->>'qty')::int, l->>'note'
  from jsonb_array_elements(v_lines) l;

  return jsonb_build_object('token', v_order.public_token);
end;
$$;

revoke execute on function public.create_order(jsonb) from public, anon, authenticated;
grant execute on function public.create_order(jsonb) to service_role;
