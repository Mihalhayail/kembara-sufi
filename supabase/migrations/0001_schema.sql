-- Kembara Sufi: tabel, fungsi pemesanan, dan trigger.

create type public.order_type   as enum ('dine_in', 'takeaway', 'delivery');
create type public.order_status as enum ('pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled');
create type public.staff_role   as enum ('admin', 'cashier');

-- Admin & kasir. Akun login ada di auth.users (Supabase Auth).
create table public.staff (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  name       text not null,
  role       public.staff_role not null default 'cashier',
  created_at timestamptz not null default now()
);

create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  slug       text unique not null,
  name       text not null,
  kind       text not null check (kind in ('food', 'drink')),
  note       text,
  sort_order int not null default 0
);

create table public.menu_items (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid not null references public.categories(id),
  name         text not null check (length(trim(name)) > 0),
  description  text,
  image_url    text,
  is_available boolean not null default true,
  is_deleted   boolean not null default false,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now()
);

-- Semua harga ada di variasi. Menu tanpa pilihan punya satu variasi dengan nama kosong.
create table public.menu_variants (
  id           uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  name         text not null default '',
  price_egp    numeric(10,2) not null check (price_egp >= 0),
  price_idr    bigint not null check (price_idr >= 0),
  is_available boolean not null default true,
  sort_order   int not null default 0,
  unique (menu_item_id, name)
);

create table public.restaurant_tables (
  id         uuid primary key default gen_random_uuid(),
  code       text unique not null check (code ~ '^[A-Za-z0-9_-]{3,64}$'),
  label      text not null check (length(trim(label)) > 0),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.delivery_zones (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  -- null = mengikuti tarif aktual (mis. Uber), diisi kasir per pesanan
  fee_egp    numeric(10,2) check (fee_egp >= 0),
  fee_idr    bigint check (fee_idr >= 0),
  is_active  boolean not null default true,
  sort_order int not null default 0,
  check ((fee_egp is null) = (fee_idr is null))
);

create table public.settings (
  id              int primary key default 1 check (id = 1),
  restaurant_name text not null default 'Kembara Sufi',
  payment_info    text not null default '',
  egp_to_idr      numeric(12,2) not null default 350 check (egp_to_idr > 0)
);

create table public.order_counters (
  day     date primary key,
  last_no int not null
);

create table public.orders (
  id               uuid primary key default gen_random_uuid(),
  order_number     text unique not null,
  public_token     uuid unique not null default gen_random_uuid(),
  client_ref       uuid unique not null,
  type             public.order_type not null,
  status           public.order_status not null default 'pending',
  table_id         uuid references public.restaurant_tables(id) on delete set null,
  table_label      text,
  customer_name    text,
  customer_phone   text,
  delivery_address text,
  delivery_zone    text,
  delivery_fee_egp numeric(10,2),
  delivery_fee_idr bigint,
  note             text,
  subtotal_egp     numeric(12,2) not null,
  subtotal_idr     bigint not null,
  total_egp        numeric(12,2) not null,
  total_idr        bigint not null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index orders_created_at_idx on public.orders (created_at desc);
create index orders_status_idx on public.orders (status);

-- Nama & harga disalin saat transaksi, jadi riwayat tidak ikut berubah.
create table public.order_items (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders(id) on delete cascade,
  variant_id     uuid references public.menu_variants(id) on delete set null,
  item_name      text not null,
  variant_name   text not null default '',
  unit_price_egp numeric(10,2) not null,
  unit_price_idr bigint not null,
  quantity       int not null check (quantity between 1 and 99),
  note           text
);
create index order_items_order_idx on public.order_items (order_id);

create table public.print_logs (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete set null default auth.uid(),
  paper      text not null check (paper in ('48mm', '80mm')),
  method     text not null default 'browser',
  created_at timestamptz not null default now()
);

-- Alur status yang diizinkan.
create function public.check_order_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status and not (
       (old.status = 'pending'   and new.status in ('accepted', 'cancelled'))
    or (old.status = 'accepted'  and new.status in ('preparing', 'cancelled'))
    or (old.status = 'preparing' and new.status in ('ready', 'cancelled'))
    or (old.status = 'ready'     and new.status in ('completed', 'cancelled'))
  ) then
    raise exception 'INVALID_STATUS_CHANGE';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger orders_status_guard before update on public.orders
for each row execute function public.check_order_status();

-- Membuat pesanan secara atomik. Harga SELALU diambil dari database.
-- Hanya boleh dipanggil oleh server (service_role).
create function public.create_order(p jsonb) returns jsonb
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
begin
  -- Klik dua kali / retry jaringan mengembalikan pesanan yang sama.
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

  -- Total yang dilihat pelanggan harus sama dengan total yang akan disimpan.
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
    delivery_fee_egp, delivery_fee_idr, note,
    subtotal_egp, subtotal_idr, total_egp, total_idr)
  values (
    v_id, 'KS-' || to_char(v_day, 'YYYYMMDD') || '-' || lpad(v_no::text, greatest(3, length(v_no::text)), '0'),
    v_ref, v_type, v_table.id, v_table.label,
    v_name, v_phone,
    case when v_type = 'delivery' then v_address end, v_zone.name,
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
end $$;
