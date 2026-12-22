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
      select o.type, o.status, o.created_at, o.total_egp, o.total_idr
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
      )
    )
    from totals
  );
end;
$$;

revoke execute on function public.dashboard_sales_stats(text, date) from public, anon;
grant execute on function public.dashboard_sales_stats(text, date) to authenticated;
