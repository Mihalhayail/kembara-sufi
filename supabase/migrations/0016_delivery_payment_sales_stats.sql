create or replace function public.dashboard_sales_stats(p_period text, p_date date default null)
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
        count(*) filter (where status in ('accepted', 'preparing', 'ready')) as processing,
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
        count(*) filter (where status in ('accepted', 'preparing', 'ready')) as processing,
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
        count(*) filter (where o.status in ('accepted', 'preparing', 'ready')) as processing,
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
