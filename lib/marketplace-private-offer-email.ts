import "server-only";

import { sendLocalizedEmail } from "@/lib/email-localization";
import { getPublicAppUrl } from "@/lib/public-app-url";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export async function sendMarketplacePrivateOfferEmail(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  offerId: string,
) {
  const claimedAt = new Date().toISOString();
  const claimCutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: offer, error: claimError } = await admin.from("marketplace_private_offers")
    .update({ buyer_offer_email_claimed_at: claimedAt })
    .eq("id", offerId)
    .eq("status", "pending")
    .is("buyer_offer_email_sent_at", null)
    .or(`buyer_offer_email_claimed_at.is.null,buyer_offer_email_claimed_at.lt.${claimCutoff}`)
    .select("id, thread_id, produce_name, total_price, currency")
    .maybeSingle();
  if (claimError) throw claimError;
  if (!offer) {
    const { data: existingOffer, error: existingOfferError } = await admin.from("marketplace_private_offers")
      .select("buyer_offer_email_sent_at")
      .eq("id", offerId)
      .maybeSingle();
    if (existingOfferError) throw existingOfferError;
    return Boolean(existingOffer?.buyer_offer_email_sent_at);
  }

  try {
    const { data: thread, error: threadError } = await admin.from("marketplace_private_offer_threads")
      .select("buyer_id, seller_id")
      .eq("id", offer.thread_id)
      .maybeSingle();
    if (threadError) throw threadError;
    if (!thread) throw new Error("The private-offer thread no longer exists.");

    const { data: accounts, error: accountsError } = await admin.from("website_accounts")
      .select("id, email, username, display_name")
      .in("id", [thread.buyer_id, thread.seller_id]);
    if (accountsError) throw accountsError;
    const buyer = (accounts ?? []).find((account) => account.id === thread.buyer_id);
    const seller = (accounts ?? []).find((account) => account.id === thread.seller_id);
    if (!buyer?.email) throw new Error("The buyer email address is unavailable.");

    const signInUrl = new URL("/", getPublicAppUrl());
    signInUrl.searchParams.set("signin", "1");
    signInUrl.searchParams.set("returnTo", "orders");
    const greetingName = buyer.display_name ?? "buyer";
    const sellerName = seller?.username ?? "—";
    const totalPrice = `${offer.currency} ${Number(offer.total_price).toLocaleString("en-US")}`;

    await sendLocalizedEmail(admin, {
      to: buyer.email,
      templateKey: "buyer_private_offer",
      values: {
        buyerName: greetingName,
        sellerName,
        produceName: offer.produce_name,
        totalPrice,
        signInUrl: signInUrl.toString(),
      },
    });

    const { error: sentUpdateError } = await admin.from("marketplace_private_offers")
      .update({
        buyer_offer_email_sent_at: new Date().toISOString(),
        buyer_offer_email_claimed_at: null,
      })
      .eq("id", offer.id)
      .eq("buyer_offer_email_claimed_at", claimedAt)
      .is("buyer_offer_email_sent_at", null);
    if (sentUpdateError) throw sentUpdateError;
    return true;
  } catch (error) {
    try {
      const { error: releaseError } = await admin.from("marketplace_private_offers")
        .update({ buyer_offer_email_claimed_at: null })
        .eq("id", offer.id)
        .eq("buyer_offer_email_claimed_at", claimedAt)
        .is("buyer_offer_email_sent_at", null);
      if (releaseError) console.error("Could not release failed private offer email claim for retry.", releaseError);
    } catch (releaseError) {
      console.error("Could not release failed private offer email claim for retry.", releaseError);
    }
    throw error;
  }
}
