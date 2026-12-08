alter table public.marketplace_private_offers
  add column if not exists decline_reason text,
  add column if not exists decline_explanation text,
  add column if not exists declined_at timestamptz;

notify pgrst, 'reload schema';
