import "server-only";

import { sendGmailEmail } from "@/lib/gmail";
import { getPublicAppUrl } from "@/lib/public-app-url";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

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
    const destination = "Orders & Cart > Offers > Your offers as a buyer";
    const greetingName = buyer.display_name ?? "buyer";
    const sellerName = seller?.username ?? "A seller";
    const totalPrice = `${offer.currency} ${Number(offer.total_price).toLocaleString("en-US")}`;
    const reviewInstruction = `Sign in and open ${destination} to review the product details and quality certificate (if provided), then accept or decline the offer.`;

    await sendGmailEmail({
      to: buyer.email,
      subject: `New private produce offer from ${seller?.username ?? "a Mazaomarket seller"}`,
      text: `Hello ${greetingName},\n\n${sellerName} has sent you a private offer for ${offer.produce_name}. The total price is ${totalPrice}.\n\n${reviewInstruction} Accepting does not charge you; follow the checkout steps to create the order, then submit payment proof for verification from Orders and Cart > Buying.\n\n${signInUrl.toString()}\n\nMazaomarket`,
      html: `<p>Hello ${escapeHtml(greetingName)},</p><p>${escapeHtml(sellerName)} has sent you a private offer for ${escapeHtml(offer.produce_name)}. The total price is ${escapeHtml(totalPrice)}.</p><p>Sign in and open <strong>${escapeHtml(destination)}</strong> to review the product details and quality certificate (if provided), then accept or decline the offer. Accepting does not charge you; follow the checkout steps to create the order, then submit payment proof for verification from Orders and Cart &gt; Buying.</p><p><a href="${escapeHtml(signInUrl.toString())}">Sign in to Mazaomarket</a></p><p>Mazaomarket</p>`,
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
