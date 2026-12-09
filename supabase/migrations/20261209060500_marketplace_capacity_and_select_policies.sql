-- Apply after approval-workflow.sql, subscription-control.sql, and market-hours.sql.
-- Adds indexes for order-scoped work and removes overlapping SELECT policies
-- while preserving anonymous, owner, administrator, and market-hours access.

begin;

do $$
begin
  if to_regprocedure('private.is_market_open()') is null
    or to_regprocedure('private.is_website_account_active(uuid)') is null
    or to_regprocedure('private.is_admin()') is null then
    raise exception 'Apply the marketplace approval, subscription, and market-hours setup scripts first.';
  end if;
end;
$$;

create index if not exists marketplace_cart_items_listing_id_idx
  on public.marketplace_cart_items (listing_id);
create index if not exists marketplace_order_items_order_id_idx
  on public.marketplace_order_items (order_id);

drop policy if exists "Users can manage their listings" on public.listings;
drop policy if exists "Anyone can read active listings" on public.listings;
drop policy if exists "Public can read approved listings" on public.listings;
drop policy if exists "Owners can read their listings" on public.listings;
drop policy if exists "Admins can read all listings" on public.listings;
drop policy if exists "Authenticated users can read listings" on public.listings;

create policy "Public can read approved listings" on public.listings for select to anon
using (
  (select private.is_market_open())
  and status = 'approved'
  and is_active = true
  and (select private.is_website_account_active(website_user_id))
);
create policy "Authenticated users can read listings" on public.listings for select to authenticated
using (
  (select auth.uid()) = user_id
  or (select private.is_admin())
  or (
    (select private.is_market_open())
    and status = 'approved'
    and is_active = true
    and (select private.is_website_account_active(website_user_id))
  )
);

drop policy if exists "Users can manage their buy requests" on public.buy_requests;
drop policy if exists "Anyone can read active buy requests" on public.buy_requests;
drop policy if exists "Public can read approved buy requests" on public.buy_requests;
drop policy if exists "Owners can read their buy requests" on public.buy_requests;
drop policy if exists "Admins can read all buy requests" on public.buy_requests;
drop policy if exists "Authenticated users can read buy requests" on public.buy_requests;

create policy "Public can read approved buy requests" on public.buy_requests for select to anon
using (
  (select private.is_market_open())
  and status = 'approved'
  and is_active = true
  and (select private.is_website_account_active(website_user_id))
);
create policy "Authenticated users can read buy requests" on public.buy_requests for select to authenticated
using (
  (select auth.uid()) = user_id
  or (select private.is_admin())
  or (
    (select private.is_market_open())
    and status = 'approved'
    and is_active = true
    and (select private.is_website_account_active(website_user_id))
  )
);

commit;
