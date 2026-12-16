create table if not exists public.marketplace_trading_data_reset_cleanup_files (
  bucket_name text not null check (bucket_name in (
    'marketplace-payment-proofs',
    'marketplace-seller-payout-receipts'
  )),
  object_path text not null check (length(object_path) between 1 and 500),
  queued_at timestamptz not null default now(),
  primary key (bucket_name, object_path)
);

alter table public.marketplace_trading_data_reset_cleanup_files enable row level security;
revoke all on public.marketplace_trading_data_reset_cleanup_files from public, anon, authenticated;
grant all on public.marketplace_trading_data_reset_cleanup_files to service_role;

create or replace function public.admin_marketplace_trading_data_reset_fingerprint()
returns text
language sql
security definer
set search_path = ''
as $admin_marketplace_trading_data_reset_fingerprint$
  select md5(
    coalesce((
      select jsonb_agg(to_jsonb(orders) order by orders.id)::text
      from public.marketplace_orders as orders
    ), '[]')
    || E'\n' ||
    coalesce((
      select jsonb_agg(to_jsonb(items) order by items.id)::text
      from public.marketplace_order_items as items
    ), '[]')
    || E'\n' ||
    coalesce((
      select jsonb_agg(to_jsonb(files) order by files.bucket_name, files.object_path)::text
      from public.marketplace_trading_data_reset_cleanup_files as files
    ), '[]')
  );
$admin_marketplace_trading_data_reset_fingerprint$;

revoke all on function public.admin_marketplace_trading_data_reset_fingerprint() from public, anon, authenticated;
grant execute on function public.admin_marketplace_trading_data_reset_fingerprint() to service_role;

create or replace function public.admin_marketplace_trading_data_reset_preview()
returns jsonb
language sql
security definer
set search_path = ''
as $admin_marketplace_trading_data_reset_preview$
  select jsonb_build_object(
    'ordersCount', (select count(*) from public.marketplace_orders),
    'itemsCount', (select count(*) from public.marketplace_order_items),
    'verifiedSalesCount', (
      select count(*)
      from public.marketplace_orders as orders
      join public.marketplace_order_items as items on items.order_id = orders.id
      where orders.payment_status = 'paid'
        and orders.payment_verified_at is not null
        and items.status in ('paid', 'shipped', 'delivered', 'disputed', 'payout_due', 'payout_paid', 'refund_due')
    ),
    'blockedOrderCount', (
      select count(distinct orders.id)
      from public.marketplace_orders as orders
      left join public.marketplace_order_items as items on items.order_id = orders.id
      where orders.payment_status in ('awaiting_sellers', 'awaiting_payment', 'payment_submitted')
        or (orders.payment_status = 'paid' and items.id is null)
        or items.status in (
          'awaiting_seller', 'awaiting_payment', 'payment_submitted', 'paid', 'shipped',
          'delivered', 'disputed', 'payout_due', 'refund_due'
        )
    ),
    'paymentProofCount', (select count(*) from public.marketplace_orders where payment_proof_path is not null),
    'payoutReceiptCount', (select count(*) from public.marketplace_order_items where payout_receipt_path is not null),
    'pendingFileCleanupCount', (select count(*) from public.marketplace_trading_data_reset_cleanup_files)
  );
$admin_marketplace_trading_data_reset_preview$;

revoke all on function public.admin_marketplace_trading_data_reset_preview() from public, anon, authenticated;
grant execute on function public.admin_marketplace_trading_data_reset_preview() to service_role;

create or replace function public.admin_reset_marketplace_trading_data(p_expected_fingerprint text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $admin_reset_marketplace_trading_data$
declare
  deleted_orders bigint;
  deleted_items bigint;
  queued_files bigint;
begin
  lock table public.marketplace_orders, public.marketplace_order_items,
    public.marketplace_trading_data_reset_cleanup_files in access exclusive mode;

  if p_expected_fingerprint is null
    or p_expected_fingerprint <> public.admin_marketplace_trading_data_reset_fingerprint() then
    raise exception 'Marketplace data changed after the backup was downloaded. Download a new backup before clearing it.'
      using errcode = '40001';
  end if;

  if exists (
    select 1
    from public.marketplace_orders as orders
    where orders.payment_status in ('awaiting_sellers', 'awaiting_payment', 'payment_submitted')
       or (
         orders.payment_status = 'paid'
         and not exists (
           select 1 from public.marketplace_order_items as items where items.order_id = orders.id
         )
       )
  ) or exists (
    select 1
    from public.marketplace_order_items as items
    where items.status in (
      'awaiting_seller', 'awaiting_payment', 'payment_submitted', 'paid', 'shipped',
      'delivered', 'disputed', 'payout_due', 'refund_due'
    )
  ) then
    raise exception 'Marketplace data cannot be cleared while orders or payments are active or disputes, deliveries, payouts, or refunds remain unresolved.'
      using errcode = '55000';
  end if;

  insert into public.marketplace_trading_data_reset_cleanup_files (bucket_name, object_path)
  select 'marketplace-payment-proofs', orders.payment_proof_path
  from public.marketplace_orders as orders
  where orders.payment_proof_path is not null
  union
  select 'marketplace-seller-payout-receipts', items.payout_receipt_path
  from public.marketplace_order_items as items
  where items.payout_receipt_path is not null
  on conflict (bucket_name, object_path) do nothing;

  delete from public.marketplace_order_items;
  get diagnostics deleted_items = row_count;

  delete from public.marketplace_orders;
  get diagnostics deleted_orders = row_count;

  select count(*) into queued_files
  from public.marketplace_trading_data_reset_cleanup_files;

  return jsonb_build_object(
    'deletedOrders', deleted_orders,
    'deletedItems', deleted_items,
    'pendingFileCleanupCount', queued_files
  );
end;
$admin_reset_marketplace_trading_data$;

revoke all on function public.admin_reset_marketplace_trading_data(text) from public, anon, authenticated;
grant execute on function public.admin_reset_marketplace_trading_data(text) to service_role;

notify pgrst, 'reload schema';
