alter table public.settings
  add column temporarily_closed boolean not null default false;
