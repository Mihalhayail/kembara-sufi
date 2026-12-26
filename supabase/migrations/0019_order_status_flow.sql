begin;

drop trigger if exists orders_status_guard on public.orders;
drop trigger if exists orders_completion_audit on public.orders;
drop function if exists public.check_order_status();
drop function if exists public.dashboard_stats();
drop function if exists public.dashboard_sales_stats(text, date);

drop policy if exists "admin: hapus riwayat pesanan" on public.orders;
drop policy if exists "staff: hapus riwayat pesanan" on public.orders;

update public.orders
set status = 'accepted'
where status::text = 'preparing';

alter table public.orders alter column status drop default;
alter type public.order_status rename to order_status_old;
create type public.order_status as enum ('pending', 'accepted', 'ready', 'completed', 'cancelled');

alter table public.orders
  alter column status type public.order_status
  using status::text::public.order_status;
alter table public.orders alter column status set default 'pending'::public.order_status;
drop type public.order_status_old;

create function public.check_order_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status and not (
       (old.status = 'pending'  and new.status in ('accepted', 'cancelled'))
    or (old.status = 'accepted' and new.status in ('ready', 'cancelled'))
    or (old.status = 'ready'    and new.status in ('completed', 'cancelled'))
  ) then
    raise exception 'INVALID_STATUS_CHANGE';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger orders_status_guard before update on public.orders
for each row execute function public.check_order_status();

create trigger orders_completion_audit
  before update of status on public.orders
  for each row execute function public.capture_order_completion_actor();

create policy "staff: hapus riwayat pesanan" on public.orders for delete to authenticated
  using (public.is_staff() and status in ('completed', 'cancelled'));

create function public.dashboard_stats() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'today',      count(*) filter (where today),
    'pending',    count(*) filter (where status = 'pending'),
    'processing', count(*) filter (where status in ('accepted', 'ready')),
    'completed',  count(*) filter (where today and status = 'completed'),
    'sales_egp',  coalesce(sum(total_egp) filter (where today and status = 'completed'), 0),
    'sales_idr',  coalesce(sum(total_idr) filter (where today and status = 'completed'), 0))
  from (select *, (created_at at time zone 'Africa/Cairo')::date = (now() at time zone 'Africa/Cairo')::date as today
        from public.orders) o
$$;

create function public.dashboard_sales_stats(p_period text, p_date date default null)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Africa/Cairo')::date;
  v_start date;
  v_end date;
begin
  if p_period = 'today' then
    v_start := v_today;
    v_end := v_today + 1;
  elsif p_period = 'yesterday' then
    v_start := v_today - 1;
    v_end := v_today;
  elsif p_period = 'date' then
    if p_date is null then raise exception 'DATE_REQUIRED'; end if;
    v_start := p_date;
    v_end := p_date + 1;
  elsif p_period = 'week' then
    v_start := date_trunc('week', v_today::timestamp)::date;
    v_end := v_start + 7;
  elsif p_period = 'month' then
    v_start := date_trunc('month', v_today::timestamp)::date;
    v_end := (v_start + interval '1 month')::date;
  elsif p_period = 'all' then
    v_start := null;
    v_end := null;
  else
    raise exception 'INVALID_PERIOD';
  end if;

  return (
    with filtered as (
      select o.type, o.status, o.created_at, o.total_egp, o.total_idr, o.delivery_zone, o.payment_method
      from public.orders o
      where (v_start is null or o.created_at >= (v_start::timestamp at time zone 'Africa/Cairo'))
        and (v_end is null or o.created_at < (v_end::timestamp at time zone 'Africa/Cairo'))
    ),
    totals as (
      select
        count(*) as total_orders,
        count(*) filter (where status = 'pending') as pending,
        count(*) filter (where status in ('accepted', 'ready')) as processing,
        count(*) filter (where status = 'completed') as completed,
        coalesce(sum(total_egp) filter (where status = 'completed'), 0) as sales_egp,
        coalesce(sum(total_idr) filter (where status = 'completed'), 0) as sales_idr
      from filtered
    ),
    by_type as (
      select
        type,
        count(*) as total_orders,
        count(*) filter (where status = 'pending') as pending,
        count(*) filter (where status in ('accepted', 'ready')) as processing,
        count(*) filter (where status = 'completed') as completed,
        coalesce(sum(total_egp) filter (where status = 'completed'), 0) as sales_egp,
        coalesce(sum(total_idr) filter (where status = 'completed'), 0) as sales_idr
      from filtered
      group by type
    ),
    history_names as (
      select distinct nullif(btrim(o.delivery_zone), '') as name
      from public.orders o
      where o.type = 'delivery'
    ),
    delivery_history as (
      select
        nullif(btrim(o.delivery_zone), '') as name,
        count(*) as total_orders,
        count(*) filter (where o.status = 'pending') as pending,
        count(*) filter (where o.status in ('accepted', 'ready')) as processing,
        count(*) filter (where o.status = 'completed') as completed,
        coalesce(sum(o.total_egp) filter (where o.status = 'completed'), 0) as sales_egp,
        coalesce(sum(o.total_idr) filter (where o.status = 'completed'), 0) as sales_idr,
        coalesce(sum(o.total_egp) filter (where o.status = 'completed' and o.payment_method = 'cash'), 0) as sales_cash_egp,
        coalesce(sum(o.total_idr) filter (where o.status = 'completed' and o.payment_method = 'cash'), 0) as sales_cash_idr,
        coalesce(sum(o.total_egp) filter (where o.status = 'completed' and o.payment_method = 'transfer'), 0) as sales_transfer_egp,
        coalesce(sum(o.total_idr) filter (where o.status = 'completed' and o.payment_method = 'transfer'), 0) as sales_transfer_idr
      from filtered o
      where o.type = 'delivery'
      group by nullif(btrim(o.delivery_zone), '')
    ),
    visible_zones as (
      select
        z.id,
        z.name,
        z.fee_egp,
        z.fee_idr,
        z.is_active,
        count(*) over (partition by z.name) as same_name_count
      from public.delivery_zones z
    ),
    delivery_destinations as (
      select
        'zone:' || z.id::text as key,
        z.name,
        true as is_current,
        z.is_active,
        z.fee_egp,
        z.fee_idr,
        coalesce(h.total_orders, 0) as total_orders,
        coalesce(h.pending, 0) as pending,
        coalesce(h.processing, 0) as processing,
        coalesce(h.completed, 0) as completed,
        coalesce(h.sales_egp, 0) as sales_egp,
        coalesce(h.sales_idr, 0) as sales_idr,
        coalesce(h.sales_cash_egp, 0) as sales_cash_egp,
        coalesce(h.sales_cash_idr, 0) as sales_cash_idr,
        coalesce(h.sales_transfer_egp, 0) as sales_transfer_egp,
        coalesce(h.sales_transfer_idr, 0) as sales_transfer_idr
      from visible_zones z
      left join delivery_history h on z.same_name_count = 1 and h.name = z.name
      union all
      select
        case when n.name is null then 'history:unknown'
          else 'history:' || encode(convert_to(n.name, 'UTF8'), 'hex') end as key,
        coalesce(n.name, 'Tujuan tidak tercatat') as name,
        false as is_current,
        null::boolean as is_active,
        null::numeric as fee_egp,
        null::bigint as fee_idr,
        coalesce(h.total_orders, 0) as total_orders,
        coalesce(h.pending, 0) as pending,
        coalesce(h.processing, 0) as processing,
        coalesce(h.completed, 0) as completed,
        coalesce(h.sales_egp, 0) as sales_egp,
        coalesce(h.sales_idr, 0) as sales_idr,
        coalesce(h.sales_cash_egp, 0) as sales_cash_egp,
        coalesce(h.sales_cash_idr, 0) as sales_cash_idr,
        coalesce(h.sales_transfer_egp, 0) as sales_transfer_egp,
        coalesce(h.sales_transfer_idr, 0) as sales_transfer_idr
      from history_names n
      left join delivery_history h on h.name is not distinct from n.name
      where not exists (
        select 1 from visible_zones z
        where z.same_name_count = 1 and z.name is not distinct from n.name
      )
    )
    select jsonb_build_object(
      'total_orders', totals.total_orders,
      'pending', totals.pending,
      'processing', totals.processing,
      'completed', totals.completed,
      'sales_egp', totals.sales_egp,
      'sales_idr', totals.sales_idr,
      'by_type', coalesce(
        (select jsonb_agg(jsonb_build_object(
          'type', category.type,
          'total_orders', category.total_orders,
          'pending', category.pending,
          'processing', category.processing,
          'completed', category.completed,
          'sales_egp', category.sales_egp,
          'sales_idr', category.sales_idr
        ) order by category.type) from by_type category),
        '[]'::jsonb
      ),
      'delivery_destinations', coalesce(
        (select jsonb_agg(jsonb_build_object(
          'key', destination.key,
          'name', destination.name,
          'is_current', destination.is_current,
          'is_active', destination.is_active,
          'fee_egp', destination.fee_egp,
          'fee_idr', destination.fee_idr,
          'total_orders', destination.total_orders,
          'pending', destination.pending,
          'processing', destination.processing,
          'completed', destination.completed,
          'sales_egp', destination.sales_egp,
          'sales_idr', destination.sales_idr,
          'sales_cash_egp', destination.sales_cash_egp,
          'sales_cash_idr', destination.sales_cash_idr,
          'sales_transfer_egp', destination.sales_transfer_egp,
          'sales_transfer_idr', destination.sales_transfer_idr
        ) order by destination.name, destination.is_current desc, destination.key)
        from delivery_destinations destination),
        '[]'::jsonb
      )
    )
    from totals
  );
end;
$$;

revoke execute on function public.dashboard_stats() from public, anon, authenticated;
revoke execute on function public.dashboard_sales_stats(text, date) from public, anon, authenticated;
grant execute on function public.dashboard_sales_stats(text, date) to service_role;

commit;
