alter table public.user_settings
  add column pro_interest_at timestamptz;

comment on column public.user_settings.pro_interest_at is
  'When the member asked, on the plans page, to be told once Pro is on sale. Used for that one email.';
