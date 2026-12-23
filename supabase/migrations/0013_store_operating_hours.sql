alter table public.settings
  add column store_opens_at time not null default '11:00',
  add column store_closes_at time not null default '19:30',
  add constraint settings_store_hours_differ
    check (store_opens_at <> store_closes_at);
