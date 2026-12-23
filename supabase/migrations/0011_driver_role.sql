alter type public.staff_role add value if not exists 'driver';

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (
  select 1 from public.staff
  where user_id = auth.uid() and role::text in ('admin', 'cashier')
) $$;

create function public.is_driver() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (
  select 1 from public.staff
  where user_id = auth.uid() and role::text = 'driver'
) $$;

grant execute on function public.is_staff(), public.is_driver() to anon, authenticated;

create policy "driver: baca pesanan delivery" on public.orders
  for select to authenticated using (public.is_driver() and type = 'delivery');

create policy "driver: ubah status pesanan delivery" on public.orders
  for update to authenticated
  using (public.is_driver() and type = 'delivery')
  with check (public.is_driver() and type = 'delivery');

create policy "driver: baca item pesanan delivery" on public.order_items
  for select to authenticated using (
    public.is_driver() and exists (
      select 1 from public.orders o
      where o.id = order_id and o.type = 'delivery'
    )
  );

create policy "driver: baca zona delivery" on public.delivery_zones
  for select to authenticated using (public.is_driver());

create policy "driver: baca petugas delivery" on public.delivery_staff_assignments
  for select to authenticated using (public.is_driver());
