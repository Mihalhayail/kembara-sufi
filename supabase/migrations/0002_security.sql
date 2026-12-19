-- Row Level Security, hak akses, storage, dan realtime.

create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.staff where user_id = auth.uid() and role = 'admin') $$;

alter table public.staff             enable row level security;
alter table public.categories        enable row level security;
alter table public.menu_items        enable row level security;
alter table public.menu_variants     enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.delivery_zones    enable row level security;
alter table public.settings          enable row level security;
alter table public.order_counters    enable row level security;
alter table public.orders            enable row level security;
alter table public.order_items       enable row level security;
alter table public.print_logs        enable row level security;

revoke all on public.staff, public.categories, public.menu_items, public.menu_variants,
  public.restaurant_tables, public.delivery_zones, public.settings, public.order_counters,
  public.orders, public.order_items, public.print_logs from anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;

grant select on public.categories, public.menu_items, public.menu_variants,
  public.delivery_zones, public.settings to anon, authenticated;
grant insert, update, delete on public.categories, public.menu_items, public.menu_variants,
  public.delivery_zones, public.restaurant_tables to authenticated;
grant update on public.settings to authenticated;
grant select on public.restaurant_tables, public.staff, public.orders, public.order_items,
  public.print_logs to authenticated;
-- Staf hanya boleh mengubah status & ongkir, bukan isi atau harga pesanan.
grant update (status) on public.orders to authenticated;
grant insert (order_id, paper, method) on public.print_logs to authenticated;

create policy "staff: baca diri sendiri" on public.staff for select to authenticated
  using (user_id = auth.uid());

create policy "publik: baca kategori" on public.categories for select to anon, authenticated using (true);
create policy "admin: kelola kategori" on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "publik: baca menu" on public.menu_items for select to anon, authenticated using (not is_deleted);
create policy "admin: kelola menu" on public.menu_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "publik: baca variasi" on public.menu_variants for select to anon, authenticated using (true);
create policy "admin: kelola variasi" on public.menu_variants for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "publik: baca zona" on public.delivery_zones for select to anon, authenticated using (is_active or public.is_admin());
create policy "admin: kelola zona" on public.delivery_zones for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "publik: baca pengaturan" on public.settings for select to anon, authenticated using (true);
create policy "admin: ubah pengaturan" on public.settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "staff: baca meja" on public.restaurant_tables for select to authenticated using (public.is_staff());
create policy "admin: kelola meja" on public.restaurant_tables for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "staff: baca pesanan" on public.orders for select to authenticated using (public.is_staff());
create policy "staff: ubah pesanan" on public.orders for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "staff: baca detail pesanan" on public.order_items for select to authenticated using (public.is_staff());

create policy "staff: baca log cetak" on public.print_logs for select to authenticated using (public.is_staff());
create policy "staff: tambah log cetak" on public.print_logs for insert to authenticated with check (public.is_staff());

revoke execute on function public.create_order(jsonb) from public, anon, authenticated;
grant  execute on function public.create_order(jsonb) to service_role;
grant  execute on function public.is_staff(), public.is_admin() to anon, authenticated;

-- Ongkir aktual (Uber) diisi kasir; total dihitung ulang di database.
create function public.set_delivery_fee(p_order uuid, p_egp numeric, p_idr bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'NOT_STAFF'; end if;
  if p_egp is null or p_idr is null or p_egp < 0 or p_idr < 0 then raise exception 'INVALID_FEE'; end if;
  update public.orders
     set delivery_fee_egp = p_egp, delivery_fee_idr = p_idr,
         total_egp = subtotal_egp + p_egp, total_idr = subtotal_idr + p_idr
   where id = p_order and type = 'delivery' and status not in ('completed', 'cancelled');
  if not found then raise exception 'ORDER_NOT_EDITABLE'; end if;
end $$;
revoke execute on function public.set_delivery_fee(uuid, numeric, bigint) from public, anon;
grant  execute on function public.set_delivery_fee(uuid, numeric, bigint) to authenticated;

-- Ringkasan hari ini (zona waktu Kairo).
create function public.dashboard_stats() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'today',      count(*) filter (where today),
    'pending',    count(*) filter (where status = 'pending'),
    'processing', count(*) filter (where status in ('accepted', 'preparing', 'ready')),
    'completed',  count(*) filter (where today and status = 'completed'),
    'sales_egp',  coalesce(sum(total_egp) filter (where today and status = 'completed'), 0),
    'sales_idr',  coalesce(sum(total_idr) filter (where today and status = 'completed'), 0))
  from (select *, (created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date as today
        from public.orders) o
$$;
revoke execute on function public.dashboard_stats() from public, anon;
grant  execute on function public.dashboard_stats() to authenticated;

-- Storage untuk foto menu (dilewati jika schema storage tidak ada, mis. Postgres polos).
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('menu-images', 'menu-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    execute $p$create policy "admin: upload foto menu" on storage.objects for insert to authenticated
      with check (bucket_id = 'menu-images' and public.is_admin())$p$;
    execute $p$create policy "admin: ubah foto menu" on storage.objects for update to authenticated
      using (bucket_id = 'menu-images' and public.is_admin())$p$;
    execute $p$create policy "admin: hapus foto menu" on storage.objects for delete to authenticated
      using (bucket_id = 'menu-images' and public.is_admin())$p$;
    execute $p$create policy "admin: lihat foto menu" on storage.objects for select to authenticated
      using (bucket_id = 'menu-images' and public.is_admin())$p$;
  end if;
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
