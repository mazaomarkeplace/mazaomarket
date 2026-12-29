begin;

create index if not exists account_subscriptions_active_account_window_idx
  on public.account_subscriptions (website_user_id, starts_at, expires_at)
  where status = 'active';
create index if not exists account_subscriptions_active_expires_at_idx
  on public.account_subscriptions (expires_at)
  where status = 'active';
create index if not exists website_account_certificates_user_status_idx
  on public.website_account_certificates (website_user_id, status);

create or replace function public.get_admin_website_account_page(
  p_page integer,
  p_page_size integer,
  p_filter text,
  p_search text,
  p_include_admin_fields boolean
)
returns table (
  account_ids uuid[],
  page_number bigint,
  total_count bigint,
  pending_licence_account_count bigint,
  pending_type_change_count bigint,
  submission_counts jsonb
)
language sql
stable
security invoker
set search_path = ''
as $get_admin_website_account_page$
  with parameters as (
    select
      greatest(coalesce(p_page, 1), 1) as requested_page,
      least(greatest(coalesce(p_page_size, 25), 1), 100) as page_size,
      nullif(lower(btrim(coalesce(p_search, ''))), '') as search_term
  ),
  filtered_accounts as materialized (
    select account.id, account.created_at
    from public.website_accounts as account
    cross join parameters
    where
      (
        p_filter = 'all'
        or (p_filter = 'individual_trader' and account.account_type = 'individual_trader')
        or (p_filter = 'farmer_producer' and account.account_type = 'farmer_producer')
        or (p_filter = 'company' and account.account_type = 'company')
        or (p_filter = 'active' and account.is_active)
        or (p_filter = 'deactivated' and not account.is_active)
        or (p_filter = 'approvedLicence' and exists (
          select 1
          from public.website_account_certificates as certificate
          where certificate.website_user_id = account.id
            and certificate.status = 'approved'
        ))
        or (p_filter = 'subscribed' and exists (
          select 1
          from public.account_subscriptions as subscription
          where subscription.website_user_id = account.id
            and subscription.status = 'active'
            and subscription.starts_at <= now()
            and subscription.expires_at > now()
        ))
        or (p_filter = 'notSubscribed' and not exists (
          select 1
          from public.account_subscriptions as subscription
          where subscription.website_user_id = account.id
            and subscription.status = 'active'
            and subscription.starts_at <= now()
            and subscription.expires_at > now()
        ))
        or (p_filter = 'noApprovedLicence'
          and account.account_type <> 'farmer_producer'
          and not exists (
            select 1
            from public.website_account_certificates as certificate
            where certificate.website_user_id = account.id
              and certificate.status = 'approved'
          ))
        or (p_filter = 'licencePending' and exists (
          select 1
          from public.website_account_certificates as certificate
          where certificate.website_user_id = account.id
            and certificate.status = 'pending'
        ))
        or (p_filter = 'accountTypeChangePending'
          and p_include_admin_fields
          and exists (
            select 1
            from public.website_account_type_change_requests as change_request
            where change_request.website_user_id = account.id
              and change_request.status = 'pending'
          ))
      )
      and (
        parameters.search_term is null
        or position(parameters.search_term in lower(concat_ws(
          ' ',
          account.display_name,
          account.username,
          account.id::text,
          case when p_include_admin_fields then account.email end,
          case when p_include_admin_fields then account.phone end,
          case when p_include_admin_fields then account.company_name end,
          case when p_include_admin_fields then account.company_registration_number end,
          case when p_include_admin_fields then account.company_representative_name end
        ))) > 0
      )
  ),
  matched_count as (
    select count(*) as total_count
    from filtered_accounts
  ),
  page_number as (
    select least(
      parameters.requested_page::bigint,
      greatest(ceil(matched_count.total_count::numeric / parameters.page_size)::bigint, 1)
    ) as page
    from matched_count
    cross join parameters
  ),
  page_accounts as (
    select account.id, account.created_at
    from filtered_accounts as account
    order by account.created_at desc, account.id desc
    offset (
      (select page - 1 from page_number) * (select page_size from parameters)
    )
    limit (select page_size from parameters)
  ),
  listing_counts as (
    select
      listing.website_user_id,
      count(*) as total,
      count(*) filter (where listing.status = 'pending') as pending,
      count(*) filter (where listing.status = 'approved') as approved,
      count(*) filter (where listing.status = 'rejected') as rejected
    from public.listings as listing
    join page_accounts on page_accounts.id = listing.website_user_id
    group by listing.website_user_id
  ),
  buying_counts as (
    select
      request.website_user_id,
      count(*) as total,
      count(*) filter (where request.status = 'pending') as pending,
      count(*) filter (where request.status = 'approved') as approved,
      count(*) filter (where request.status = 'rejected') as rejected
    from public.buy_requests as request
    join page_accounts on page_accounts.id = request.website_user_id
    group by request.website_user_id
  ),
  page_submission_counts as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'website_user_id', page_accounts.id,
      'listings', jsonb_build_object(
        'total', coalesce(listing_counts.total, 0),
        'pending', coalesce(listing_counts.pending, 0),
        'approved', coalesce(listing_counts.approved, 0),
        'rejected', coalesce(listing_counts.rejected, 0)
      ),
      'buying_requests', jsonb_build_object(
        'total', coalesce(buying_counts.total, 0),
        'pending', coalesce(buying_counts.pending, 0),
        'approved', coalesce(buying_counts.approved, 0),
        'rejected', coalesce(buying_counts.rejected, 0)
      )
    ) order by page_accounts.created_at desc, page_accounts.id desc), '[]'::jsonb) as counts
    from page_accounts
    left join listing_counts on listing_counts.website_user_id = page_accounts.id
    left join buying_counts on buying_counts.website_user_id = page_accounts.id
  )
  select
    coalesce(
      (select array_agg(page_accounts.id order by page_accounts.created_at desc, page_accounts.id desc) from page_accounts),
      array[]::uuid[]
    ),
    (select page from page_number),
    matched_count.total_count,
    (
      select count(distinct certificate.website_user_id)
      from public.website_account_certificates as certificate
      where certificate.status = 'pending'
    ),
    case when p_include_admin_fields then (
      select count(distinct change_request.website_user_id)
      from public.website_account_type_change_requests as change_request
      where change_request.status = 'pending'
    ) else 0 end,
    page_submission_counts.counts
  from matched_count
  cross join page_submission_counts;
$get_admin_website_account_page$;

revoke all on function public.get_admin_website_account_page(integer, integer, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.get_admin_website_account_page(integer, integer, text, text, boolean)
  to service_role;

commit;
