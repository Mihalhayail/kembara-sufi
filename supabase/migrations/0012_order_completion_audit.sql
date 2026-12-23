alter table public.orders
  add column completed_by uuid references auth.users(id) on delete set null,
  add column completed_by_name text,
  add column completed_by_role public.staff_role,
  add column completed_at timestamptz;

create function public.capture_order_completion_actor() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_name text;
  v_role public.staff_role;
begin
  if new.status = 'completed' and old.status is distinct from new.status then
    if v_actor is null then raise exception 'COMPLETION_ACTOR_REQUIRED'; end if;

    select s.name, s.role into v_name, v_role
      from public.staff s where s.user_id = v_actor;
    if not found then raise exception 'COMPLETION_ACTOR_NOT_STAFF'; end if;

    new.completed_by := v_actor;
    new.completed_by_name := v_name;
    new.completed_by_role := v_role;
    new.completed_at := now();
  end if;
  return new;
end;
$$;

create trigger orders_completion_audit
  before update of status on public.orders
  for each row execute function public.capture_order_completion_actor();
