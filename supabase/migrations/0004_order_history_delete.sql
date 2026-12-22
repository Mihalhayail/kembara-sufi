grant delete on public.orders to authenticated;

create policy "admin: hapus riwayat pesanan" on public.orders for delete to authenticated
  using (public.is_admin() and status in ('completed', 'cancelled'));
