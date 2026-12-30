import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export function isWebsiteAccountTrialActive(
  trial: { subscription_trial_started_at?: string | null; subscription_trial_expires_at?: string | null },
  now = new Date(),
) {
  const trialStart = trial.subscription_trial_started_at
    ? Date.parse(trial.subscription_trial_started_at)
    : Number.NaN;
  const trialEnd = trial.subscription_trial_expires_at
    ? Date.parse(trial.subscription_trial_expires_at)
    : Number.NaN;
  const nowMs = now.getTime();
  return Number.isFinite(trialStart) && Number.isFinite(trialEnd) &&
    trialStart <= nowMs && trialEnd > nowMs;
}

export async function hasWebsiteSubscriptionAccess(
  admin: SupabaseClient,
  websiteAccountId: string,
  now = new Date(),
) {
  const nowIso = now.toISOString();
  const [{ data: account, error: accountError }, { data: subscription, error: subscriptionError }] = await Promise.all([
    admin.from("website_accounts")
      .select("is_active, subscription_trial_started_at, subscription_trial_expires_at")
      .eq("id", websiteAccountId)
      .maybeSingle(),
    admin.from("account_subscriptions")
      .select("id")
      .eq("website_user_id", websiteAccountId)
      .eq("status", "active")
      .lte("starts_at", nowIso)
      .gt("expires_at", nowIso)
      .limit(1)
      .maybeSingle(),
  ]);
  if (accountError) throw accountError;
  if (subscriptionError) throw subscriptionError;

  return Boolean(account?.is_active && (subscription || isWebsiteAccountTrialActive(account, now)));
}
