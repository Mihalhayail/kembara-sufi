drop policy if exists "admin: kelola kategori" on public.categories;
create policy "staff: kelola kategori" on public.categories for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists "admin: kelola menu" on public.menu_items;
create policy "staff: kelola menu" on public.menu_items for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists "admin: kelola variasi" on public.menu_variants;
create policy "staff: kelola variasi" on public.menu_variants for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists "publik: baca zona" on public.delivery_zones;
create policy "publik dan staf: baca zona" on public.delivery_zones for select to anon, authenticated
  using (is_active or public.is_staff());
drop policy if exists "admin: kelola zona" on public.delivery_zones;
create policy "staff: kelola zona" on public.delivery_zones for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists "admin: kelola meja" on public.restaurant_tables;
create policy "staff: kelola meja" on public.restaurant_tables for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists "admin: ubah pengaturan" on public.settings;
create policy "staff: ubah pengaturan" on public.settings for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists "admin: hapus riwayat pesanan" on public.orders;
create policy "staff: hapus riwayat pesanan" on public.orders for delete to authenticated
  using (public.is_staff() and status in ('completed', 'cancelled'));

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "admin: upload foto menu" on storage.objects';
    execute 'drop policy if exists "admin: ubah foto menu" on storage.objects';
    execute 'drop policy if exists "admin: hapus foto menu" on storage.objects';
    execute 'drop policy if exists "admin: lihat foto menu" on storage.objects';
    execute 'create policy "staff: upload foto menu" on storage.objects for insert to authenticated
      with check (bucket_id = ''menu-images'' and public.is_staff())';
    execute 'create policy "staff: ubah foto menu" on storage.objects for update to authenticated
      using (bucket_id = ''menu-images'' and public.is_staff())
      with check (bucket_id = ''menu-images'' and public.is_staff())';
    execute 'create policy "staff: hapus foto menu" on storage.objects for delete to authenticated
      using (bucket_id = ''menu-images'' and public.is_staff())';
    execute 'create policy "staff: lihat foto menu" on storage.objects for select to authenticated
      using (bucket_id = ''menu-images'' and public.is_staff())';
  end if;
end $$;
