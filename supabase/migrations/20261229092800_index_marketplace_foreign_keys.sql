begin;

create index if not exists listings_user_id_idx
  on public.listings (user_id);
create index if not exists listings_reviewed_by_idx
  on public.listings (reviewed_by);
create index if not exists buy_requests_user_id_idx
  on public.buy_requests (user_id);
create index if not exists buy_requests_reviewed_by_idx
  on public.buy_requests (reviewed_by);

commit;
