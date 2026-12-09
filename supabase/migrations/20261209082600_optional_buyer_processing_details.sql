-- Allow optional free-text processing details on buyer requests.
begin;

alter table public.buy_requests
  drop constraint if exists buy_requests_shape_check,
  drop constraint if exists buy_requests_shape_length_check;

alter table public.buy_requests
  add constraint buy_requests_shape_length_check check (char_length(shape) <= 200);

commit;
