revoke execute on function public.dashboard_stats() from public, anon, authenticated;
revoke execute on function public.dashboard_sales_stats(text, date) from public, anon, authenticated;
grant execute on function public.dashboard_sales_stats(text, date) to service_role;
