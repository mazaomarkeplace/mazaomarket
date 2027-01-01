import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(root, "app");
const outputPath = path.join(root, "lib", "public-translation-catalog.ts");
const customerUiFiles = new Set([
  "app/bank-information-panel.tsx",
  "app/commerce-panel.tsx",
  "app/marketplace.tsx",
  "app/private-offer-form.tsx",
  "app/reset-password/reset-password-form.tsx",
  "app/staff-task-claim.tsx",
  "app/support-inbox.tsx",
  "app/welcome-hero.tsx",
]);
const customerApiFiles = new Set([
  "app/api/admin/support/route.ts",
  "app/api/admin/website-account-type-change-requests/route.ts",
  "app/api/auth/website-account/contact/route.ts",
  "app/api/auth/website-account/nin/route.ts",
  "app/api/auth/website-account/type-change-request/route.ts",
  "app/api/auth/website-account/route.ts",
  "app/api/auth/website-login/route.ts",
  "app/api/auth/website-password-reset/complete/route.ts",
  "app/api/auth/website-password-reset/route.ts",
  "app/api/auth/website-session/route.ts",
  "app/api/commerce/payment-proof/route.ts",
  "app/api/commerce/route.ts",
  "app/api/marketplace-produce-stats/route.ts",
  "app/api/marketplace-offers/route.ts",
  "app/api/support/[id]/route.ts",
  "app/api/support/route.ts",
  "app/api/staff/task-claims/route.ts",
  "app/api/subscriptions/route.ts",
  "app/api/website-bank-information/route.ts",
  "app/api/website-certificates/route.ts",
  "app/api/website-drafts/route.ts",
  "app/api/website-submissions/route.ts",
]);
const translatableAttributes = new Set(["alt", "aria-description", "aria-label", "placeholder", "title"]);
const inlineJsxTags = new Set(["a", "abbr", "b", "br", "code", "em", "i", "kbd", "mark", "q", "s", "small", "span", "strong", "sub", "sup", "u", "var"]);
const messageCallNames = new Set(["onError", "onMessage", "onNotice", "setError", "setMessage", "setNotice"]);
const templateTokenPattern = /\{\{value\d+\}\}/gi;
const phrases = new Set();
let sourceFile;

const menuAndFooterPhrases = [
  "YOUR ACCOUNT",
  "Selling",
  "Loading produce…",
  "On market",
  "Buying",
  "Loading requests…",
  "requests",
  "My submissions",
  "Orders and Cart",
  "My Profile",
  "One-time email edit",
  "One-time phone edit",
  "One-time payout edit",
  "One-time account type change request",
  "Enabled; automatically locks after the user saves.",
  "Enabled; automatically locks after the user submits a request.",
  "Enabled; locks after the new email is verified.",
  "Disabled; the six-month lock applies.",
  "Disabled; an admin must enable it.",
  "Allow one email address change for {{value1}}? The new address must be verified.",
  "Allow one phone number change for {{value1}}? The permission locks after the user saves.",
  "Allow one email address update for {{value1}}",
  "Allow one phone number update for {{value1}}",
  "Allow one account type change request for {{value1}}",
  "Allow {{value1}} to submit one account type change request? The permission will lock after submission, and admin review is still required.",
  "One-time email edit enabled for {{value1}}.",
  "One-time phone edit enabled for {{value1}}.",
  "One-time account type change request enabled for {{value1}}.",
  "Account type change request access disabled for {{value1}}.",
  "Could not update account type change request access.",
  "Email editing disabled for {{value1}}.",
  "Phone editing disabled for {{value1}}.",
  "New email address",
  "Send verification link",
  "Sending…",
  "A verification link was sent to your new email. Your account email will change after you confirm it.",
  "New phone number",
  "Save phone number",
  "Saving…",
  "Your phone number was updated.",
  "Help / Contact support",
  "Sign out",
  "About Mazaomarket",
  "User Guide & FAQ",
  "Buyer & Seller Guide",
  "Frequently Asked Questions",
  "Account creation suspended",
  "Create account",
  "Sign in",
  "Language",
  "English",
  "Swahili",
  "One account. Buy or sell.",
  "FAQ",
  "Terms and Conditions",
  "Privacy and Security",
  "Contact:",
  "Call",
  "Chat on WhatsApp",
  "Email",
  "Checking market hours",
  "Checking market hours…",
  "Market status unavailable",
  "Market open",
  "Market closed",
  "Tanzania time",
  "Please try again shortly.",
  "Today's hours are unavailable.",
  "No upcoming opening is scheduled.",
  "Reopens {{value1}} Tanzania time",
];

const accountAccessPhrases = [
  "Join the market.",
  "Account creation is suspended for now. Please try again later.",
  "Choose the type of account you want to create.",
  "Create your Company Account to buy, sell, or both.",
  "Create your Farmer/Producer Account. A business licence is not required.",
  "Create your Individual Trader Account to buy, sell, or both.",
  "Farmer/Producer Account",
  "For farmers selling produce they grow; no business licence required.",
  "Choose this account",
  "Individual Trader Account",
  "For individuals who buy and resell produce.",
  "Company Account",
  "For company business.",
  "For companies engaged in agricultural produce trading.",
  "Use this account to buy, sell, or both. Seller features require an approved business licence.",
  "Change account type",
  "First name",
  "Middle name",
  "Surname",
  "Sex",
  "Choose an option",
  "Male",
  "Female",
  "Prefer not to say",
  "Tanzania National Identification Number (NIN)",
  "Enter your 20-digit Tanzania NIDA NIN.",
  "20 digits",
  "Company name",
  "Registration number (TIN or BRELA Registration Number)",
  "Company representative name",
  "Company phone number",
  "Company email address",
  "Country of Registration",
  "Business Address/street",
  "Privacy and Security Policy",
  "Creating account…",
  "We’ll email your username to the email address you provide.",
  "Read the Buyer & Seller Guide",
  "Already registered?",
  "Already registered? Sign in",
  "WELCOME BACK",
  "Good to see you.",
  "Sign in with your Mazaomarket username. Email addresses cannot be used to sign in.",
  "Username",
  "Password",
  "Signing in…",
  "Forgot your password?",
  "ACCOUNT RECOVERY",
  "Reset your password.",
  "Enter your username and registered email. If both match an eligible account, we’ll email a secure reset link. We never email passwords.",
  "Registered email address",
  "Email reset link",
  "Sending link…",
  "Remembered your password?",
  "Remembered your password? Sign in",
  "If the username and email match an active account, a password reset link will be sent.",
  "Could not request a password reset.",
  "Account creation is currently suspended",
  "New to the market?",
  "New to the market? Create account",
  "Choose an account type before continuing.",
  "Accept the Terms and Conditions and Privacy and Security Policy before creating an account.",
  "Account creation is unavailable until the account service is connected.",
  "Account created. Your username has been sent to {{value1}}. Sign in to continue.",
  "Account creation failed.",
  "Sign in with your username. Email addresses cannot be used to sign in.",
  "Website sign-in returned an invalid response.",
  "Username sign-in returned an invalid response.",
  "Username or password is incorrect.",
  "Sign-in failed.",
  "Signed in successfully.",
  "Complete your account details to continue.",
  "Signed in, but some account data could not be loaded: {{value1}}",
  "Signed in to the admin account.",
  "Signed in to the staff account.",
  "Signed in as {{value1}}.",
];

const signOutDialogPhrases = [
  "ACCOUNT",
  "Close dialog",
  "Sign out?",
  "Are you sure you want to sign out?",
  "Cancel",
  "Sign out",
  "Signing out…",
];

const submitRequestPhrases = [
  "Submit a request.",
  "Edit your request.",
  "Eligible requests publish automatically after your active account subscription is confirmed.",
  "An admin must approve the request before it appears on the market.",
  "Farmer/Producer accounts can view buyer requests and send private offers, but cannot post buying requests.",
  "Unit",
  "e.g. Beans",
  "e.g. 25–50",
  "e.g. Red kidney beans",
  "e.g. Grade 1",
  "Other details (optional)",
  "e.g. Unprocessed, dried, milled, or other relevant details",
  "Total offer price",
  "Contact details",
  "Use my account details",
  "Prefill the form with your saved account information.",
  "Enter different details",
  "Provide another name, location, email, or phone number.",
  "These account details are read-only. Choose Enter different details to edit them.",
  "Buyer name",
  "Location",
  "City, region",
  "Email address",
  "Phone number",
  "Submit for approval",
  "Post on Market",
  "Resubmit for approval",
  "Submitting request…",
  "Updating request…",
  "Posting…",
  "Not available for Farmer/Producer accounts",
];

const sellProducePhrases = [
  "Submit a listing.",
  "Edit your listing.",
  "Eligible listings publish automatically after your active account subscription is confirmed. Farmer/Producer accounts do not require a business licence.",
  "Eligible listings publish automatically. An approved seller licence and active account subscription are still required.",
  "An admin must approve the listing before it appears on the market. Farmer/Producer accounts do not require a business licence.",
  "An admin must approve the listing before it appears on the market.",
  "e.g. Maize",
  "e.g. White maize",
  "Add any other useful product information",
  "Total available stock",
  "Minimum purchase quantity",
  "Dispatch time (calendar days)",
  "1 calendar day",
  "2 calendar days",
  "3 calendar days",
  "How many calendar days you need to prepare and send the order after receiving it.",
  "This existing listing uses a discontinued unit. Enter its weight again in kg or t before resubmitting.",
  "Your price per kg",
  "Your price per ton",
  "Choose product photo",
  "Replace product photo",
  "Add product photo",
  "Add or replace additional product photos",
  "Replace up to two additional product photos",
  "Add up to two additional product photos",
  "Saving additional photos…",
  "Replace additional photos",
  "Add more photos",
  "Remove selected photos",
  "Resubmitting listing…",
  "Submitting for approval…",
  "Posting…",
];

const cartAndOrdersPhrases = [
  "Private produce offers",
  "Search private offers",
  "Product, seller, or request number",
  "Filter private offers by status",
  "All offers",
  "Open",
  "Closed",
  "Clear closed offers",
  "Your offers as a buyer",
  "Your offers as a seller",
  "Buyer request",
  "View request vs. offer comparison",
  "View request vs. offer comparison →",
  "Seller @{{value1}}",
  "Buyer · Request #{{value1}}",
  "Seller · Request #{{value1}}",
  "No private produce offers yet. You can send offers to buyer requests directly from the market.",
  "My cart",
  "Add to cart",
  "Items to order",
  "Search cart",
  "Filter cart by market status",
  "All items",
  "Currently listed",
  "Unavailable",
  "Listed",
  "Reserved",
  "Refresh needed",
  "Update quantity",
  "View photos",
  "Variety:",
  "Available:",
  "Min order:",
  "Grade:",
  "Price:",
  "Location:",
  "Location not provided",
  "Refresh stock",
  "Remove",
  "Remove unavailable item from cart",
  "You are ordering",
  "For the total price of",
  "Change quantity",
  "Enter a quantity from {{value1}} to {{value2}} {{value3}}.",
  "Listing no longer available",
  "This item can no longer be ordered.",
  "No cart items match your search and status filter.",
  "Delivery and order form",
  "Items included in this order",
  "Buying orders",
  "Track payment, delivery, and completed purchases.",
  "Search buying orders",
  "Order number or product",
  "Filter buying orders by status",
  "All statuses",
  "Active orders",
  "Buying history",
  "Selling orders",
  "Confirm product availability, dispatch paid orders, and track payouts.",
  "Search selling orders",
  "Filter selling orders by status",
  "Selling history",
  "Load older orders",
  "Loading…",
  "Clear all buying history",
  "Clear all selling history",
  "No active buying orders.",
  "No completed or closed orders yet.",
  "Cart",
  "Offers",
  "cart",
  "offer",
  "offers",
  "buying active",
  "selling active",
  "active buying orders",
  "active selling orders",
  "buying history orders",
  "selling history orders",
  "{{value1}} shown · {{value2}} total",
  "Cart total",
  "item",
  "items",
  "Checkout paused",
  "An active subscription is required to check out. Your cart is saved until you subscribe.",
  "View subscription options",
  "No active buying orders match your search and status filter.",
  "No active buying orders. Orders awaiting payment are in Cart.",
  "No active selling orders match your search and status filter.",
  "No active selling orders.",
  "Some older active orders are outside the recent list. Open Buying order history and load older orders to find them.",
  "Some older active orders are outside the recent list. Open Selling order history and load older orders to find them.",
  "Close offer panel",
  "New private-offer purchases are paused. You can still decline this offer.",
  "Order total",
  "Ship this Order",
  "Private offer sent, and the buyer was notified by email.",
  "Private offer sent. The buyer’s email notification is queued for delivery or automatic retry.",
  "Cancel accepted offer",
  "Cancel this accepted offer and make your buyer request available for new offers again?",
  "Clear all closed private offers from your view?",
  "Close offer",
  "Close this private offer? No more offers or revised attempts can be sent.",
  "Delete this closed private offer from your view?",
  "Withdraw offer",
  "Withdraw this offer? The buyer will no longer be able to accept it.",
  "Confirm your delivery details to create the order. The seller must confirm availability before the payment window begins.",
  "The seller confirmed availability when sending this offer. Confirm your delivery details to create the order; the payment deadline starts after checkout.",
  "The seller confirmed availability with this offer. Confirming your delivery details starts the payment window.",
  "The seller will confirm availability after checkout.",
  "1 cart item has been inactive for 24 hours. Refresh available items to confirm current stock, and remove items that are no longer listed.",
  "{{value1}} cart items have been inactive for 24 hours. Refresh available items to confirm current stock, and remove items that are no longer listed.",
  "Seller’s offer — buyer should pay a total of:",
  "Private offer",
  "Private produce offer",
  "Offer {{value1}} details",
  "OFFERS AS BUYER",
  "OFFERS AS SELLER",
  "Send a new offer",
  "Send a revised offer",
];

const supportInboxPhrases = [
  "Account",
  "Administrator",
  "Subscription",
  "Payment",
  "Product listing",
  "Order",
  "Other",
  "Support inbox",
  "Your support",
  "Submit request",
  "Staff session expired. Sign in again.",
  "Could not update task availability.",
  "Could not refresh task availability.",
  "Could not load task availability.",
  "You are handling this task",
  "Claimed",
  "Release task",
  "Updating…",
  "Release",
  "Try to claim task",
  "Checking…",
  "Try",
  "Try claim",
  "Claim task",
  "Claiming…",
  "Claim",
  "Being handled by {{value1}}",
  "With {{value1}}",
  "With Another staff member",
  "Being handled by Another staff member",
  "This task is being handled by another staff member.",
  "User",
  "You",
  "Select a conversation or choose one from the inbox.",
  "Select a conversation or create a new support request.",
  "Open",
  "Admin replied",
  "Waiting for user",
  "Resolved",
  "Are you sure you want to submit this support request?",
  "Permanently delete this support request, including all messages and attachments, for everyone? This cannot be undone.",
  "Remove this support request from your inbox? Support staff will still be able to see it.",
  "Permanently delete this message for everyone? This cannot be undone.",
  "Permanently delete {{value1}} selected messages for everyone? This cannot be undone.",
  "Hide this message from your inbox? Support staff will still be able to see it.",
  "Hide {{value1}} selected messages from your inbox? Support staff will still be able to see them.",
  "This support conversation is no longer available. The inbox has been refreshed.",
  "This support request is no longer available.",
  "This support conversation had already been deleted.",
];

const myProfilePhrases = [
  "Back to My Profile",
  "Account details",
  "Account name",
  "Account type",
  "Request account type change",
  "Account type change requests are not currently enabled for your account.",
  "Your account and history stay the same. The change takes effect only after an administrator approves it.",
  "Loading your latest request…",
  "Your account type change request is pending admin review.",
  "Your account type change request is invalid.",
  "The submitted account type change request is invalid.",
  "Your latest account type change request was approved.",
  "Your latest account type change request was rejected.",
  "Your latest account type change request was cancelled.",
  "Dismiss result",
  "Dismissing…",
  "Admin response:",
  "Reason:",
  "Current account type:",
  "Requested account type:",
  "Reason for change:",
  "Cancel request",
  "Cancelling request…",
  "Choose the account type you want to request.",
  "New account type",
  "Farmer/Producer accounts cannot post buying requests. Their existing approved buying requests will be hidden while this account type is active.",
  "Individual Trader accounts need an approved trader licence and Company accounts need an approved business licence for seller features. Farmer/Producer accounts are licence-exempt for seller features.",
  "Reason for change",
  "Explain why you want to change your account type.",
  "Submitting request…",
  "Submit request",
  "Could not load your account type change request.",
  "Could not submit your account type change request.",
  "Could not cancel your account type change request.",
  "Enter a reason for changing your account type, up to 1000 characters.",
  "Enter valid account type change details.",
  "Choose a valid account type.",
  "Your account could not be found.",
  "Your current account type is unavailable.",
  "An active account is required to request an account type change.",
  "Complete your personal account details before requesting this change.",
  "Sign in to view your account type change request.",
  "Sign in again before submitting your request.",
  "Sign in again before cancelling your request.",
  "Add a rejection reason before rejecting this request.",
  "Approve this account type change? Seller permissions will follow the new type, and licence approval remains a separate requirement.",
  "This account type change request is no longer pending.",
  "The account for this request no longer exists.",
  "The account type changed after this request was submitted. Refresh the account before reviewing it.",
  "This seller's licence is no longer approved for marketplace sales.",
  "Enter a rejection reason of 1 to 1000 characters.",
  "Check the company details and try again.",
  "Check your personal details and try again.",
  "Enter your first name, surname, sex, and 20-digit Tanzania NIN.",
  "Enter your company name, registration number, and representative name.",
  "There is no pending account type change request to cancel.",
  "Not available",
  "Not provided",
  "Sign in to view your account details.",
  "Manage your bank details and subscription.",
  "Manage your bank details, subscription, and licence.",
  "My licence",
  "Seller/buyer subscription",
  "Subscription status",
  "Loading subscription status…",
  "Could not load subscription status.",
  "Free trial · {{value1}} days",
  "Paid plan scheduled · {{value1}} month",
  "Paid plan scheduled · {{value1}} months",
  "Not subscribed",
  "Started",
  "Starts",
  "Ends",
  "An active subscription is required for your approved listings and buying requests to appear on the market, to add products to your cart, and to check out. An active free trial temporarily covers subscription checks only; all account, licence, approval, and other requirements remain. Paid plans begin when an administrator confirms payment, or at your trial end if confirmed during the trial.",
  "Could not load subscription options.",
  "Could not request this subscription.",
  "Subscription requested. Your plan starts after the admin confirms your payment.",
  "{{value1}} month",
  "{{value1}} months",
  "Loading subscription options…",
  "Could not load subscription information",
  "Try again",
  "Payment methods and instructions",
  "Account holder name: {{value1}}",
  "Account number / payment number: {{value1}}",
  "No payment methods have been added yet. Please check back later.",
  "Additional instructions",
  "Subscription active · {{value1}} month",
  "Subscription active · {{value1}} months",
  "Free trial active · {{value1}} days",
  "Free trial ended · {{value1}} days",
  "{{value1}} day remaining",
  "{{value1}} days remaining",
  "Started {{value1}} Tanzania time · Expires {{value2}} Tanzania time",
  "Started {{value1}} Tanzania time · Ends {{value2}} Tanzania time",
  "The trial covers subscription checks only. Account status, licences, approvals, and other requirements still apply.",
  "Paid {{value1}}",
  "Next subscription scheduled · {{value1}} month",
  "Next subscription scheduled · {{value1}} months",
  "Starts {{value1}} Tanzania time · Expires {{value2}} Tanzania time",
  "Your current subscription remains active until its expiry. Paid {{value1}}.",
  "Your free trial continues until {{value1}} Tanzania time. Paid {{value2}}.",
  "Payment awaiting admin confirmation",
  "{{value1}} month · {{value2}} · Requested {{value3}} Tanzania time",
  "{{value1}} months · {{value2}} · Requested {{value3}} Tanzania time",
  "Payment reference number: {{value1}}",
  "Your subscription period starts after the admin confirms the payment.",
  "If confirmed before your trial ends, the paid plan starts when the trial ends. If confirmed later, it starts after confirmation.",
  "Subscription requested. Your trial continues until it ends; if payment is confirmed before then, your paid plan starts at that time.",
  "Your subscription has expired",
  "Subscription request rejected — you are not subscribed",
  "It expired {{value1}} Tanzania time.",
  "Admin’s reason: {{value1}}",
  "The rejection ends that payment request. Submit a corrected request with a new payment reference and receipt.",
  "Current plan",
  "Scheduled plan",
  "Awaiting confirmation",
  "Already subscribed",
  "Already scheduled",
  "Choose plan",
  "Choose USD",
  "After paying {{value1}}, enter the transaction reference and attach the receipt.",
  "Payment reference number",
  "Payment receipt (PDF, JPEG, or PNG)",
  "Attach payment receipt",
  "Attach a receipt",
  "Maximum file size: 4 MB.",
  "Submitting…",
  "Submit for confirmation",
  "Cancel",
  "No subscription plans are available yet. Please check again later.",
  "SELLER VERIFICATION",
  "Your licence",
  "Business licence",
  "Trader licence",
  "An approved business licence is required to list produce or send private offers.",
  "An approved trader licence is required to list produce or send private offers.",
  "Not submitted",
  "pending",
  "approved",
  "rejected",
  "You can submit a BRELA certificate, a TIN certificate, or another relevant business document.",
  "Could not submit the licence.",
  "Licence received by the admin for verification.",
  "Bank Account",
  "Mobile Money",
  "Lipa Number",
  "Important:",
  "After saving, payout information cannot be edited or deleted for six (6) months unless an administrator grants a one-time edit. Verify all methods and choose the primary method carefully.",
  "You can edit these details after",
  "unless an administrator grants a one-time edit.",
  "Bank Name",
  "Mobile Network / Provider",
  "Lipa Number Provider",
  "Account Holder Name",
  "Registered Name",
  "Business / Registered Name",
  "Bank Account Number",
  "Mobile Money Phone Number",
  "Lipa / Till / Paybill Number",
  "Maximum of 3 payout methods. Remove extras before saving.",
  "Maximum of 3 payout methods. Remove one to add another.",
  "Add another payout method",
  "Add a payout method",
  "Payout information first added:",
  "Saving…",
  "Save payout information",
  "Save payout methods",
  "· Primary",
  "Pending review",
  "Type change pending",
  "Account type change request",
  "Current account type",
  "Requested account type",
  "Approved",
  "Rejected",
  "Cancelled",
  "Previous account type:",
  "Approved on:",
  "Rejected on:",
  "Cancelled on:",
  "Approval date unavailable.",
  "Decision date unavailable.",
  "Reason for change",
  "Requested company details",
  "Requested personal details",
  "Company name:",
  "Registration number:",
  "Representative:",
  "Account name:",
  "Sex:",
  "NIN:",
  "Rejection reason (required)",
  "Approving…",
  "Approve account type change",
  "Rejecting…",
  "Reject request",
  "Account type change approved.",
  "Account type change request rejected.",
];

const mySubmissionsPhrases = [
  "Your submissions",
  "Pending items are waiting for required account eligibility checks and will publish automatically when eligible. Rejected items can be edited or deleted.",
  "Pending items are waiting for admin review. Rejected items can be edited or deleted.",
  "Search submissions by product",
  "Search submissions",
  "Filter submissions",
  "All",
  "Seller listing",
  "Pending reason: {{value1}}",
  "Pending reason: Your submission is waiting for admin review.",
  "Pending reason: To publish automatically, you still need: active account subscription.",
  "Pending reason: To publish automatically, you still need: approved trader licence.",
  "Pending reason: To publish automatically, you still need: approved business licence.",
  "Pending reason: To publish automatically, you still need: approved trader licence, active account subscription.",
  "Pending reason: To publish automatically, you still need: approved business licence, active account subscription.",
  "Pending reason: All account requirements are met. This submission will publish automatically.",
  "Admin message: {{value1}}",
  "Loading submission…",
  "Edit",
  "Deleting…",
  "You have no pending or rejected submissions.",
  "No submissions match your search and status filter.",
  "Showing {{value1}}–{{value2}} of {{value3}} submissions",
  "Page {{value1}} of {{value2}}",
  "Market price: {{value1}}",
  "Seller receives {{value1}} · Mazaomarket fee {{value2}} ({{value3}}% fee)",
  "Could not load your submissions.",
  "Permanently delete this produce listing for {{value1}}? Only an available listing that is not in a cart or order can be deleted. This cannot be undone.",
  "Permanently delete this buyer request for {{value1}}? Only a request with no seller offer or purchase activity can be deleted. This cannot be undone.",
  "This submission is no longer available to edit.",
  "This submission is still waiting for review and cannot be edited yet.",
  "Could not load the latest submission. Please try again.",
  "Sign in as the account that owns this post to delete it.",
  "The post could not be deleted.",
  "The post was deleted, but its produce photo could not be removed from storage.",
  "The post was deleted, but its additional produce photos could not be removed from storage.",
  "The post was deleted, but its produce photo and additional produce photos could not be removed from storage.",
  "The post was deleted, but marketplace listings could not be refreshed.",
  "Post permanently deleted.",
  "This produce listing no longer exists or does not belong to your account.",
  "This produce listing is in a buyer cart. It cannot be changed or deleted until it is removed from the cart.",
  "This produce listing is linked to an order and cannot be changed or deleted.",
  "This produce listing is reserved or unavailable, so it cannot be changed or deleted.",
  "This produce listing can no longer be changed or deleted.",
  "This buyer request no longer exists or does not belong to your account.",
  "A seller has already started a private offer for this request. It cannot be changed or deleted.",
  "This buyer request can no longer be changed or deleted.",
];

const myBuyingRequestsPhrases = [
  "BUYING",
  "My buying requests",
  "Your approved requests on the market. Sellers with matching produce can send you offers.",
  "Search your buying requests",
  "Search produce or location",
  "Loading your buying requests…",
  "Temporarily unavailable",
  "Looking to buy",
  "Produce: {{value1}}",
  "Quantity:",
  "Offer:",
  "Variety:",
  "Other details:",
  "Grade:",
  "Location:",
  "A seller has already started a private offer for this request.",
  "Product name",
  "Weight",
  "Unit",
  "Kilograms (kg)",
  "Tons (t)",
  "Variety (optional)",
  "Grade (optional)",
  "Other details (optional)",
  "e.g. Unprocessed, dried, milled, or other relevant details",
  "Total offer price",
  "Currency",
  "Saving…",
  "Save changes",
  "Cancel",
  "Close editor",
  "Edit request",
  "Deleting…",
  "Delete permanently",
  "You have no approved buying requests.",
  "No requests match your search.",
  "Showing {{value1}}–{{value2}} of {{value3}} requests",
  "Previous",
  "Page {{value1}} of {{value2}}",
  "Next",
  "This request cannot be changed while it is involved in a purchase.",
  "This post cannot be changed while it is involved in a purchase.",
  "USD is disabled. Select TSh to update this request.",
  "Enter valid request details, quantity, offer, currency, and location.",
  "Buyer request updated.",
  "Sign in as the account that owns this request to edit it.",
  "The buyer request could not be updated.",
  "The request was updated, but its details could not be displayed.",
  "Buyer request updated, but marketplace listings could not be refreshed.",
  "The request could not be updated. Please try again.",
  "Only a buyer request can have its details updated here.",
  "This buyer request no longer exists or does not belong to your account.",
  "This buyer request can no longer be changed or deleted.",
  "Permanently delete this buyer request for {{value1}}? Only a request with no seller offer or purchase activity can be deleted. This cannot be undone.",
  "Could not load your approved market items.",
  "The selected post type is invalid.",
  "Sign in as the account that owns this post to delete it.",
  "The post could not be deleted.",
  "The post was deleted, but marketplace listings could not be refreshed.",
  "Post permanently deleted.",
  "Enter valid buyer request details.",
  "Only an approved market request can be changed.",
  "A seller has already started a private offer for this request. It cannot be changed or deleted.",
  "Enter an offer within the supported range.",
];

const mySellingListingsPhrases = [
  "SELLING",
  "My produce listings",
  "Your active, approved listings on the market. Manage price and stock, or remove an available listing.",
  "Search your selling listings",
  "Search produce or location",
  "Loading your selling listings…",
  "On market",
  "Available: {{value1}} {{value2}}",
  "Min order: {{value1}} {{value2}}",
  "Variety: {{value1}}",
  "Your price: {{value1}} per {{value2}}",
  "Market price: {{value1}} per {{value2}}",
  "Market fee: {{value1}} ({{value2}}%)",
  "Location: {{value1}}",
  "This product is reserved or unavailable.",
  "This product is in a buyer's cart.",
  "This product is linked to an order.",
  "View {{value1}} photos",
  "{{value1}} listing",
  "View photos ({{value1}})",
  "Edit listing",
  "Deleting…",
  "Delete permanently",
  "You have no approved produce listings on the market.",
  "No listings match your search.",
  "Showing {{value1}}–{{value2}} of {{value3}} listings",
  "Previous",
  "Page {{value1}} of {{value2}}",
  "Next",
  "This listing cannot be changed while it is involved in a purchase.",
  "Sign in as the account that owns this listing to edit it.",
  "Select a dispatch time of 1, 2, or 3 calendar days.",
  "Select valid units for the listing, minimum purchase, and price.",
  "Select a valid currency for the price.",
  "USD is disabled. Select TSh to update this listing.",
  "Enter valid product details, stock, price, and complete location details.",
  "The listing photo editor is not ready. Close and reopen the listing editor.",
  "Listing updated.",
  "The listing could not be updated.",
  "The listing was updated, but marketplace listings could not be refreshed.",
  "The listing was updated, but replaced photos could not be removed from storage.",
  "Choose a primary photo under 5 MB.",
  "The primary photo could not be processed.",
  "Choose no more than {{value1}} additional photo.",
  "Choose no more than {{value1}} additional photos.",
  "Choose additional photos under 5 MB each.",
  "An additional photo could not be processed.",
  "Primary photo",
  "Photo unavailable",
  "Replace primary photo",
  "Additional photos ({{value1}}/2)",
  "Remove additional photo {{value1}}",
  "Remove new additional photo {{value1}}",
  "Add additional photos",
  "Photo changes save together with the rest of the listing.",
  "{{value1}} primary photo preview",
  "{{value1}}, additional photo {{value2}}",
  "{{value1}}, new additional photo {{value2}}",
  "{{value1}} photo gallery",
  "Close photo gallery",
  "{{value1}}, photo {{value2}} of {{value3}}",
  "Previous photo",
  "Next photo",
  "{{value1}} of {{value2}}",
  "Edit your listing.",
  "Update the listing details, stock, price, location, and photos together. Listings in a buyer’s cart or linked to an order remain locked.",
  "Product name",
  "Total stock ({{value1}})",
  "Unit",
  "Kilograms (kg)",
  "Tons (t)",
  "Minimum purchase quantity",
  "Dispatch time (calendar days)",
  "1 calendar day",
  "2 calendar days",
  "3 calendar days",
  "How many calendar days you need to prepare and send the order after receiving it.",
  "Variety (optional)",
  "Grade (optional)",
  "Other details (optional)",
  "Add any other useful product information",
  "Your price per kg",
  "Your price per ton",
  "Price unit",
  "{{value1}} (current)",
  "Currency",
  "Country",
  "Region",
  "District",
  "Street address",
  "Saving listing…",
  "Processing photos…",
  "Save all changes",
  "Cancel",
  "Invalid submission details.",
  "Sign in again before managing your post.",
  "Sign in as the account that owns this post to delete it.",
  "Enter valid produce variety, Grade, and Other details.",
  "Enter valid product details, stock, price, currency, and location.",
  "The listing photos could not be changed. Please try again.",
  "This produce listing no longer exists or does not belong to your account.",
  "Choose up to two valid additional product photos.",
  "The primary photo data is invalid.",
  "Choose PNG or JPG photos under 5 MB each.",
  "Choose a primary product photo before saving.",
  "The primary photo could not be uploaded.",
  "An additional photo could not be uploaded.",
  "The listing could not be changed. Please try again.",
  "Full listing editing is not enabled yet. Apply the marketplace-listing-other-details SQL before trying again.",
  "Enter valid listing details and choose valid product photos.",
  "Only an available approved listing can be changed.",
  "This produce listing is in a buyer cart. It cannot be changed until it is removed from the cart.",
  "This produce listing is linked to an order and cannot be changed.",
  "Choose a primary photo uploaded for this listing.",
  "One of the selected additional photos does not belong to this listing.",
  "Enter a price within the supported range.",
  "Dispatch time must be 1, 2, or 3 calendar days.",
  "Other details must be 500 characters or fewer.",
  "Listing update returned an invalid response (HTTP {{value1}}).",
];

function isCustomerTranslationSource(sourcePath) {
  const relativePath = path.relative(root, sourcePath).split(path.sep).join("/");
  return customerUiFiles.has(relativePath) || customerApiFiles.has(relativePath);
}

function listSourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const currentPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        return entry.name.startsWith(".") || entry.name === "node_modules" ? [] : listSourceFiles(currentPath);
      }
      if (!entry.isFile() || !/\.(?:[cm]?[jt]sx?)$/i.test(entry.name) ||
        /\.d\.[cm]?ts$/i.test(entry.name) || /\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(entry.name) ||
        currentPath === outputPath || !isCustomerTranslationSource(currentPath)) return [];
      return [currentPath];
    });
}

function addPhrase(value) {
  const phrase = value.replace(/\s+/g, " ").trim();
  const staticText = phrase.replace(templateTokenPattern, "").trim();
  if (staticText && phrase.length <= 1000 && /\p{L}/u.test(staticText)) phrases.add(phrase);
}

function getPropertyName(name) {
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : "";
}

function addTemplatePhrase(node) {
  let phrase = node.head.text;
  for (const [index, span] of node.templateSpans.entries()) {
    phrase += `{{value${index + 1}}}${span.literal.text}`;
  }
  addPhrase(phrase);
}

function isNoTranslate(element) {
  return element.attributes.properties.some((attribute) =>
    ts.isJsxAttribute(attribute) && attribute.name.getText(sourceFile) === "data-no-translate");
}

function visitExpression(node) {
  if (!node) return;
  if (ts.isArrayLiteralExpression(node)) {
    for (const element of node.elements) visitExpression(element);
    return;
  }
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    addPhrase(node.text);
    return;
  }
  if (ts.isTemplateExpression(node)) {
    addTemplatePhrase(node);
    return;
  }
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
    visitJsx(node);
    return;
  }
  if (ts.isConditionalExpression(node)) {
    visitExpression(node.whenTrue);
    visitExpression(node.whenFalse);
    return;
  }
  if (ts.isBinaryExpression(node) &&
      [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind)) {
    visitExpression(node.right);
    return;
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) {
    visitExpression(node.expression);
    return;
  }
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    visitSourceNode(node.body);
    return;
  }
  if (ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ["map", "flatMap"].includes(node.expression.name.text)) {
    for (const argument of node.arguments) visitSourceNode(argument);
  }
}

function containsJsxNode(node) {
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) return true;
  let containsJsx = false;
  ts.forEachChild(node, (child) => {
    if (containsJsxNode(child)) containsJsx = true;
  });
  return containsJsx;
}

function getInlineJsxPhrase(node, sequence = { value: 0 }) {
  function getExpressionText(expression) {
    if (!expression) return "";
    if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) return expression.text;
    if (ts.isTemplateExpression(expression)) {
      let phrase = expression.head.text;
      for (const span of expression.templateSpans) {
        sequence.value += 1;
        phrase += `{{value${sequence.value}}}${span.literal.text}`;
      }
      return phrase;
    }
    if (ts.isParenthesizedExpression(expression) || ts.isAsExpression(expression) || ts.isNonNullExpression(expression)) {
      return getExpressionText(expression.expression);
    }
    if (ts.isJsxElement(expression) || ts.isJsxSelfClosingElement(expression) || ts.isJsxFragment(expression)) {
      const phrase = getInlineJsxPhrase(expression, sequence);
      if (phrase !== null) return phrase;
    }
    if (containsJsxNode(expression)) return null;
    sequence.value += 1;
    return `{{value${sequence.value}}}`;
  }

  function getChildText(child) {
    if (ts.isJsxText(child)) return child.text;
    if (ts.isJsxExpression(child)) return getExpressionText(child.expression);
    if (ts.isJsxFragment(child)) return getChildrenText(child.children);
    if (ts.isJsxElement(child)) {
      if (isNoTranslate(child.openingElement)) return "";
      const tagName = child.openingElement.tagName.getText(sourceFile);
      if (!inlineJsxTags.has(tagName)) return null;
      return getChildrenText(child.children);
    }
    if (ts.isJsxSelfClosingElement(child)) {
      const tagName = child.tagName.getText(sourceFile);
      return tagName === "br" ? "" : null;
    }
    return null;
  }

  function getChildrenText(children) {
    let text = "";
    for (const child of children) {
      const childText = getChildText(child);
      if (childText === null) return null;
      text += childText;
    }
    return text;
  }

  if (ts.isJsxElement(node)) {
    if (isNoTranslate(node.openingElement)) return "";
    return getChildrenText(node.children);
  }
  if (ts.isJsxFragment(node)) return getChildrenText(node.children);
  return null;
}

function visitTranslatableAttributes(element) {
  for (const attribute of element.attributes.properties) {
    if (!ts.isJsxAttribute(attribute) ||
      (!translatableAttributes.has(attribute.name.getText(sourceFile)) &&
       !["label", "legend"].includes(attribute.name.getText(sourceFile)))) continue;
    if (attribute.initializer && ts.isStringLiteral(attribute.initializer)) {
      addPhrase(attribute.initializer.text);
    } else if (attribute.initializer && ts.isJsxExpression(attribute.initializer)) {
      visitExpression(attribute.initializer.expression);
    }
  }
}

function visitJsxAttributeExpressions(element) {
  for (const attribute of element.attributes.properties) {
    if (ts.isJsxAttribute(attribute) &&
      /^on[A-Z]/.test(attribute.name.getText(sourceFile)) &&
      attribute.initializer && ts.isJsxExpression(attribute.initializer)) {
      visitSourceNode(attribute.initializer.expression);
    }
  }
}

function visitNestedJsxAttributes(node) {
  if (ts.isJsxElement(node)) {
    if (isNoTranslate(node.openingElement)) return;
    visitTranslatableAttributes(node.openingElement);
    visitJsxAttributeExpressions(node.openingElement);
    for (const child of node.children) visitNestedJsxAttributes(child);
    return;
  }
  if (ts.isJsxSelfClosingElement(node)) {
    if (!isNoTranslate(node)) {
      visitTranslatableAttributes(node);
      visitJsxAttributeExpressions(node);
    }
    return;
  }
  if (ts.isJsxFragment(node)) {
    for (const child of node.children) visitNestedJsxAttributes(child);
    return;
  }
  if (ts.isJsxExpression(node) && node.expression) visitEmbeddedJsxAttributes(node.expression);
}

function visitEmbeddedJsxAttributes(node) {
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
    visitNestedJsxAttributes(node);
    return;
  }
  ts.forEachChild(node, visitEmbeddedJsxAttributes);
}

function visitJsx(node) {
  if (ts.isJsxElement(node)) {
    if (isNoTranslate(node.openingElement)) return;
    visitTranslatableAttributes(node.openingElement);
    visitJsxAttributeExpressions(node.openingElement);
    const completePhrase = getInlineJsxPhrase(node);
    if (completePhrase !== null) {
      addPhrase(completePhrase);
      for (const child of node.children) visitNestedJsxAttributes(child);
      return;
    }
    for (const child of node.children) {
      if (ts.isJsxText(child)) addPhrase(child.text);
      else if (ts.isJsxExpression(child)) visitExpression(child.expression);
      else visitJsx(child);
    }
    return;
  }
  if (ts.isJsxSelfClosingElement(node)) {
    if (!isNoTranslate(node)) {
      visitTranslatableAttributes(node);
      visitJsxAttributeExpressions(node);
    }
    return;
  }
  if (ts.isJsxFragment(node)) {
    const completePhrase = getInlineJsxPhrase(node);
    if (completePhrase !== null) {
      addPhrase(completePhrase);
      for (const child of node.children) visitNestedJsxAttributes(child);
      return;
    }
    for (const child of node.children) {
      if (ts.isJsxText(child)) addPhrase(child.text);
      else if (ts.isJsxExpression(child)) visitExpression(child.expression);
      else visitJsx(child);
    }
  }
}

function visitApiResponseMessages(node) {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression) ||
    node.expression.name.text !== "json") return;
  const responseName = node.expression.expression.getText(sourceFile);
  if (responseName !== "NextResponse" && responseName !== "Response") return;
  const payload = node.arguments[0];
  if (!payload || !ts.isObjectLiteralExpression(payload)) return;
  for (const property of payload.properties) {
    if (!ts.isPropertyAssignment(property) || !["error", "message"].includes(getPropertyName(property.name))) continue;
    visitExpression(property.initializer);
  }
}

function visitSourceNode(node) {
  if (!node) return;
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
    visitJsx(node);
    return;
  }
  if (ts.isCallExpression(node)) {
    const callName = ts.isIdentifier(node.expression)
      ? node.expression.text
      : ts.isPropertyAccessExpression(node.expression)
        ? node.expression.name.text
        : "";
    if (messageCallNames.has(callName)) {
      for (const argument of node.arguments) visitExpression(argument);
    }
    visitApiResponseMessages(node);
  }
  if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "Error") {
    visitExpression(node.arguments?.[0]);
  }
  ts.forEachChild(node, visitSourceNode);
}

function findPublicMarketplaceRoot(node) {
  if (ts.isJsxElement(node) &&
    node.openingElement.tagName.getText(sourceFile) === "main" &&
    node.openingElement.attributes.properties.some((attribute) =>
      ts.isJsxAttribute(attribute) &&
      attribute.name.getText(sourceFile) === "className" &&
      attribute.initializer?.getText(sourceFile).includes("market-shell"))) return node;
  let match = null;
  ts.forEachChild(node, (child) => {
    if (!match) match = findPublicMarketplaceRoot(child);
  });
  return match;
}

function findNamedJsxRoot(node, tagName, className) {
  if (ts.isJsxElement(node) &&
    node.openingElement.tagName.getText(sourceFile) === tagName &&
    node.openingElement.attributes.properties.some((attribute) =>
      ts.isJsxAttribute(attribute) &&
      attribute.name.getText(sourceFile) === "className" &&
      attribute.initializer?.getText(sourceFile).includes(className))) return node;
  let match = null;
  ts.forEachChild(node, (child) => {
    if (!match) match = findNamedJsxRoot(child, tagName, className);
  });
  return match;
}

function findVariableInitializer(node, variableName) {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === variableName) {
    return node.initializer ?? null;
  }
  let initializer = null;
  ts.forEachChild(node, (child) => {
    if (!initializer) initializer = findVariableInitializer(child, variableName);
  });
  return initializer;
}

function visitJsxExpressions(node) {
  if (ts.isJsxElement(node)) {
    for (const child of node.children) {
      if (ts.isJsxExpression(child) && child.expression) visitExpression(child.expression);
    }
  }
  ts.forEachChild(node, visitJsxExpressions);
}

const sourcePaths = listSourceFiles(sourceRoot);
const marketplaceSourcePath = path.join(root, "app", "marketplace.tsx");
for (const phrase of menuAndFooterPhrases) addPhrase(phrase);
for (const phrase of accountAccessPhrases) addPhrase(phrase);
for (const phrase of signOutDialogPhrases) addPhrase(phrase);
for (const phrase of submitRequestPhrases) addPhrase(phrase);
for (const phrase of sellProducePhrases) addPhrase(phrase);
for (const phrase of cartAndOrdersPhrases) addPhrase(phrase);
for (const phrase of supportInboxPhrases) addPhrase(phrase);
for (const phrase of myProfilePhrases) addPhrase(phrase);
for (const phrase of mySubmissionsPhrases) addPhrase(phrase);
for (const phrase of myBuyingRequestsPhrases) addPhrase(phrase);
for (const phrase of mySellingListingsPhrases) addPhrase(phrase);
for (const sourcePath of sourcePaths) {
  const source = fs.readFileSync(sourcePath, "utf8");
  sourceFile = ts.createSourceFile(
    sourcePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    /\.(?:tsx|jsx)$/i.test(sourcePath) ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  if (sourcePath === marketplaceSourcePath) {
    const publicRoot = findPublicMarketplaceRoot(sourceFile);
    if (!publicRoot) throw new Error("Could not find the public marketplace translation root.");
    visitJsx(publicRoot);
    const menuRoot = findNamedJsxRoot(sourceFile, "div", "menu-popover");
    if (menuRoot) visitJsx(menuRoot);
    const footerRoot = findNamedJsxRoot(sourceFile, "footer", "site-footer");
    if (footerRoot) visitJsx(footerRoot);
    const produceStatsOverlay = findVariableInitializer(sourceFile, "produceStatsOverlay");
    if (!produceStatsOverlay) throw new Error("Could not find the marketplace produce statistics overlay.");
    visitSourceNode(produceStatsOverlay);
    visitJsxExpressions(produceStatsOverlay);
    const produceStatsTitle = findVariableInitializer(sourceFile, "produceStatsTitle");
    if (produceStatsTitle) visitExpression(produceStatsTitle);
  } else {
    visitSourceNode(sourceFile);
  }
}

[
  "You withdrew the offer · closed",
  "Seller withdrew the offer · closed",
  "You closed the offer",
  "Buyer closed the offer",
  "Checkout expired · offer closed · request reopened",
  "Checkout cancelled · offer closed · request reopened",
  "Buyer accepted another offer · closed",
  "Order failed · offer closed",
  "Offer closed",
  "Buy now",
  "Submitting\u2026",
  "Payment details unavailable",
  "Submit payment proof for verification",
  "Available",
  "Unavailable",
  "Confirming availability…",
  "Updating availability…",
  "Respond by {{value1}} Tanzania time.",
  "Availability confirmed. The buyer can pay after the other sellers respond.",
  "Marked unavailable. The buyer will be updated when sellers finish responding.",
  "Attach a receipt",
  "Multiple item statuses",
  "PRODUCT DETAILS",
  "Product details",
  "Product information and dispatch time.",
  "More details",
  "Product name",
  "Available stock",
  "Minimum order allowed to purchase",
  "Price per {{value1}}",
  "Product is located in",
  "Dispatch time",
  "Within {{value1}} calendar day after receiving the order",
  "Within {{value1}} calendar days after receiving the order",
  "Other details",
  "Seller contact",
  "Loading contact details…",
  "Contact details are unavailable for this listing.",
  "Seller contact details are available to signed-in users with an active subscription.",
].forEach(addPhrase);

const output = `export const publicTranslationPhrases = ${JSON.stringify([...phrases].sort(), null, 2)} as const;\n`;
fs.writeFileSync(outputPath, output);
console.log(`Generated ${phrases.size} public interface phrases from ${sourcePaths.length} source files.`);
