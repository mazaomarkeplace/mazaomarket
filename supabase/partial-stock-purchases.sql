begin;

create or replace function private.convert_marketplace_weight(
  p_weight numeric,
  p_from_unit text,
  p_to_unit text
)
returns numeric
language sql
immutable
strict
set search_path = ''
as $convert_marketplace_weight$
  select p_weight
    * case p_from_unit when 'kg' then 1 when 'tons' then 1000 else null end
    / case p_to_unit when 'kg' then 1 when 'tons' then 1000 else null end;
$convert_marketplace_weight$;

alter table public.listings
  add column if not exists available_weight numeric,
  add column if not exists minimum_purchase_weight numeric,
  add column if not exists minimum_purchase_unit text,
  add column if not exists estimated_delivery_days smallint not null default 3,
  add column if not exists other_details text;

alter table public.listings
  drop constraint if exists listings_estimated_delivery_days_check;
alter table public.listings
  add constraint listings_estimated_delivery_days_check
  check (estimated_delivery_days in (1, 2, 3));

create table if not exists private.marketplace_partial_stock_backfill (
  id boolean primary key default true check (id),
  applied_at timestamptz not null default now()
);

do $backfill_marketplace_partial_stock$
begin
  if not exists (select 1 from private.marketplace_partial_stock_backfill where id = true) then
    update public.listings
    set seller_price = round(seller_price / weight, case when currency = 'TZS' then 0 else 2 end),
        price = round(price / weight, case when currency = 'TZS' then 0 else 2 end),
        platform_fee_amount = round(price / weight, case when currency = 'TZS' then 0 else 2 end)
          - round(seller_price / weight, case when currency = 'TZS' then 0 else 2 end)
    where weight > 0;

    insert into private.marketplace_partial_stock_backfill (id) values (true);
  end if;
end;
$backfill_marketplace_partial_stock$;

update public.listings
set available_weight = weight
where available_weight is null;

update public.listings
set minimum_purchase_weight = least(weight, 1)
where minimum_purchase_weight is null;

update public.listings
set minimum_purchase_unit = unit
where minimum_purchase_unit is null;

alter table public.listings
  alter column available_weight set not null,
  alter column minimum_purchase_weight set not null,
  alter column minimum_purchase_unit set not null;

alter table public.listings
  drop constraint if exists listings_available_weight_check,
  drop constraint if exists listings_minimum_purchase_weight_check,
  drop constraint if exists listings_minimum_purchase_unit_check;

alter table public.listings
  add constraint listings_available_weight_check
    check (available_weight >= 0 and available_weight <= weight),
  add constraint listings_minimum_purchase_weight_check
    check (
      minimum_purchase_weight > 0
      and minimum_purchase_weight
        * case minimum_purchase_unit when 'kg' then 1 when 'tons' then 1000 else null end
        <= weight * case unit when 'kg' then 1 when 'tons' then 1000 else null end
    ),
  add constraint listings_minimum_purchase_unit_check
    check (minimum_purchase_unit in ('kg', 'tons'));

alter table public.marketplace_cart_items
  add column if not exists quantity numeric,
  add column if not exists updated_at timestamptz;

update public.marketplace_cart_items
set updated_at = created_at
where updated_at is null;

alter table public.marketplace_cart_items
  alter column updated_at set default now(),
  alter column updated_at set not null;

create index if not exists marketplace_cart_items_updated_at_idx
  on public.marketplace_cart_items (updated_at);

update public.marketplace_cart_items as cart
set quantity = least(
  listing.available_weight,
  private.convert_marketplace_weight(
    listing.minimum_purchase_weight,
    listing.minimum_purchase_unit,
    listing.unit
  )
)
from public.listings as listing
where listing.id = cart.listing_id
  and cart.quantity is null;

update public.marketplace_cart_items
set quantity = 1
where quantity is null;

alter table public.marketplace_cart_items
  alter column quantity drop default,
  alter column quantity set not null;

alter table public.marketplace_cart_items
  drop constraint if exists marketplace_cart_items_quantity_check;

alter table public.marketplace_cart_items
  add constraint marketplace_cart_items_quantity_check check (quantity > 0);

alter table public.marketplace_orders
  add column if not exists payment_rejection_reason text,
  add column if not exists payment_rejected_by uuid references public.profiles (id) on delete set null,
  add column if not exists payment_stock_conflict boolean not null default false,
  add column if not exists payment_stock_conflict_resolution text,
  add column if not exists payment_stock_conflict_note text,
  add column if not exists payment_stock_conflict_resolved_at timestamptz,
  add column if not exists payment_stock_conflict_resolved_by uuid references public.profiles (id) on delete set null,
  add column if not exists buyer_payment_verified_email_claimed_at timestamptz;

alter table public.marketplace_order_items
  add column if not exists dispatch_email_claimed_at timestamptz,
  add column if not exists buyer_shipped_email_claimed_at timestamptz,
  add column if not exists buyer_delivered_email_claimed_at timestamptz,
  add column if not exists payout_due_email_claimed_at timestamptz;

alter table public.marketplace_orders
  drop constraint if exists marketplace_orders_payment_stock_conflict_resolution_check;
alter table public.marketplace_orders
  add constraint marketplace_orders_payment_stock_conflict_resolution_check
    check (payment_stock_conflict_resolution is null or payment_stock_conflict_resolution in ('refund_due', 'payment_not_received'));

alter table public.marketplace_order_items
  add column if not exists minimum_purchase_weight numeric,
  add column if not exists inventory_state text,
  add column if not exists reserved_quantity numeric not null default 0,
  add column if not exists inventory_restored_at timestamptz;

update public.marketplace_order_items
set inventory_state = case when listing_id is null then 'none' else 'legacy' end
where inventory_state is null;

alter table public.marketplace_order_items
  alter column inventory_state set default 'none',
  alter column inventory_state set not null;

alter table public.marketplace_order_items
  drop constraint if exists marketplace_order_items_inventory_state_check;
alter table public.marketplace_order_items
  drop constraint if exists marketplace_order_items_reserved_quantity_check;

alter table public.marketplace_order_items
  add constraint marketplace_order_items_inventory_state_check
    check (inventory_state in ('legacy', 'none', 'not_reserved', 'reserved', 'committed', 'restored', 'stock_conflict')),
  add constraint marketplace_order_items_reserved_quantity_check
    check (reserved_quantity >= 0);

create or replace function private.reserve_marketplace_order_stock(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $reserve_marketplace_order_stock$
declare
  order_payment_status text;
begin
  select payment_status
  into order_payment_status
  from public.marketplace_orders
  where id = p_order_id
  for update;

  if not found or order_payment_status <> 'awaiting_payment' then
    return;
  end if;

  perform listing.id
  from public.marketplace_order_items as item
  join public.listings as listing on listing.id = item.listing_id
  where item.order_id = p_order_id
    and item.status = 'awaiting_payment'
    and item.inventory_state = 'not_reserved'
  order by listing.id
  for update of listing;

  if exists (
    select 1
    from public.marketplace_order_items as item
    left join public.listings as listing on listing.id = item.listing_id
    where item.order_id = p_order_id
      and item.status = 'awaiting_payment'
      and item.inventory_state = 'not_reserved'
      and (
        item.listing_id is null
        or listing.id is null
        or listing.status is distinct from 'approved'
        or listing.is_active is distinct from true
        or listing.marketplace_state is distinct from 'available'
        or listing.website_user_id is null
        or not private.is_website_account_active(listing.website_user_id)
        or item.weight > listing.available_weight
        or (
          item.weight < least(coalesce(
            item.minimum_purchase_weight,
            private.convert_marketplace_weight(listing.minimum_purchase_weight, listing.minimum_purchase_unit, listing.unit)
          ), listing.available_weight)
          and item.weight <> listing.available_weight
        )
      )
  ) or exists (
    select 1
    from public.marketplace_order_items as item
    join public.listings as listing on listing.id = item.listing_id
    where item.order_id = p_order_id
      and item.status = 'awaiting_payment'
      and item.inventory_state = 'not_reserved'
    group by listing.id, listing.available_weight
    having sum(item.weight) > listing.available_weight
  ) then
    raise exception 'A cart item no longer has the selected quantity available. The order was not reserved.'
      using errcode = '22023';
  end if;

  update public.listings as listing
  set available_weight = listing.available_weight - reservation.quantity,
      marketplace_state = case
        when listing.available_weight - reservation.quantity = 0 then 'reserved'
        else 'available'
      end,
      is_active = true
  from (
    select item.listing_id, sum(item.weight) as quantity
    from public.marketplace_order_items as item
    where item.order_id = p_order_id
      and item.status = 'awaiting_payment'
      and item.inventory_state = 'not_reserved'
    group by item.listing_id
  ) as reservation
  where listing.id = reservation.listing_id;

  update public.marketplace_order_items as item
  set inventory_state = 'reserved',
      reserved_quantity = item.weight,
      inventory_restored_at = null
  where item.order_id = p_order_id
    and item.status = 'awaiting_payment'
    and item.inventory_state = 'not_reserved';
end;
$reserve_marketplace_order_stock$;

revoke all on function private.reserve_marketplace_order_stock(uuid) from public, anon, authenticated;

create or replace function private.reserve_marketplace_order_stock_for_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $reserve_marketplace_order_stock_for_item$
declare
  order_payment_status text;
begin
  select payment_status
  into order_payment_status
  from public.marketplace_orders
  where id = new.order_id;

  if order_payment_status = 'awaiting_payment' then
    perform private.reserve_marketplace_order_stock(new.order_id);
  end if;

  return new;
end;
$reserve_marketplace_order_stock_for_item$;

revoke all on function private.reserve_marketplace_order_stock_for_item() from public, anon, authenticated;
drop trigger if exists reserve_marketplace_order_stock_for_item on public.marketplace_order_items;
create trigger reserve_marketplace_order_stock_for_item
after insert or update of status, inventory_state on public.marketplace_order_items
for each row
when (
  new.status = 'awaiting_payment'
  and new.inventory_state = 'not_reserved'
  and new.listing_id is not null
)
execute function private.reserve_marketplace_order_stock_for_item();

create or replace function private.reserve_marketplace_order_stock_when_payment_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $reserve_marketplace_order_stock_when_payment_ready$
begin
  perform private.reserve_marketplace_order_stock(new.id);
  return new;
end;
$reserve_marketplace_order_stock_when_payment_ready$;

revoke all on function private.reserve_marketplace_order_stock_when_payment_ready() from public, anon, authenticated;
drop trigger if exists reserve_marketplace_order_stock_when_payment_ready on public.marketplace_orders;
create trigger reserve_marketplace_order_stock_when_payment_ready
after update of payment_status on public.marketplace_orders
for each row
when (old.payment_status is distinct from new.payment_status and new.payment_status = 'awaiting_payment')
execute function private.reserve_marketplace_order_stock_when_payment_ready();

create or replace function private.restore_marketplace_reserved_stock_on_release()
returns trigger
language plpgsql
security definer
set search_path = ''
as $restore_marketplace_reserved_stock_on_release$
declare
  listing_row public.listings%rowtype;
begin
  if old.status = 'awaiting_payment'
    and new.status in ('expired', 'cancelled')
    and old.inventory_state = 'reserved'
    and new.inventory_state = 'reserved'
  then
    if old.listing_id is not null and old.reserved_quantity > 0 then
      select *
      into listing_row
      from public.listings
      where id = old.listing_id
      for update;

      if found then
        if listing_row.available_weight + old.reserved_quantity > listing_row.weight then
          raise exception 'Restoring this reservation would exceed the listing quantity.'
            using errcode = '23514';
        end if;

        update public.listings
        set available_weight = available_weight + old.reserved_quantity,
            marketplace_state = case
              when status = 'approved' and marketplace_state = 'reserved' then 'available'
              else marketplace_state
            end,
            is_active = case
              when status = 'approved' and marketplace_state = 'reserved' then true
              else is_active
            end
        where id = old.listing_id;
      end if;
    end if;

    new.inventory_state := 'restored';
    new.inventory_restored_at := now();
  end if;

  return new;
end;
$restore_marketplace_reserved_stock_on_release$;

revoke all on function private.restore_marketplace_reserved_stock_on_release() from public, anon, authenticated;
drop trigger if exists restore_marketplace_reserved_stock_on_release on public.marketplace_order_items;
create trigger restore_marketplace_reserved_stock_on_release
before update of status on public.marketplace_order_items
for each row
execute function private.restore_marketplace_reserved_stock_on_release();

drop index if exists public.marketplace_order_items_one_active_reservation_idx;
create index if not exists marketplace_order_items_listing_inventory_idx
  on public.marketplace_order_items (listing_id, status, inventory_state)
  where listing_id is not null;
create index if not exists marketplace_orders_payment_review_idx
  on public.marketplace_orders (payment_submitted_at)
  where payment_status = 'payment_submitted';

create or replace function private.set_marketplace_listing_inventory_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $set_marketplace_listing_inventory_defaults$
begin
  if tg_op = 'INSERT' then
    new.available_weight := coalesce(new.available_weight, new.weight);
    new.minimum_purchase_weight := coalesce(new.minimum_purchase_weight, least(new.weight, 1));
    new.minimum_purchase_unit := coalesce(new.minimum_purchase_unit, new.unit);
  end if;
  return new;
end;
$set_marketplace_listing_inventory_defaults$;

revoke all on function private.set_marketplace_listing_inventory_defaults() from public, anon, authenticated;
drop trigger if exists set_marketplace_listing_inventory_defaults on public.listings;
create trigger set_marketplace_listing_inventory_defaults
before insert on public.listings
for each row execute function private.set_marketplace_listing_inventory_defaults();

create or replace function private.lock_marketplace_cart_listing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $lock_marketplace_cart_listing$
declare
  selected_listing public.listings%rowtype;
  minimum_quantity numeric;
begin
  new.updated_at := now();
  select * into selected_listing
  from public.listings
  where id = new.listing_id
  for update;

  if not found or selected_listing.status <> 'approved'
    or selected_listing.is_active is not true
    or selected_listing.marketplace_state is distinct from 'available'
    or selected_listing.available_weight <= 0 then
    raise exception 'This produce listing is no longer available to add to a cart.'
      using errcode = '22023';
  end if;

  minimum_quantity := private.convert_marketplace_weight(
    selected_listing.minimum_purchase_weight,
    selected_listing.minimum_purchase_unit,
    selected_listing.unit
  );
  if new.quantity is null then
    new.quantity := least(selected_listing.available_weight, minimum_quantity);
  end if;
  minimum_quantity := least(minimum_quantity, selected_listing.available_weight);
  if new.quantity > selected_listing.available_weight
    or (new.quantity < minimum_quantity and new.quantity <> selected_listing.available_weight) then
    raise exception 'Choose at least the minimum purchase quantity and no more than the available stock.'
      using errcode = '22023';
  end if;

  return new;
end;
$lock_marketplace_cart_listing$;

revoke all on function private.lock_marketplace_cart_listing() from public, anon, authenticated;
drop trigger if exists lock_marketplace_cart_listing on public.marketplace_cart_items;
create trigger lock_marketplace_cart_listing
before insert or update of listing_id, quantity on public.marketplace_cart_items
for each row execute function private.lock_marketplace_cart_listing();

create or replace function public.set_marketplace_cart_quantity(
  p_buyer_id uuid,
  p_cart_item_id uuid,
  p_quantity numeric
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $set_marketplace_cart_quantity$
declare
  selected_cart public.marketplace_cart_items%rowtype;
  selected_listing public.listings%rowtype;
  minimum_quantity numeric;
begin
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Enter a purchase quantity greater than zero.' using errcode = '22023';
  end if;

  select * into selected_cart
  from public.marketplace_cart_items
  where id = p_cart_item_id and buyer_id = p_buyer_id
  for update;
  if not found then
    raise exception 'This cart item could not be found.' using errcode = 'P0002';
  end if;

  select * into selected_listing
  from public.listings
  where id = selected_cart.listing_id
  for update;
  if not found or selected_listing.status <> 'approved'
    or selected_listing.is_active is not true
    or selected_listing.marketplace_state <> 'available'
    or selected_listing.available_weight <= 0 then
    raise exception 'This listing is not currently available.' using errcode = '22023';
  end if;

  minimum_quantity := least(
    private.convert_marketplace_weight(
      selected_listing.minimum_purchase_weight,
      selected_listing.minimum_purchase_unit,
      selected_listing.unit
    ),
    selected_listing.available_weight
  );
  if p_quantity > selected_listing.available_weight
    or (p_quantity < minimum_quantity and p_quantity <> selected_listing.available_weight) then
    raise exception 'Choose at least the minimum purchase quantity and no more than the available stock.' using errcode = '22023';
  end if;

  update public.marketplace_cart_items
  set quantity = p_quantity
  where id = selected_cart.id;

  return p_quantity;
end;
$set_marketplace_cart_quantity$;

revoke all on function public.set_marketplace_cart_quantity(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.set_marketplace_cart_quantity(uuid, uuid, numeric) to service_role;

create or replace function public.create_marketplace_order(
  p_buyer_id uuid,
  p_buyer_name text,
  p_buyer_email text,
  p_buyer_phone text,
  p_delivery_country text,
  p_delivery_region text,
  p_delivery_district text,
  p_delivery_address text
)
returns public.marketplace_orders
language plpgsql
security definer
set search_path = ''
as $create_marketplace_order$
declare
  cart_count integer;
  currency_count integer;
  selected_currency text;
  new_order public.marketplace_orders%rowtype;
  candidate_control text;
  attempt integer := 0;
  currency_digits integer;
begin
  if p_buyer_name is null or length(trim(p_buyer_name)) not between 1 and 120
    or p_buyer_email is null or length(trim(p_buyer_email)) > 254
    or p_buyer_phone is null or length(trim(p_buyer_phone)) not between 1 and 40
    or p_delivery_country is null or length(trim(p_delivery_country)) not between 1 and 100
    or p_delivery_region is null or length(trim(p_delivery_region)) not between 1 and 100
    or p_delivery_district is null or length(trim(p_delivery_district)) not between 1 and 100
    or p_delivery_address is null or length(trim(p_delivery_address)) not between 1 and 300 then
    raise exception 'Complete the buyer contact and delivery address.' using errcode = '22023';
  end if;
  if not private.is_market_open() then
    raise exception 'The marketplace is closed. Please confirm your cart when it reopens.' using errcode = '22023';
  end if;

  perform 1 from public.website_accounts
  where id = p_buyer_id and is_active = true
  for update;
  if not found then
    raise exception 'An active buyer account is required.' using errcode = '42501';
  end if;

  select count(*), count(distinct listing.currency), min(listing.currency)
    into cart_count, currency_count, selected_currency
  from public.marketplace_cart_items as cart
  join public.listings as listing on listing.id = cart.listing_id
  where cart.buyer_id = p_buyer_id;
  if cart_count = 0 then
    raise exception 'Your cart is empty.' using errcode = '22023';
  end if;
  if exists (
    select 1
    from public.marketplace_cart_items as cart
    where cart.buyer_id = p_buyer_id
      and cart.updated_at <= now() - interval '24 hours'
  ) then
    raise exception 'One or more cart items expired after 24 hours without activity. Refresh those items before checkout.' using errcode = '22023';
  end if;
  if currency_count <> 1 then
    raise exception 'A cart can contain items in only one currency.' using errcode = '22023';
  end if;

  perform listing.id
  from public.marketplace_cart_items as cart
  join public.listings as listing on listing.id = cart.listing_id
  where cart.buyer_id = p_buyer_id
  order by listing.id
  for update of listing;

  if exists (
    select 1
    from public.marketplace_cart_items as cart
    join public.listings as listing on listing.id = cart.listing_id
    where cart.buyer_id = p_buyer_id
      and (listing.status <> 'approved' or listing.is_active <> true
        or listing.marketplace_state <> 'available' or listing.available_weight <= 0
        or listing.website_user_id is null
        or not private.is_website_account_active(listing.website_user_id)
        or cart.quantity > listing.available_weight
        or (cart.quantity < least(
          private.convert_marketplace_weight(
            listing.minimum_purchase_weight,
            listing.minimum_purchase_unit,
            listing.unit
          ),
          listing.available_weight
        )
          and cart.quantity <> listing.available_weight))
  ) then
    raise exception 'A cart item no longer has the selected quantity available. Update your cart and try again.' using errcode = '22023';
  end if;

  currency_digits := case when selected_currency = 'TZS' then 0 else 2 end;
  loop
    attempt := attempt + 1;
    candidate_control := 'MZ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    begin
      insert into public.marketplace_orders (
        control_number, buyer_id, buyer_name, buyer_email, buyer_phone,
        delivery_country, delivery_region, delivery_district, delivery_address,
        currency, total_amount, payment_status
      )
      select candidate_control, p_buyer_id, trim(p_buyer_name), lower(trim(p_buyer_email)), trim(p_buyer_phone),
        trim(p_delivery_country), trim(p_delivery_region), trim(p_delivery_district), trim(p_delivery_address),
        selected_currency,
        sum(round(cart.quantity * listing.price, currency_digits)),
        'awaiting_payment'
      from public.marketplace_cart_items as cart
      join public.listings as listing on listing.id = cart.listing_id
      where cart.buyer_id = p_buyer_id
      returning * into new_order;
      exit;
    exception when unique_violation then
      if attempt >= 5 then raise; end if;
    end;
  end loop;

  insert into public.marketplace_order_items (
    order_id, listing_id, seller_id, seller_email, produce_name, listing_type,
    weight, minimum_purchase_weight, unit, image_path, currency, total_price,
    seller_amount, platform_fee_rate, platform_fee_amount, seller_response_deadline,
    status, inventory_state
  )
  select new_order.id, listing.id, listing.website_user_id, account.email, listing.produce_name,
    listing.listing_type, cart.quantity,
    private.convert_marketplace_weight(listing.minimum_purchase_weight, listing.minimum_purchase_unit, listing.unit),
    listing.unit, listing.image_path,
    listing.currency,
    round(cart.quantity * listing.price, currency_digits),
    round(cart.quantity * listing.seller_price, currency_digits),
    listing.platform_fee_rate,
    round(cart.quantity * listing.price, currency_digits) - round(cart.quantity * listing.seller_price, currency_digits),
    new_order.seller_response_deadline,
    'awaiting_payment',
    'not_reserved'
  from public.marketplace_cart_items as cart
  join public.listings as listing on listing.id = cart.listing_id
  join public.website_accounts as account on account.id = listing.website_user_id
  where cart.buyer_id = p_buyer_id;

  delete from public.marketplace_cart_items where buyer_id = p_buyer_id;
  update public.website_accounts set
    phone = trim(p_buyer_phone),
    delivery_country = trim(p_delivery_country),
    delivery_region = trim(p_delivery_region),
    delivery_district = trim(p_delivery_district),
    delivery_address = trim(p_delivery_address)
  where id = p_buyer_id;
  return new_order;
end;
$create_marketplace_order$;

revoke all on function public.create_marketplace_order(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_marketplace_order(uuid, text, text, text, text, text, text, text) to service_role;

create or replace function public.submit_marketplace_order_payment(
  p_order_id uuid,
  p_buyer_id uuid,
  p_reference text,
  p_note text,
  p_proof_path text
)
returns public.marketplace_orders
language plpgsql
security definer
set search_path = ''
as $submit_marketplace_order_payment$
declare
  selected_order public.marketplace_orders%rowtype;
  updated_order public.marketplace_orders%rowtype;
  selected_item record;
  minimum_quantity numeric;
  updated_items integer := 0;
  changed_items integer := 0;
  stock_conflict boolean := false;
begin
  select * into selected_order
  from public.marketplace_orders
  where id = p_order_id and buyer_id = p_buyer_id
  for update;
  if not found then raise exception 'Order not found.' using errcode = 'P0002'; end if;
  if selected_order.payment_status <> 'awaiting_payment'
    or selected_order.payment_deadline is null
    or selected_order.payment_deadline <= now() then
    raise exception 'The payment window has closed or this order is no longer awaiting payment.' using errcode = '22023';
  end if;
  if p_reference is null or length(trim(p_reference)) not between 3 and 120 then
    raise exception 'Enter a valid payment reference.' using errcode = '22023';
  end if;
  if p_proof_path is null or length(trim(p_proof_path)) > 500 then
    raise exception 'Upload payment proof before submitting.' using errcode = '22023';
  end if;

  perform listing.id
  from public.marketplace_order_items as item
  join public.listings as listing on listing.id = item.listing_id
  where item.order_id = p_order_id
    and item.status = 'awaiting_payment'
    and item.inventory_state = 'not_reserved'
  order by listing.id
  for update of listing;

  select exists (
    select 1
    from public.marketplace_order_items as item
    left join public.listings as listing on listing.id = item.listing_id
    where item.order_id = p_order_id
      and item.status = 'awaiting_payment'
      and item.inventory_state = 'not_reserved'
      and (
        item.listing_id is null
        or listing.status is distinct from 'approved'
        or listing.is_active is not true
        or listing.marketplace_state is distinct from 'available'
        or listing.website_user_id is null
        or not private.is_website_account_active(listing.website_user_id)
        or item.weight > listing.available_weight
        or (
          item.weight < least(item.minimum_purchase_weight, listing.available_weight)
          and item.weight <> listing.available_weight
        )
      )
  ) into stock_conflict;

  if stock_conflict then
    update public.marketplace_order_items
    set status = 'payment_submitted',
        inventory_state = case
          when inventory_state = 'not_reserved' then 'stock_conflict'
          else inventory_state
        end
    where order_id = p_order_id
      and status = 'awaiting_payment';
    get diagnostics updated_items = row_count;
    if updated_items = 0 then raise exception 'This order has no payable items.' using errcode = '22023'; end if;

    update public.marketplace_orders
    set payment_status = 'payment_submitted',
        payment_reference = trim(p_reference),
        payment_note = nullif(trim(p_note), ''),
        payment_proof_path = trim(p_proof_path),
        payment_rejection_reason = null,
        payment_rejected_by = null,
        payment_submitted_at = now(),
        payment_stock_conflict = true,
        payment_stock_conflict_resolution = null,
        payment_stock_conflict_note = null,
        payment_stock_conflict_resolved_at = null,
        payment_stock_conflict_resolved_by = null,
        updated_at = now()
    where id = p_order_id
    returning * into updated_order;
    return updated_order;
  end if;

  for selected_item in
    select item.id, item.listing_id, item.weight, item.minimum_purchase_weight, item.inventory_state,
      listing.available_weight, listing.minimum_purchase_weight as listing_minimum,
      listing.marketplace_state, listing.status as listing_status, listing.is_active,
      listing.website_user_id
    from public.marketplace_order_items as item
    left join public.listings as listing on listing.id = item.listing_id
    where item.order_id = p_order_id and item.status = 'awaiting_payment'
    order by item.listing_id nulls last, item.id
  loop
    if selected_item.listing_id is not null and selected_item.inventory_state = 'not_reserved' then
      if selected_item.listing_status <> 'approved'
        or selected_item.is_active is not true
        or selected_item.marketplace_state <> 'available'
        or selected_item.website_user_id is null
        or not private.is_website_account_active(selected_item.website_user_id)
        or selected_item.weight > selected_item.available_weight then
        raise exception 'A product no longer has enough stock for this order. The proof was not submitted.' using errcode = '22023';
      end if;

      minimum_quantity := least(selected_item.minimum_purchase_weight, selected_item.available_weight);
      if selected_item.weight < minimum_quantity
        and selected_item.weight <> selected_item.available_weight then
        raise exception 'A product no longer meets its minimum purchase quantity. The proof was not submitted.' using errcode = '22023';
      end if;

      update public.listings
      set available_weight = available_weight - selected_item.weight,
          marketplace_state = case
            when available_weight - selected_item.weight = 0 then 'reserved'
            else 'available'
          end,
          is_active = true
      where id = selected_item.listing_id;

      update public.marketplace_order_items
      set status = 'payment_submitted',
          inventory_state = 'reserved',
          reserved_quantity = weight
      where id = selected_item.id
        and status = 'awaiting_payment'
        and inventory_state = 'not_reserved';
      get diagnostics changed_items = row_count;
      updated_items := updated_items + changed_items;
    else
      update public.marketplace_order_items
      set status = 'payment_submitted'
      where id = selected_item.id and status = 'awaiting_payment';
      get diagnostics changed_items = row_count;
      updated_items := updated_items + changed_items;
    end if;
  end loop;

  if updated_items = 0 then raise exception 'This order has no payable items.' using errcode = '22023'; end if;
  update public.marketplace_orders
  set payment_status = 'payment_submitted',
      payment_reference = trim(p_reference),
      payment_note = nullif(trim(p_note), ''),
      payment_proof_path = trim(p_proof_path),
      payment_rejection_reason = null,
      payment_rejected_by = null,
      payment_submitted_at = now(),
      payment_stock_conflict = false,
      payment_stock_conflict_resolution = null,
      payment_stock_conflict_note = null,
      payment_stock_conflict_resolved_at = null,
      payment_stock_conflict_resolved_by = null,
      updated_at = now()
  where id = p_order_id
  returning * into updated_order;
  return updated_order;
end;
$submit_marketplace_order_payment$;

revoke all on function public.submit_marketplace_order_payment(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_marketplace_order_payment(uuid, uuid, text, text, text) to service_role;

create or replace function public.verify_marketplace_order_payment(
  p_order_id uuid,
  p_admin_id uuid
)
returns public.marketplace_orders
language plpgsql
security definer
set search_path = ''
as $verify_marketplace_order_payment$
declare
  selected_order public.marketplace_orders%rowtype;
  updated_order public.marketplace_orders%rowtype;
  updated_items integer;
begin
  select * into selected_order
  from public.marketplace_orders
  where id = p_order_id
  for update;
  if not found then raise exception 'Order not found.' using errcode = 'P0002'; end if;
  if selected_order.payment_status <> 'payment_submitted' then
    raise exception 'This order is not waiting for payment verification.' using errcode = '22023';
  end if;
  if selected_order.payment_stock_conflict then
    raise exception 'Resolve the stock conflict before verifying payment.' using errcode = '22023';
  end if;

  update public.marketplace_order_items
  set status = 'paid',
      inventory_state = case when inventory_state = 'reserved' then 'committed' else inventory_state end
  where order_id = p_order_id and status = 'payment_submitted';
  get diagnostics updated_items = row_count;
  if updated_items = 0 then raise exception 'This order has no submitted payment items.' using errcode = '22023'; end if;

  update public.listings as listing
  set marketplace_state = 'sold',
      is_active = false
  where listing.id in (
    select item.listing_id
    from public.marketplace_order_items as item
    where item.order_id = p_order_id
      and item.inventory_state = 'committed'
      and item.listing_id is not null
  )
    and listing.available_weight = 0
    and listing.marketplace_state = 'reserved';

  update public.marketplace_orders
  set payment_status = 'paid',
      payment_verified_at = now(),
      payment_verified_by = p_admin_id,
      payment_rejection_reason = null,
      payment_rejected_by = null,
      updated_at = now()
  where id = p_order_id
  returning * into updated_order;
  return updated_order;
end;
$verify_marketplace_order_payment$;

revoke all on function public.verify_marketplace_order_payment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.verify_marketplace_order_payment(uuid, uuid) to service_role;

create or replace function public.reject_marketplace_order_payment(
  p_order_id uuid,
  p_admin_id uuid,
  p_reason text
)
returns public.marketplace_orders
language plpgsql
security definer
set search_path = ''
as $reject_marketplace_order_payment$
declare
  selected_order public.marketplace_orders%rowtype;
  updated_order public.marketplace_orders%rowtype;
begin
  if p_admin_id is null or p_reason is null or length(trim(p_reason)) not between 5 and 500 then
    raise exception 'Enter a clear payment rejection reason.' using errcode = '22023';
  end if;

  select * into selected_order
  from public.marketplace_orders
  where id = p_order_id
  for update;
  if not found then raise exception 'Order not found.' using errcode = 'P0002'; end if;
  if selected_order.payment_status <> 'payment_submitted' then
    raise exception 'This order is not waiting for payment verification.' using errcode = '22023';
  end if;
  if not exists (
    select 1
    from public.marketplace_order_items as item
    where item.order_id = p_order_id
      and item.listing_id is not null
      and item.inventory_state = 'reserved'
  ) then
    raise exception 'Payment rejection is only available for orders with temporarily reserved listing stock.' using errcode = '22023';
  end if;

  perform listing.id
  from public.marketplace_order_items as item
  join public.listings as listing on listing.id = item.listing_id
  where item.order_id = p_order_id and item.inventory_state = 'reserved'
  order by listing.id
  for update of listing;

  if exists (
    select 1
    from public.marketplace_order_items as item
    join public.listings as listing on listing.id = item.listing_id
    where item.order_id = p_order_id
      and item.inventory_state = 'reserved'
      and listing.available_weight + item.reserved_quantity > listing.weight
  ) then
    raise exception 'Stock restoration would exceed the listing total. Contact the database administrator.' using errcode = '23514';
  end if;

  update public.listings as listing
  set available_weight = listing.available_weight + restored.quantity,
      marketplace_state = case
        when listing.status = 'approved' and listing.marketplace_state = 'reserved' then 'available'
        else listing.marketplace_state
      end,
      is_active = case
        when listing.status = 'approved' and listing.marketplace_state = 'reserved' then true
        else listing.is_active
      end
  from (
    select item.listing_id, sum(item.reserved_quantity) as quantity
    from public.marketplace_order_items as item
    where item.order_id = p_order_id
      and item.inventory_state = 'reserved'
      and item.listing_id is not null
    group by item.listing_id
  ) as restored
  where listing.id = restored.listing_id
    and listing.available_weight + restored.quantity <= listing.weight;

  update public.marketplace_order_items
  set status = 'cancelled',
      inventory_state = case when inventory_state = 'reserved' then 'restored' else inventory_state end,
      inventory_restored_at = case when inventory_state = 'reserved' then now() else inventory_restored_at end
  where order_id = p_order_id and status = 'payment_submitted';

  update public.marketplace_orders
  set payment_status = 'cancelled',
      payment_rejection_reason = trim(p_reason),
      payment_rejected_by = p_admin_id,
      updated_at = now()
  where id = p_order_id
  returning * into updated_order;
  return updated_order;
end;
$reject_marketplace_order_payment$;

revoke all on function public.reject_marketplace_order_payment(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.reject_marketplace_order_payment(uuid, uuid, text) to service_role;

create or replace function public.resolve_marketplace_order_stock_conflict(
  p_order_id uuid,
  p_admin_id uuid,
  p_resolution text,
  p_note text
)
returns public.marketplace_orders
language plpgsql
security definer
set search_path = ''
as $resolve_marketplace_order_stock_conflict$
declare
  selected_order public.marketplace_orders%rowtype;
  updated_order public.marketplace_orders%rowtype;
  updated_items integer;
begin
  if p_admin_id is null
    or p_resolution is null
    or p_resolution not in ('refund_due', 'payment_not_received')
    or p_note is null
    or length(trim(p_note)) not between 5 and 500 then
    raise exception 'Choose a resolution and enter a note of at least five characters.' using errcode = '22023';
  end if;

  select * into selected_order
  from public.marketplace_orders
  where id = p_order_id
  for update;
  if not found then raise exception 'Order not found.' using errcode = 'P0002'; end if;
  if selected_order.payment_status <> 'payment_submitted'
    or selected_order.payment_stock_conflict is not true then
    raise exception 'This order is not awaiting stock-conflict resolution.' using errcode = '22023';
  end if;

  update public.marketplace_order_items
  set status = case when p_resolution = 'refund_due' then 'refund_due' else 'cancelled' end
  where order_id = p_order_id
    and status = 'payment_submitted';
  get diagnostics updated_items = row_count;
  if updated_items = 0 then raise exception 'This order has no stock-conflict items.' using errcode = '22023'; end if;

  update public.marketplace_orders
  set payment_status = 'cancelled',
      payment_stock_conflict_resolution = p_resolution,
      payment_stock_conflict_note = trim(p_note),
      payment_stock_conflict_resolved_at = now(),
      payment_stock_conflict_resolved_by = p_admin_id,
      updated_at = now()
  where id = p_order_id
  returning * into updated_order;
  return updated_order;
end;
$resolve_marketplace_order_stock_conflict$;

revoke all on function public.resolve_marketplace_order_stock_conflict(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.resolve_marketplace_order_stock_conflict(uuid, uuid, text, text) to service_role;

create or replace function private.hide_reserved_marketplace_listings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $hide_reserved_marketplace_listings$
declare
  affected_listing_id bigint;
  previous_status text;
  current_status text;
  inventory_model text;
begin
  if tg_op = 'DELETE' then
    affected_listing_id := old.listing_id;
    previous_status := old.status;
    inventory_model := old.inventory_state;
  else
    affected_listing_id := new.listing_id;
    if tg_op = 'UPDATE' then
      previous_status := old.status;
    end if;
    current_status := new.status;
    inventory_model := new.inventory_state;
  end if;

  if affected_listing_id is null or inventory_model <> 'legacy' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op <> 'DELETE' and current_status in (
    'awaiting_seller', 'awaiting_payment', 'payment_submitted', 'paid', 'shipped',
    'delivered', 'disputed', 'payout_due', 'refund_due'
  ) then
    update public.listings
    set marketplace_state = 'reserved', is_active = true
    where id = affected_listing_id and status = 'approved';
  elsif tg_op = 'DELETE' or current_status in ('expired', 'cancelled', 'unavailable', 'refunded', 'payout_paid') then
    if exists (
      select 1 from public.marketplace_order_items as item
      where item.listing_id = affected_listing_id
        and item.inventory_state = 'legacy'
        and item.status in (
          'awaiting_seller', 'awaiting_payment', 'payment_submitted', 'paid', 'shipped',
          'delivered', 'disputed', 'payout_due', 'refund_due'
        )
    ) then
      update public.listings
      set marketplace_state = 'reserved', is_active = true
      where id = affected_listing_id and status = 'approved';
    elsif current_status = 'payout_paid' or previous_status = 'payout_paid' then
      update public.listings
      set marketplace_state = 'sold', is_active = false
      where id = affected_listing_id and status = 'approved';
    elsif current_status = 'unavailable' or current_status = 'refunded' then
      update public.listings
      set marketplace_state = 'seller_unavailable', is_active = false
      where id = affected_listing_id and status = 'approved';
    else
      update public.listings
      set marketplace_state = 'available', is_active = true
      where id = affected_listing_id and status = 'approved';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$hide_reserved_marketplace_listings$;

revoke all on function private.hide_reserved_marketplace_listings() from public, anon, authenticated;

create or replace view public.marketplace_listing_reservations
with (security_barrier = true)
as
select item.listing_id,
  case
    when bool_or(item.status = 'awaiting_seller') then 'availability_pending'
    else 'reserved'
  end as reservation_status
from public.marketplace_order_items as item
join public.listings as listing on listing.id = item.listing_id
where item.listing_id is not null
  and listing.status = 'approved'
  and listing.is_active = true
  and private.is_market_open()
  and (listing.website_user_id is null or private.is_website_account_active(listing.website_user_id))
  and (
    (item.inventory_state = 'legacy' and item.status in (
      'awaiting_seller', 'awaiting_payment', 'payment_submitted', 'paid',
      'shipped', 'delivered', 'disputed', 'payout_due', 'refund_due'
    ))
    or (item.inventory_state = 'reserved' and listing.marketplace_state = 'reserved')
  )
group by item.listing_id;

grant select on public.marketplace_listing_reservations to anon, authenticated;

create or replace function private.apply_marketplace_order_time_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $apply_marketplace_order_time_limits$
declare
  buyer_hours integer;
begin
  select settings.buyer_payment_hours
  into buyer_hours
  from public.marketplace_settings as settings
  where settings.id = true;
  if not found then
    raise exception 'Marketplace buyer payment time limit is not configured.';
  end if;

  if tg_op = 'INSERT' then
    new.seller_response_deadline := coalesce(new.seller_response_deadline, now());
    if new.payment_status = 'awaiting_payment' then
      new.payment_deadline := coalesce(new.payment_deadline, now() + make_interval(hours => buyer_hours));
    end if;
  elsif old.payment_status <> 'awaiting_payment' and new.payment_status = 'awaiting_payment' then
    new.payment_deadline := now() + make_interval(hours => buyer_hours);
  end if;
  return new;
end;
$apply_marketplace_order_time_limits$;

revoke all on function private.apply_marketplace_order_time_limits() from public, anon, authenticated;
drop trigger if exists apply_marketplace_order_time_limits on public.marketplace_orders;
create trigger apply_marketplace_order_time_limits
before insert or update of payment_status on public.marketplace_orders
for each row execute function private.apply_marketplace_order_time_limits();

create or replace function public.update_marketplace_buyer_payment_hours(
  p_buyer_payment_hours integer,
  p_admin_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $update_marketplace_buyer_payment_hours$
declare
  settings public.marketplace_settings%rowtype;
begin
  if p_buyer_payment_hours is null
    or p_buyer_payment_hours not between 1 and 168
    or p_admin_id is null then
    raise exception 'Enter a whole-hour buyer payment window from 1 to 168.' using errcode = '22023';
  end if;

  update public.marketplace_settings
  set buyer_payment_hours = p_buyer_payment_hours,
      order_time_limits_updated_at = now(),
      order_time_limits_updated_by = p_admin_id,
      updated_at = now()
  where id = true
  returning * into settings;
  if not found then
    raise exception 'Marketplace order time limits are not configured.';
  end if;

  update public.marketplace_orders
  set payment_deadline = now() + make_interval(hours => p_buyer_payment_hours),
      payment_ready_email_sent_at = null,
      updated_at = now()
  where payment_status = 'awaiting_payment';

  return jsonb_build_object(
    'buyer_payment_hours', settings.buyer_payment_hours,
    'order_time_limits_updated_at', settings.order_time_limits_updated_at
  );
end;
$update_marketplace_buyer_payment_hours$;

revoke all on function public.update_marketplace_buyer_payment_hours(integer, uuid) from public, anon, authenticated;
grant execute on function public.update_marketplace_buyer_payment_hours(integer, uuid) to service_role;

create or replace function public.process_marketplace_orders()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $process_marketplace_orders$
declare
  expired_orders integer := 0;
  released_items integer := 0;
begin
  with expired as (
    update public.marketplace_orders
    set payment_status = 'expired', updated_at = now()
    where payment_status = 'awaiting_payment'
      and payment_deadline <= now()
    returning id
  )
  update public.marketplace_order_items as item
  set status = 'expired'
  where item.order_id in (select id from expired)
    and item.status = 'awaiting_payment';
  get diagnostics expired_orders = row_count;

  update public.marketplace_order_items
  set status = 'payout_due', payout_due_at = now()
  where status = 'delivered'
    and buyer_received_at is null
    and disputed_at is null
    and delivered_at <= now() - interval '7 days';
  get diagnostics released_items = row_count;

  return jsonb_build_object(
    'finalized_orders', 0,
    'expired_orders', expired_orders,
    'payout_due_items', released_items
  );
end;
$process_marketplace_orders$;

revoke all on function public.process_marketplace_orders() from public, anon, authenticated;
grant execute on function public.process_marketplace_orders() to service_role;

create table if not exists private.marketplace_order_scheduler_runs (
  id uuid primary key,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  status text not null check (status in ('running', 'completed', 'failed'))
);

create or replace function public.record_marketplace_order_scheduler_run(
  p_run_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $record_marketplace_order_scheduler_run$
begin
  if p_run_id is null or p_status is null or p_status not in ('started', 'completed', 'failed') then
    raise exception 'Invalid marketplace scheduler heartbeat.' using errcode = '22023';
  end if;

  if p_status = 'started' then
    insert into private.marketplace_order_scheduler_runs (id, status)
    values (p_run_id, 'running');
  else
    update private.marketplace_order_scheduler_runs
    set status = p_status,
        completed_at = now()
    where id = p_run_id and status = 'running';
    if not found then
      raise exception 'Marketplace scheduler run was not started.' using errcode = 'P0002';
    end if;
  end if;

  delete from private.marketplace_order_scheduler_runs
  where started_at < now() - interval '30 days';
end;
$record_marketplace_order_scheduler_run$;

revoke all on function public.record_marketplace_order_scheduler_run(uuid, text) from public, anon, authenticated;
grant execute on function public.record_marketplace_order_scheduler_run(uuid, text) to service_role;

create or replace function public.get_marketplace_order_scheduler_health()
returns jsonb
language sql
security definer
set search_path = ''
as $get_marketplace_order_scheduler_health$
  select jsonb_build_object(
    'last_started_at', (select max(started_at) from private.marketplace_order_scheduler_runs),
    'last_completed_at', (select max(completed_at) from private.marketplace_order_scheduler_runs where status = 'completed'),
    'last_failed_at', (select max(completed_at) from private.marketplace_order_scheduler_runs where status = 'failed'),
    'last_status', (
      select status
      from private.marketplace_order_scheduler_runs
      order by started_at desc
      limit 1
    )
  );
$get_marketplace_order_scheduler_health$;

revoke all on function public.get_marketplace_order_scheduler_health() from public, anon, authenticated;
grant execute on function public.get_marketplace_order_scheduler_health() to service_role;

create or replace view public.marketplace_listings
with (security_barrier = true)
as
select listing.id, listing.produce_name, listing.weight, listing.unit, listing.price, listing.currency,
  listing.country, listing.region, listing.district, listing.image_path, listing.status, listing.created_at, listing.is_active,
  exists (
    select 1 from public.website_account_certificates as certificate
    where certificate.website_user_id = listing.website_user_id
      and certificate.status = 'approved'
  ) as verified_seller,
  listing.listing_type, listing.smallest_package_weight, listing.largest_package_weight, listing.package_weight_unit,
  listing.seller_price, listing.platform_fee_rate, listing.platform_fee_amount, listing.color, listing.comment,
  listing.image_gallery_paths,
  listing.available_weight,
  listing.minimum_purchase_weight,
  account.account_type,
  listing.minimum_purchase_unit,
  listing.estimated_delivery_days,
  listing.other_details
from public.listings as listing
left join public.website_accounts as account on account.id = listing.website_user_id
where private.is_market_open()
  and listing.status = 'approved'
  and listing.is_active = true
  and (listing.available_weight > 0 or listing.marketplace_state = 'reserved')
  and (listing.website_user_id is null or private.is_website_account_active(listing.website_user_id));

create or replace view public.market_listing_feed
with (security_barrier = true)
as
select
  listing.id,
  listing.user_id,
  listing.website_user_id,
  listing.produce_name,
  listing.color,
  listing.comment,
  listing.listing_type,
  listing.weight,
  listing.unit,
  listing.smallest_package_weight,
  listing.largest_package_weight,
  listing.package_weight_unit,
  listing.seller_price,
  listing.platform_fee_rate,
  listing.platform_fee_amount,
  listing.price,
  listing.currency,
  listing.seller_name,
  listing.country,
  listing.region,
  listing.district,
  listing.street,
  listing.image_url,
  listing.image_path,
  listing.image_gallery_paths,
  listing.status,
  listing.is_active,
  listing.created_at,
  listing.marketplace_state,
  listing.review_message,
  exists (
    select 1 from public.website_account_certificates as certificate
    where certificate.website_user_id = listing.website_user_id
      and certificate.status = 'approved'
  ) as verified_seller,
  listing.available_weight,
  listing.minimum_purchase_weight,
  account.account_type,
  listing.minimum_purchase_unit,
  listing.estimated_delivery_days,
  listing.other_details
from public.listings as listing
left join public.website_accounts as account on account.id = listing.website_user_id
where private.is_market_open()
  and listing.status = 'approved'
  and listing.is_active = true
  and (listing.available_weight > 0 or listing.marketplace_state = 'reserved')
  and (listing.website_user_id is null or private.is_website_account_active(listing.website_user_id));

grant select on public.marketplace_listings, public.market_listing_feed to anon, authenticated;

create or replace function public.update_marketplace_listing_inventory(
  p_website_user_id uuid,
  p_listing_id bigint,
  p_total_weight numeric,
  p_minimum_purchase_weight numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $update_marketplace_listing_inventory$
declare
  selected_listing public.listings%rowtype;
begin
  if p_total_weight is null or p_total_weight <= 0
    or p_minimum_purchase_weight is null or p_minimum_purchase_weight <= 0
    or p_minimum_purchase_weight > p_total_weight then
    raise exception 'Enter valid available stock and minimum purchase quantities.' using errcode = '22023';
  end if;

  select * into selected_listing
  from public.listings
  where id = p_listing_id and website_user_id = p_website_user_id
  for update;
  if not found then
    raise exception 'This produce listing no longer exists or does not belong to your account.' using errcode = 'P0002';
  end if;
  if selected_listing.status <> 'approved'
    or selected_listing.is_active is not true
    or selected_listing.marketplace_state <> 'available' then
    raise exception 'Only an available approved listing can have its stock changed.' using errcode = '22023';
  end if;
  if exists (
    select 1
    from public.marketplace_cart_items
    where listing_id = p_listing_id
      and updated_at > now() - interval '24 hours'
  ) then
    raise exception 'A buyer has used this listing in the last 24 hours. Wait until the cart becomes inactive before changing its stock.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.marketplace_order_items
    where listing_id = p_listing_id
      and inventory_state <> 'stock_conflict'
      and status in (
        'awaiting_seller', 'awaiting_payment', 'payment_submitted', 'paid', 'shipped',
        'delivered', 'disputed', 'payout_due', 'refund_due'
      )
  ) then
    raise exception 'This listing has a purchase in progress and its stock cannot be changed yet.' using errcode = '22023';
  end if;

  update public.listings
  set weight = p_total_weight,
      available_weight = p_total_weight,
      minimum_purchase_weight = p_minimum_purchase_weight,
      minimum_purchase_unit = selected_listing.unit
  where id = p_listing_id
  returning * into selected_listing;

  return jsonb_build_object(
    'weight', selected_listing.weight,
    'available_weight', selected_listing.available_weight,
    'minimum_purchase_weight', selected_listing.minimum_purchase_weight,
    'minimum_purchase_unit', selected_listing.minimum_purchase_unit
  );
end;
$update_marketplace_listing_inventory$;

revoke all on function public.update_marketplace_listing_inventory(uuid, bigint, numeric, numeric) from public, anon, authenticated;
grant execute on function public.update_marketplace_listing_inventory(uuid, bigint, numeric, numeric) to service_role;

create or replace function public.update_marketplace_seller_listing(
  p_website_user_id uuid,
  p_listing_id bigint,
  p_produce_name text,
  p_weight numeric,
  p_minimum_purchase_weight numeric,
  p_minimum_purchase_unit text,
  p_unit text,
  p_color text,
  p_comment text,
  p_seller_price numeric,
  p_currency text,
  p_country text,
  p_region text,
  p_district text,
  p_street text,
  p_image_path text,
  p_image_gallery_paths text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $update_marketplace_seller_listing_with_minimum_unit$
declare
  minimum_purchase_in_listing_unit numeric;
  result jsonb;
begin
  if p_minimum_purchase_unit is null
    or p_minimum_purchase_unit not in ('kg', 'tons')
    or p_unit is null
    or p_unit not in ('kg', 'tons')
    or p_weight is null
    or p_weight <= 0
    or p_minimum_purchase_weight is null
    or p_minimum_purchase_weight <= 0 then
    raise exception 'Enter a valid minimum purchase quantity and unit.' using errcode = '22023';
  end if;

  minimum_purchase_in_listing_unit := private.convert_marketplace_weight(
    p_minimum_purchase_weight,
    p_minimum_purchase_unit,
    p_unit
  );
  if minimum_purchase_in_listing_unit > p_weight then
    raise exception 'Minimum purchase cannot be greater than available stock.' using errcode = '22023';
  end if;

  update public.listings
  set weight = p_weight,
      available_weight = p_weight,
      minimum_purchase_weight = minimum_purchase_in_listing_unit,
      minimum_purchase_unit = p_unit,
      unit = p_unit
  where id = p_listing_id
    and website_user_id = p_website_user_id;

  result := public.update_marketplace_seller_listing(
    p_website_user_id,
    p_listing_id,
    p_produce_name,
    p_weight,
    minimum_purchase_in_listing_unit,
    p_unit,
    p_color,
    p_comment,
    p_seller_price,
    p_currency,
    p_country,
    p_region,
    p_district,
    p_street,
    p_image_path,
    p_image_gallery_paths
  );

  update public.listings
  set minimum_purchase_weight = p_minimum_purchase_weight,
      minimum_purchase_unit = p_minimum_purchase_unit
  where id = p_listing_id
    and website_user_id = p_website_user_id;

  return result;
end;
$update_marketplace_seller_listing_with_minimum_unit$;

revoke all on function public.update_marketplace_seller_listing(uuid, bigint, text, numeric, numeric, text, text, text, text, numeric, text, text, text, text, text, text, text[]) from public, anon, authenticated;
grant execute on function public.update_marketplace_seller_listing(uuid, bigint, text, numeric, numeric, text, text, text, text, numeric, text, text, text, text, text, text, text[]) to service_role;

update public.marketplace_order_items as item
set inventory_state = 'not_reserved',
    minimum_purchase_weight = private.convert_marketplace_weight(
      listing.minimum_purchase_weight,
      listing.minimum_purchase_unit,
      listing.unit
    )
from public.listings as listing,
     public.marketplace_orders as orders
where item.listing_id = listing.id
  and orders.id = item.order_id
  and item.inventory_state = 'legacy'
  and orders.payment_status in ('awaiting_sellers', 'awaiting_payment')
  and item.status in ('awaiting_seller', 'awaiting_payment');

update public.marketplace_order_items
set status = 'awaiting_payment',
    seller_responded_at = coalesce(seller_responded_at, now())
where status = 'awaiting_seller';

update public.marketplace_orders
set payment_status = 'awaiting_payment',
    payment_deadline = coalesce(payment_deadline, now() + interval '2 hours'),
    total_amount = coalesce((
      select sum(item.total_price)
      from public.marketplace_order_items as item
      where item.order_id = marketplace_orders.id
        and item.status = 'awaiting_payment'
    ), total_amount),
    updated_at = now()
where payment_status = 'awaiting_sellers';

update public.listings as listing
set marketplace_state = 'available',
    is_active = true
where listing.status = 'approved'
  and listing.marketplace_state = 'reserved'
  and listing.available_weight > 0
  and not exists (
    select 1 from public.marketplace_order_items as item
    where item.listing_id = listing.id
      and item.inventory_state = 'legacy'
      and item.status in (
        'awaiting_seller', 'awaiting_payment', 'payment_submitted', 'paid', 'shipped',
        'delivered', 'disputed', 'payout_due', 'refund_due'
      )
  );

do $reserve_existing_awaiting_payment_orders$
declare
  order_row record;
begin
  for order_row in
    select id
    from public.marketplace_orders
    where payment_status = 'awaiting_payment'
    order by created_at, id
    for update
  loop
    perform private.reserve_marketplace_order_stock(order_row.id);
  end loop;
end;
$reserve_existing_awaiting_payment_orders$;

insert into private.marketplace_partial_stock_backfill (id)
values (true)
on conflict (id) do nothing;

notify pgrst, 'reload schema';

commit;
