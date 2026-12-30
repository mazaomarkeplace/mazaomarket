import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { sendLocalizedEmail } from "@/lib/email-localization";

export async function sendPendingWebsiteAccountTrialReminders(admin: SupabaseClient) {
  const now = new Date();
  const nowIso = now.toISOString();
  const dueBefore = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const reclaimBefore = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
  const { data: accounts, error: accountsError } = await admin.from("website_accounts")
    .select("id, display_name, email, subscription_trial_expires_at")
    .eq("is_active", true)
    .not("subscription_trial_started_at", "is", null)
    .lte("subscription_trial_started_at", nowIso)
    .gt("subscription_trial_expires_at", nowIso)
    .lte("subscription_trial_expires_at", dueBefore)
    .is("subscription_trial_reminder_sent_at", null)
    .or(`subscription_trial_reminder_claimed_at.is.null,subscription_trial_reminder_claimed_at.lt.${reclaimBefore}`)
    .order("subscription_trial_expires_at", { ascending: true })
    .limit(10);
  if (accountsError) throw accountsError;

  let sentCount = 0;
  let emailFailures = 0;
  for (const account of accounts ?? []) {
    const trialEndsAt = account.subscription_trial_expires_at;
    if (!trialEndsAt || !account.email) continue;

    const { data: scheduledPlan, error: scheduledPlanError } = await admin.from("account_subscriptions")
      .select("id")
      .eq("website_user_id", account.id)
      .eq("status", "active")
      .lte("starts_at", trialEndsAt)
      .gt("expires_at", trialEndsAt)
      .limit(1)
      .maybeSingle();
    if (scheduledPlanError) throw scheduledPlanError;
    if (scheduledPlan) continue;

    const claimedAt = new Date().toISOString();
    const { data: claimedAccount, error: claimError } = await admin.from("website_accounts")
      .update({ subscription_trial_reminder_claimed_at: claimedAt })
      .eq("id", account.id)
      .is("subscription_trial_reminder_sent_at", null)
      .or(`subscription_trial_reminder_claimed_at.is.null,subscription_trial_reminder_claimed_at.lt.${reclaimBefore}`)
      .select("id")
      .maybeSingle();
    if (claimError) throw claimError;
    if (!claimedAccount) continue;

    try {
      await sendLocalizedEmail(admin, {
        to: account.email,
        templateKey: "website_account_trial_expiring",
        values: {
          greetingName: account.display_name.trim() || "Mazaomarket user",
          trialEnd: new Date(trialEndsAt).toLocaleString("en-GB", {
            dateStyle: "full",
            timeStyle: "short",
            timeZone: "Africa/Dar_es_Salaam",
          }),
        },
      });
      const { error: sentError } = await admin.from("website_accounts")
        .update({ subscription_trial_reminder_sent_at: new Date().toISOString() })
        .eq("id", account.id)
        .eq("subscription_trial_reminder_claimed_at", claimedAt)
        .is("subscription_trial_reminder_sent_at", null);
      if (sentError) throw sentError;
      sentCount += 1;
    } catch (error) {
      emailFailures += 1;
      const { error: releaseError } = await admin.from("website_accounts")
        .update({ subscription_trial_reminder_claimed_at: null })
        .eq("id", account.id)
        .eq("subscription_trial_reminder_claimed_at", claimedAt)
        .is("subscription_trial_reminder_sent_at", null);
      if (releaseError) console.error(`Could not release trial reminder claim for account ${account.id}.`, releaseError);
      console.error(`Trial expiry reminder failed for account ${account.id}.`, error);
    }
  }

  return { sentCount, emailFailures };
}
