export type EmailTemplateDefinition = {
  label: string;
  subject: string;
  body: string;
};

export const emailTemplateCatalog = {
  seller_availability: {
    label: "Seller: confirm product availability",
    subject: "Please confirm availability for order {{orderNumber}}",
    body: `Please sign in to confirm the availability of the following products by {{responseDeadline}} Tanzania time.

Order: {{orderNumber}}
{{orderItems}}

Sign in to Mazaomarket: {{signInUrl}}

After signing in, open Orders and Cart, then select Selling to respond.`,
  },
  buyer_shipment_confirmed: {
    label: "Buyer: shipment sent, receipt already confirmed",
    subject: "A shipment from order {{orderNumber}} has been sent",
    body: `Hello {{buyerName}},

A shipment from order {{orderNumber}} has been sent. Carrier and tracking details: {{tracking}}. You already confirmed receipt. No further action is needed. Mazaomarket will continue processing seller payment.

Items in this shipment ({{itemCount}}):
{{items}}
Pending shipments ({{pendingCount}}):
{{pendingItems}}

Mazaomarket`,
  },
  buyer_shipment_tracking: {
    label: "Buyer: shipment sent with tracking",
    subject: "A shipment from order {{orderNumber}} has been sent",
    body: `Hello {{buyerName}},

A shipment from order {{orderNumber}} has been sent. Carrier and tracking details: {{tracking}}. Sign in and open Orders and Cart > Buying to follow tracking. Confirm receipt only if you have the shipment and everything is okay; report any issue before confirming.

Items in this shipment ({{itemCount}}):
{{items}}
Pending shipments ({{pendingCount}}):
{{pendingItems}}

Mazaomarket`,
  },
  buyer_delivery_receipt_confirmed: {
    label: "Buyer: delivery confirmed after receipt",
    subject: "Delivery update for a shipment from order {{orderNumber}}",
    body: `Hello {{buyerName}},

Carrier delivery was confirmed for a shipment from order {{orderNumber}}. You already confirmed receipt for this shipment, so no further action is needed for it. Mazaomarket will continue processing the seller payment.

This update applies only to this shipment:
{{shipmentContents}}

Other shipment progress in this order ({{otherShipmentCount}} awaiting delivery confirmation):
{{otherShipmentItems}}

Mazaomarket`,
  },
  buyer_delivery_seller_favored: {
    label: "Buyer: delivery issue resolved for seller",
    subject: "Delivery update for a shipment from order {{orderNumber}}",
    body: `Hello {{buyerName}},

The delivery issue for a shipment from order {{orderNumber}} was reviewed and resolved in the seller's favor. Seller payout for this shipment is due. Contact Mazaomarket support if you need more information.

This update applies only to this shipment:
{{shipmentContents}}

Other shipment progress in this order ({{otherShipmentCount}} awaiting delivery confirmation):
{{otherShipmentItems}}

Mazaomarket`,
  },
  buyer_delivery_payout_due: {
    label: "Buyer: delivery response period ended",
    subject: "Delivery update for a shipment from order {{orderNumber}}",
    body: `Hello {{buyerName}},

Carrier delivery was confirmed for a shipment from order {{orderNumber}}. The seven-day response period for this shipment has ended and seller payout is now due. No further action is needed for this shipment.

This update applies only to this shipment:
{{shipmentContents}}

Other shipment progress in this order ({{otherShipmentCount}} awaiting delivery confirmation):
{{otherShipmentItems}}

Mazaomarket`,
  },
  buyer_delivery_action_required: {
    label: "Buyer: confirm receipt or report an issue",
    subject: "Delivery update for a shipment from order {{orderNumber}}",
    body: `Hello {{buyerName}},

Carrier delivery was confirmed for a shipment from order {{orderNumber}}. In Orders and Cart > Buying, confirm receipt only if you have this shipment and everything is okay. If there is a problem, report it before confirming. If you do not confirm receipt or report an issue, seller payout for this shipment becomes due seven days after this delivery confirmation.

This update applies only to this shipment:
{{shipmentContents}}

Other shipment progress in this order ({{otherShipmentCount}} awaiting delivery confirmation):
{{otherShipmentItems}}

Mazaomarket`,
  },
  seller_payout_due: {
    label: "Seller: payout is due",
    subject: "Your payout is due for order {{orderNumber}}",
    body: `Your payout for the following items in order {{orderNumber}} is due:
{{items}}

Total payout due: {{totals}}

The administrator will transfer it to your primary account and record the transaction reference.

Mazaomarket`,
  },
  buyer_payment_verified: {
    label: "Buyer: payment verified",
    subject: "Payment verified for order {{orderNumber}}",
    body: `Hello {{buyerName}},

Your payment for order {{orderNumber}} has been verified. Sellers have been asked to dispatch your available produce. Follow shipping information in Orders and Cart > Buying.

Mazaomarket`,
  },
  seller_dispatch: {
    label: "Seller: dispatch paid order",
    subject: "Payment verified: dispatch order {{orderNumber}}",
    body: `Payment for order {{orderNumber}} is verified. Dispatch all the following produce and record courier tracking in Orders and Cart > Selling:
{{items}}

Buyer: {{buyerName}}
Phone: {{buyerPhone}}
Delivery: {{deliveryAddress}}
Total payout: {{payoutSummary}}

The buyer email is intentionally not included. Sign in at {{signInUrl}}.`,
  },
  buyer_private_offer: {
    label: "Buyer: new private offer",
    subject: "New private produce offer from {{sellerName}}",
    body: `Hello {{buyerName}},

{{sellerName}} has sent you a private offer for {{produceName}}. The total price is {{totalPrice}}.

Sign in and open Orders & Cart > Offers > Your offers as a buyer to review the product details and quality certificate (if provided), then accept or decline the offer. Accepting does not charge you; follow the checkout steps to create the order, then submit payment proof for verification from Orders and Cart > Buying.

{{signInUrl}}

Mazaomarket`,
  },
  website_account_username: {
    label: "Account: username created",
    subject: "Your Mazaomarket username",
    body: `Hello {{greetingName}},

Your Mazaomarket username is {{username}}. Use it with the password you created to sign in.

Mazaomarket`,
  },
  staff_password_reset: {
    label: "Staff: password reset",
    subject: "Reset your Mazaomarket staff password",
    body: `Hello {{displayName}},

Use this secure link to choose a new password for your staff account:

{{actionLink}}

If you did not request this, you can ignore this email.`,
  },
  administrator_password_reset: {
    label: "Administrator: password reset",
    subject: "Reset your Mazaomarket administrator password",
    body: `Hello {{displayName}},

Use this secure link to choose a new password for your Mazaomarket administrator account:

{{actionLink}}

If you did not request this, you can ignore this email.`,
  },
  website_password_reset: {
    label: "Account: password reset",
    subject: "Reset your Mazaomarket password",
    body: `Hello {{displayName}},

Use this one-time link to choose a new Mazaomarket password. It expires in 30 minutes:

{{resetUrl}}

If you did not request this, you can ignore this email.`,
  },
  website_account_email_change: {
    label: "Account: confirm email address change",
    subject: "Confirm your new Mazaomarket email address",
    body: `Hello {{displayName}},

To confirm changing the email address on your Mazaomarket account, open this one-time link. It expires in 30 minutes:

{{confirmationUrl}}

Your account email will not change until you confirm. If you did not request this, ignore this message.`,
  },
  staff_setup_invitation: {
    label: "Staff: setup link resent",
    subject: "Complete your Mazaomarket staff setup",
    body: `Hello {{fullName}},

Your staff account setup is not complete. Use the secure link below to set your password and activate your account:
{{actionLink}}

Your staff username is: {{username}}
Assigned roles: {{assignedRoles}}

If you were not expecting this email, please contact the Mazaomarket administrator.`,
  },
  staff_invitation: {
    label: "Staff: invitation",
    subject: "Your Mazaomarket staff invitation",
    body: `Hello {{fullName}},

You have been invited to join the Mazaomarket staff team.
Your staff username is: {{username}}
Assigned roles: {{assignedRoles}}

Use this username (not your email address) to sign in after setting your password:
{{actionLink}}

If you were not expecting this invitation, please contact the Mazaomarket administrator.`,
  },
  seller_availability_expired: {
    label: "Seller: availability response expired",
    subject: "Availability request expired for order {{orderNumber}}",
    body: `The availability response deadline ({{responseDeadline}} Tanzania time) passed for {{produceName}} in order {{orderNumber}}. This order item was cancelled for the buyer, and the listing has been released back to the public market for other buyers.

Mazaomarket`,
  },
  buyer_product_unavailable_other_confirmed: {
    label: "Buyer: product unavailable, other items ready for payment",
    subject: "Availability update for {{produceName}} · order {{orderNumber}}",
    body: `Hello {{buyerName}},

The seller confirmed that this product is unavailable, so it has been removed from the public market.

No payment is due for this item. You can proceed with payment for the other confirmed items in Orders and Cart > Cart.

View your order history in Orders and Cart > Buying.

Mazaomarket`,
  },
  buyer_product_unavailable_order_cancelled: {
    label: "Buyer: product unavailable, order cancelled",
    subject: "Availability update for {{produceName}} · order {{orderNumber}}",
    body: `Hello {{buyerName}},

The seller confirmed that this product is unavailable, so it has been removed from the public market.

No payment is due for this item. No items in this order were confirmed, so the order is cancelled.

View your order history in Orders and Cart > Buying.

Mazaomarket`,
  },
  buyer_product_unavailable_other_pending: {
    label: "Buyer: product unavailable, other sellers responding",
    subject: "Availability update for {{produceName}} · order {{orderNumber}}",
    body: `Hello {{buyerName}},

The seller confirmed that this product is unavailable, so it has been removed from the public market.

No payment is due for this item. Any other items in this order will be updated as their sellers respond.

View your order history in Orders and Cart > Buying.

Mazaomarket`,
  },
  buyer_seller_no_response_other_confirmed: {
    label: "Buyer: seller did not respond, other items ready for payment",
    subject: "Availability update for {{produceName}} · order {{orderNumber}}",
    body: `Hello {{buyerName}},

The seller did not respond before the deadline. This item has been cancelled for you and released back to the market for other buyers.

No payment is due for this item. You can proceed with payment for the other confirmed items in Orders and Cart > Cart.

View your order history in Orders and Cart > Buying.

Mazaomarket`,
  },
  buyer_seller_no_response_order_cancelled: {
    label: "Buyer: seller did not respond, order cancelled",
    subject: "Availability update for {{produceName}} · order {{orderNumber}}",
    body: `Hello {{buyerName}},

The seller did not respond before the deadline. This item has been cancelled for you and released back to the market for other buyers.

No payment is due for this item. No items in this order were confirmed, so the order is cancelled.

View your order history in Orders and Cart > Buying.

Mazaomarket`,
  },
  buyer_seller_no_response_other_pending: {
    label: "Buyer: seller did not respond, other sellers responding",
    subject: "Availability update for {{produceName}} · order {{orderNumber}}",
    body: `Hello {{buyerName}},

The seller did not respond before the deadline. This item has been cancelled for you and released back to the market for other buyers.

No payment is due for this item. Any other items in this order will be updated as their sellers respond.

View your order history in Orders and Cart > Buying.

Mazaomarket`,
  },
  buyer_order_ready_for_payment: {
    label: "Buyer: order ready for payment",
    subject: "Your order {{orderNumber}} is ready for payment",
    body: `Hello {{buyerName}},

Order {{orderNumber}} is ready for payment. Its items are reserved until {{paymentDeadline}} Tanzania time. Sign in and open Orders and Cart > Cart to submit your payment reference before then.

Mazaomarket`,
  },
  buyer_payment_window_expired: {
    label: "Buyer: payment window closed",
    subject: "Payment window closed for order {{orderNumber}}",
    body: `Hello {{buyerName}},

The two-hour payment window for order {{orderNumber}} has ended. The order is expired and unpaid items have been released back to the market. Add the products to a new order if they are still available.

Mazaomarket`,
  },
  website_account_trial_expiring: {
    label: "Account: free trial ends in about one day",
    subject: "Your Mazaomarket free trial ends soon",
    body: `Hello {{greetingName}},

Your free trial is scheduled to end on {{trialEnd}} Tanzania time. The trial covers the subscription requirement only; account, licence, approval, and other marketplace requirements still apply.

After the trial ends, you will need an active paid plan to continue subscription-gated buying and selling. To avoid interruption, if you have not already requested a plan, sign in and open My Profile > Subscriptions. Choose a plan, pay using the account details shown there, and submit your payment details for administrator confirmation. If you have already submitted payment, check that the administrator has confirmed it.

If your payment is confirmed before the trial ends, your paid plan will begin when the trial ends. If it is confirmed later, subscription access will resume after confirmation.

Mazaomarket`,
  },
} satisfies Record<string, EmailTemplateDefinition>;

export type EmailTemplateKey = keyof typeof emailTemplateCatalog;

export type EmailTemplateTranslation = {
  template_key: EmailTemplateKey;
  swahili_subject: string;
  swahili_body: string;
  updated_at?: string;
};
