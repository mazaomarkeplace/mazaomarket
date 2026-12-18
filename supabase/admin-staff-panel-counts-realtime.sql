do $admin_staff_panel_counts_realtime_prerequisites$
begin
  if to_regclass('public.account_subscriptions') is null
    or to_regclass('public.website_account_certificates') is null
    or to_regclass('public.listings') is null
    or to_regclass('public.buy_requests') is null
    or to_regclass('public.staff_members') is null
    or to_regclass('public.staff_member_roles') is null
    or to_regclass('public.staff_roles') is null
    or to_regclass('realtime.messages') is null
    or to_regprocedure('private.is_admin()') is null then
    raise exception 'Apply the subscription, certificate, submission, and staff-management SQL before enabling staff/admin panel-count Realtime.';
  end if;
end;
$admin_staff_panel_counts_realtime_prerequisites$;

create or replace function public.broadcast_admin_staff_panel_count_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $broadcast_admin_staff_panel_count_change$
begin
  perform realtime.send(
    payload := jsonb_build_object('type', tg_argv[1]),
    event := tg_argv[1],
    topic := tg_argv[0],
    private := true
  );
  return null;
end;
$broadcast_admin_staff_panel_count_change$;

revoke all on function public.broadcast_admin_staff_panel_count_change()
  from public, anon, authenticated;
grant execute on function public.broadcast_admin_staff_panel_count_change()
  to service_role;

drop trigger if exists account_subscriptions_broadcast_queue_count
  on public.account_subscriptions;
create trigger account_subscriptions_broadcast_queue_count
  after insert or delete or update of status
  on public.account_subscriptions
  for each row
  execute function public.broadcast_admin_staff_panel_count_change(
    'admin-staff-subscription-queue-count',
    'subscription_queue_changed'
  );

drop trigger if exists listings_broadcast_review_queue_count
  on public.listings;
create trigger listings_broadcast_review_queue_count
  after insert or delete or update of status
  on public.listings
  for each row
  execute function public.broadcast_admin_staff_panel_count_change(
    'admin-staff-seller-review-queue-count',
    'seller_review_queue_changed'
  );

drop trigger if exists buy_requests_broadcast_review_queue_count
  on public.buy_requests;
create trigger buy_requests_broadcast_review_queue_count
  after insert or delete or update of status
  on public.buy_requests
  for each row
  execute function public.broadcast_admin_staff_panel_count_change(
    'admin-staff-buyer-review-queue-count',
    'buyer_review_queue_changed'
  );

drop trigger if exists website_account_certificates_broadcast_queue_count
  on public.website_account_certificates;
create trigger website_account_certificates_broadcast_queue_count
  after insert or delete or update of status
  on public.website_account_certificates
  for each row
  execute function public.broadcast_admin_staff_panel_count_change(
    'admin-staff-account-licence-queue-count',
    'account_licence_queue_changed'
  );

create or replace function private.can_receive_admin_staff_panel_count_updates()
returns boolean
language sql
stable
security definer
set search_path = ''
as $can_receive_admin_staff_panel_count_updates$
  select case realtime.topic()
    when 'admin-staff-subscription-queue-count' then
      private.is_admin()
      or exists (
        select 1
        from public.staff_members as member
        join public.staff_member_roles as assignment on assignment.staff_member_id = member.id
        join public.staff_roles as role on role.id = assignment.role_id
        where member.user_id = (select auth.uid())
          and member.status = 'active'
          and 'subscription_payment_confirmations' = any(role.permissions)
      )
    when 'admin-staff-seller-review-queue-count' then
      private.is_admin()
      or exists (
        select 1
        from public.staff_members as member
        join public.staff_member_roles as assignment on assignment.staff_member_id = member.id
        join public.staff_roles as role on role.id = assignment.role_id
        where member.user_id = (select auth.uid())
          and member.status = 'active'
          and 'seller_submission_reviews' = any(role.permissions)
      )
    when 'admin-staff-buyer-review-queue-count' then
      private.is_admin()
      or exists (
        select 1
        from public.staff_members as member
        join public.staff_member_roles as assignment on assignment.staff_member_id = member.id
        join public.staff_roles as role on role.id = assignment.role_id
        where member.user_id = (select auth.uid())
          and member.status = 'active'
          and 'buyer_submission_reviews' = any(role.permissions)
      )
    when 'admin-staff-account-licence-queue-count' then
      private.is_admin()
      or exists (
        select 1
        from public.staff_members as member
        join public.staff_member_roles as assignment on assignment.staff_member_id = member.id
        join public.staff_roles as role on role.id = assignment.role_id
        where member.user_id = (select auth.uid())
          and member.status = 'active'
          and 'accounts' = any(role.permissions)
      )
    else false
  end;
$can_receive_admin_staff_panel_count_updates$;

revoke all on function private.can_receive_admin_staff_panel_count_updates()
  from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.can_receive_admin_staff_panel_count_updates()
  to authenticated;

drop policy if exists "Admins and authorized staff receive panel count updates"
  on realtime.messages;
create policy "Admins and authorized staff receive panel count updates"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.topic() in (
      'admin-staff-subscription-queue-count',
      'admin-staff-seller-review-queue-count',
      'admin-staff-buyer-review-queue-count',
      'admin-staff-account-licence-queue-count'
    )
    and (select private.can_receive_admin_staff_panel_count_updates())
  );
