"use client";

import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Bell, Check, ChevronDown, Eye, EyeOff, ImagePlus, Mail, Menu, MessageCircle, Paperclip, Phone, Plus, RefreshCw, Search, ShieldCheck, Wheat, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import type { Session } from "@supabase/supabase-js";

import AdminMarketplaceOrders from "./admin-marketplace-orders";
import AdminMarketplaceCardSettingsEditor from "./admin-marketplace-card-settings-editor";
import MarketplaceTradingDataReset from "./marketplace-trading-data-reset";
import AdminStaffManagement from "./admin-staff-management";
import AdminWelcomeHeroEditor from "./admin-welcome-hero-editor";
import BankInformationPanel from "./bank-information-panel";
import AdminPaymentInstructions from "./admin-payment-instructions";
import AdminOrderTimeLimits from "./admin-order-time-limits";
import AdminFooterContact from "./admin-footer-contact";
import AdminAboutPage from "./admin-about-page";
import AdminUserGuide from "./admin-user-guide";
import AdminLegalDocuments from "./admin-legal-documents";
import SupportInbox from "./support-inbox";
import StaffOrderQueue from "./staff-order-queue";
import StaffTaskClaim from "./staff-task-claim";
import StaffAdminChat from "./staff-admin-chat";
import CommercePanel from "./commerce-panel";
import PrivateOfferForm from "./private-offer-form";
import WelcomeHero from "./welcome-hero";
import { getSupabaseBrowserClient, isSupabaseConfigured, SUPABASE_PASSWORD_RECOVERY_KEY, SUPABASE_PASSWORD_RECOVERY_LIFETIME } from "@/lib/supabase";
import { clearWebsiteSessionToken, fetchWithWebsiteSession, getWebsiteSessionToken, setWebsiteSessionToken } from "@/lib/client-website-session";
import { applyVisibleTranslations, translateText, type Language, type TranslationPair } from "@/lib/translations";
import { calculateListingPrice } from "@/lib/listing-pricing";
import { convertWeight, convertWeightUnitPrice, formatWeightUnit, isWeightUnit, normalizeWeight, type WeightUnit } from "@/lib/weight-units";
import { MARKET_TIME_ZONE, type MarketHoursSchedule } from "@/lib/market-hours";
import { isTanzaniaNinFormat } from "@/lib/tanzania-nin";
import { normalizeWebsiteAccountUsername } from "@/lib/website-account-username";
import { isStaffPermission, STAFF_PERMISSION_OPTIONS, type StaffPermission } from "@/lib/staff-permissions";
import type { SalesLedgerTrendReport } from "@/lib/ledger-report";
import { parsePublicWelcomeHeroSettings, type WelcomeHeroSettings } from "@/lib/welcome-hero";
import { DEFAULT_MARKETPLACE_CARD_APPEARANCE, getMarketplaceCardPositionProperties, getMarketplaceCardStyleProperties, parseMarketplaceCardAppearanceSettings, type MarketplaceCardAppearanceSettings } from "@/lib/marketplace-card-settings";
import { dispatchSupportInboxRealtimeChange, SUPPORT_INBOX_REALTIME_EVENT } from "@/lib/support-realtime";
import { dispatchStaffAdminChatRealtimeChange, STAFF_ADMIN_CHAT_REALTIME_EVENT } from "@/lib/staff-admin-chat-realtime";
import { emailTemplateCatalog, type EmailTemplateKey, type EmailTemplateTranslation } from "@/lib/email-template-catalog";
import { normalizeTranslationPhrase } from "@/lib/translation-phrase-normalization";

type Unit = WeightUnit;
type Currency = "TZS" | "USD";
type AdminPanel = "review" | "seller-reviews" | "buyer-reviews" | "ledger" | "translations" | "homepage" | "accounts" | "subscriptions" | "listing-fee" | "market-hours" | "marketplace-cards" | "marketplace-mode" | "orders" | "order-disputes" | "buyer-refunds" | "delivery" | "order-time-limits" | "payment-instructions" | "footer-contact" | "about" | "user-guide" | "faq" | "terms" | "privacy-security" | "support" | "staff" | "staff-chat";
function getSavedLanguagePreference(): Language | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = sessionStorage.getItem("mazaomarket:language:v1");
    return saved === "en" || saved === "sw" ? saved : null;
  } catch {
    return null;
  }
}
async function persistEmailLanguagePreference(language: Language, accessToken?: string) {
  let response: Response | null = null;
  if (getWebsiteSessionToken()) {
    response = await fetchWithWebsiteSession("/api/account-language", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language }),
    });
  } else if (accessToken) {
    response = await fetch("/api/account-language", {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ language }),
    });
  }
  if (!response) return;
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not save your email language preference.");
}
type HomepageHeadline = { id: string; main_phrase: string; accent_phrase: string };
type FooterContact = { phone: string; email: string };
type PendingTranslationPhrase = { english_phrase: string; taskId: string };
type AdminTranslationCatalog = { translations: TranslationPair[]; pendingPhrases: PendingTranslationPhrase[]; emailTranslations: EmailTemplateTranslation[] };
type SubmissionStatus = "pending" | "approved" | "rejected";
type CertificateKind = "dealer" | "broker";
type CertificateStatus = "pending" | "approved" | "rejected";
type StaffRoleDetails = { name: string; permissions: StaffPermission[] };
function parseStaffRoleDetails(value: unknown): StaffRoleDetails[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): StaffRoleDetails[] => {
    if (typeof entry !== "object" || entry === null || !("name" in entry) || !("permissions" in entry)
      || typeof entry.name !== "string" || !Array.isArray(entry.permissions)
      || !entry.permissions.every(isStaffPermission)) return [];
    return [{ name: entry.name, permissions: entry.permissions }];
  });
}
function getPublicHeaderStyle(settings: WelcomeHeroSettings | null): CSSProperties & Record<`--site-header-brand-${string}`, string | number> {
  const desktopScale = (settings?.publicHeaderDesktopScale ?? 100) / 100;
  const mobileScale = (settings?.publicHeaderMobileScale ?? 100) / 100;
  return {
    "--site-header-brand-font-size": `${24 * desktopScale}px`,
    "--site-header-brand-icon-size": `${30 * desktopScale}px`,
    "--site-header-brand-gap": `${9 * desktopScale}px`,
    "--site-header-brand-tablet-font-size": `${21 * desktopScale}px`,
    "--site-header-brand-mobile-font-size": `${16 * mobileScale}px`,
    "--site-header-brand-mobile-icon-size": `${22 * mobileScale}px`,
    "--site-header-brand-mobile-gap": `${5 * mobileScale}px`,
  };
}
function getPublicHeaderBrandPositionStyle(settings: WelcomeHeroSettings | null): CSSProperties & Record<`--site-header-brand-${string}`, string | number> {
  return {
    "--site-header-brand-desktop-position": `${settings?.publicHeaderDesktopPosition ?? 0}%`,
    "--site-header-brand-mobile-position": `${settings?.publicHeaderMobilePosition ?? 0}%`,
  };
}
type CertificateSubmission = { id: string; kind: CertificateKind; status: CertificateStatus; review_message: string | null; file_name: string; signed_url: string; created_at: string };
type AdminCertificate = CertificateSubmission & { website_user_id: string; account?: { username: string; display_name: string; email?: string; account_type?: WebsiteAccountType } };
type EstimatedDeliveryDays = 1 | 2 | 3;
type Seller = { id: number; user_id?: string; account_type?: WebsiteAccountType | null; is_own?: boolean; website_account_seller?: boolean; reservation_status?: string | null; marketplace_state?: string; is_active?: boolean; produce: string; color?: string; comment?: string; other_details?: string; weight: string; available_weight?: string; minimum_purchase_weight?: string; minimum_purchase_unit?: Unit; estimated_delivery_days?: EstimatedDeliveryDays; unit: Unit; seller_price?: string; platform_fee_rate?: number; platform_fee_amount?: string; price: string; currency: Currency; seller: string; location: string; country?: string; region?: string; district?: string; street?: string; email: string; phone: string; image: string; image_path?: string | null; image_gallery_paths?: string[]; image_gallery?: string[]; accent: string; status: SubmissionStatus; review_message?: string | null; pending_reason?: string };
type Buyer = { id: number; user_id?: string; account_type?: WebsiteAccountType | null; is_own?: boolean; offer_enabled?: boolean; produce: string; weight: string; unit: Unit; color: string; shape: string; quality: string; offer: string; currency: Currency; buyer: string; location: string; email: string; phone: string; status: SubmissionStatus; review_message?: string | null; pending_reason?: string };
type MarketplaceContact = { name: string; phone: string };
const marketPostActionKey = (kind: "seller" | "buyer", id: number, action: "save" | "delete") =>
  `market-post-${kind}-${action}-${id}`;
type ProduceCount = { name: string; count: number };
type ProduceDistribution = { total: number; produce: ProduceCount[] };
type MarketplaceProduceStats = { buyerRequests: ProduceDistribution; sellerListings: ProduceDistribution };
type ProduceStatsView = "buyerRequests" | "sellerListings";
type ProduceChartSegment = ProduceCount & { share: number; color: string };
type AccountMarketListing = Pick<Seller, "id" | "produce" | "color" | "comment" | "other_details" | "weight" | "available_weight" | "minimum_purchase_weight" | "minimum_purchase_unit" | "estimated_delivery_days" | "unit" | "seller_price" | "platform_fee_rate" | "platform_fee_amount" | "price" | "currency" | "location" | "image"> & {
  country?: string;
  region?: string;
  district?: string;
  street?: string;
  image_gallery_paths?: string[];
  image_gallery?: string[];
  can_manage: boolean;
  manage_block_reason?: string | null;
};
type AccountWantedProduce = Pick<Buyer, "id" | "produce" | "weight" | "unit" | "color" | "shape" | "quality" | "offer" | "currency" | "location"> & {
  marketplace_status?: "available" | "temporarily_unavailable";
  can_manage: boolean;
  manage_block_reason?: string | null;
};
type AccountWantedRequest = {
  id: number;
  produce_name: string;
  weight: string | number;
  unit: Unit;
  color: string;
  shape: Buyer["shape"];
  quality: string;
  offer: string | number;
  currency: Currency;
  location: string;
  marketplace_status?: AccountWantedProduce["marketplace_status"];
  can_manage: boolean;
  manage_block_reason?: string | null;
};
type WebsiteAccountType = "individual_trader" | "farmer_producer" | "company";
type AccountTypeChangeRequestStatus = "pending" | "approved" | "rejected" | "cancelled";
type AccountTypeChangeRequest = {
  id: string;
  current_account_type: WebsiteAccountType;
  requested_account_type: WebsiteAccountType;
  reason: string;
  status: AccountTypeChangeRequestStatus;
  review_message: string | null;
  created_at: string;
  reviewed_at: string | null;
  cancelled_at: string | null;
};
type AdminAccountTypeChangeRequest = AccountTypeChangeRequest & {
  requested_display_name: string | null;
  requested_middle_name: string | null;
  requested_sex: "male" | "female" | "prefer_not_to_say" | null;
  requested_nin: string | null;
  requested_company_name: string | null;
  requested_company_registration_number: string | null;
  requested_company_representative_name: string | null;
};
function getWebsiteAccountTypeLabel(accountType: WebsiteAccountType) {
  return accountType === "company"
    ? "Company Account"
    : accountType === "farmer_producer"
      ? "Farmer/Producer Account"
      : "Individual Trader Account";
}
function parseAccountTypeChangeRequest(value: unknown): AccountTypeChangeRequest | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const request = value as Record<string, unknown>;
  const currentAccountType = parseWebsiteAccountType(request.current_account_type);
  const requestedAccountType = parseWebsiteAccountType(request.requested_account_type);
  if (typeof request.id !== "string" || !currentAccountType || !requestedAccountType ||
    typeof request.reason !== "string" ||
    (request.status !== "pending" && request.status !== "approved" && request.status !== "rejected" && request.status !== "cancelled") ||
    typeof request.created_at !== "string" ||
    (request.review_message !== null && typeof request.review_message !== "string") ||
    (request.reviewed_at !== null && typeof request.reviewed_at !== "string") ||
    (request.cancelled_at !== null && typeof request.cancelled_at !== "string")) return null;
  return {
    id: request.id,
    current_account_type: currentAccountType,
    requested_account_type: requestedAccountType,
    reason: request.reason,
    status: request.status,
    review_message: request.review_message,
    created_at: request.created_at,
    reviewed_at: request.reviewed_at,
    cancelled_at: request.cancelled_at,
  };
}
function getAccountLicenceLabel(accountType: WebsiteAccountType | null | undefined) {
  return accountType === "company" ? "Business licence" : "Trader licence";
}
type WebsiteAccountProfile = {
  id: string;
  display_name: string;
  username: string;
  account_type: WebsiteAccountType;
  company_name: string | null;
  email: string;
  phone: string | null;
  email_edit_unlocked: boolean;
  phone_edit_unlocked: boolean;
  delivery_country: string | null;
  delivery_region: string | null;
  delivery_district: string | null;
  delivery_address: string | null;
};
type MyProfileNinState =
  | { accountId: string; status: "loading" | "error" }
  | { accountId: string; status: "loaded"; value: string | null };
type BuyerContactDetails = { buyer: string; location: string; email: string; phone: string };
type WebsiteAccount = { id: string; display_name: string; username: string; account_type: WebsiteAccountType; middle_name?: string | null; sex?: "male" | "female" | "prefer_not_to_say" | null; company_name?: string | null; company_registration_number?: string | null; company_representative_name?: string | null; delivery_country?: string | null; delivery_region?: string | null; delivery_district?: string | null; delivery_address?: string | null; email?: string; phone?: string | null; nin?: string | null; is_active: boolean; created_at: string; bank_name: string | null; bank_account_number: string | null; bank_account_holder_name: string | null; bank_info_added_at: string | null; bank_info_edit_unlocked: boolean; email_edit_unlocked: boolean; phone_edit_unlocked: boolean; account_type_change_request_unlocked?: boolean; primary_payout_method?: { method_type: "bank" | "mobile_money" | "lipa_number"; provider: string; account_name: string; account_number: string; reference_number: string | null } | null; listings: SubmissionCounts; buying_requests: SubmissionCounts; subscription: { months: number; starts_at: string; expires_at: string } | null; account_type_change_request?: AdminAccountTypeChangeRequest | null };
type SubmissionCounts = { total: number; pending: number; approved: number; rejected: number };
type AdminAccountFilter = "all" | WebsiteAccountType | "active" | "deactivated" | "approvedLicence" | "subscribed" | "notSubscribed" | "noApprovedLicence" | "licencePending" | "accountTypeChangePending";
type AdminAccountPage = {
  accounts: WebsiteAccount[];
  page: number;
  totalCount: number;
  pendingLicenceAccountCount: number;
  pendingAccountTypeChangeCount: number;
};
const ADMIN_ACCOUNT_PAGE_SIZE = 25;
function getAdminAccountPageKey(userId: string, role: string, page: number, filter: AdminAccountFilter, search: string) {
  return JSON.stringify([userId, role, page, filter, search]);
}
type WebsiteDraft = { kind: "seller" | "buyer"; payload: Record<string, string | number>; image_path: string | null; image_url?: string; image_gallery_paths?: string[]; image_gallery_urls?: string[]; updated_at: string };
type SalesLedgerTotals = Record<Currency, { transactions: number; grossSales: number; sellerAmount: number; marketplaceFee: number; subscriptionRevenue: number }>;
type SalesLedgerPeriod = { today: SalesLedgerTotals; thisWeek: SalesLedgerTotals; thisMonth: SalesLedgerTotals; thisYear: SalesLedgerTotals };
type SalesLedgerTransaction = { itemId: string; orderId: string; controlNumber: string; verifiedAt: string; produceName: string; status: string; currency: Currency; grossSales: number; sellerAmount: number; marketplaceFee: number; feeRate: number };
type SalesLedgerSubscription = { id: string; displayName: string; username: string; months: number; currency: Currency; amount: number; status: "active" | "expired"; startsAt: string | null; expiresAt: string | null; paidAt: string };
type SalesLedgerData = { periods: SalesLedgerPeriod; transactions: SalesLedgerTransaction[]; subscriptions: SalesLedgerSubscription[]; timeZone: string };
type SalesLedgerPeriodFilter = "all" | "today" | "thisWeek" | "thisMonth" | "thisYear";
type SalesLedgerChartGranularity = "day" | "week" | "month" | "year";
type SalesLedgerChartMetric = "grossSales" | "sellerAmount" | "marketplaceFee" | "subscriptionRevenue";
type SalesLedgerChartBucket = { key: string; label: string; values: Record<SalesLedgerChartMetric, number> };
type SubscriptionPlan = { id: string; months: number; price_tzs: string | number; price_usd: string | number; is_active: boolean; updated_at?: string };
type SubscriptionPaymentMethod = { method: string; accountNumber: string; holderName?: string };
type AccountSubscription = { id: string; website_user_id?: string; plan_id: string | null; months: number; currency: Currency; amount: string; status: "pending" | "active" | "expired" | "rejected"; requested_at: string; starts_at: string | null; expires_at: string | null; paid_at: string | null; payment_reference?: string | null; payment_receipt_url?: string | null; review_note?: string | null; account?: { display_name: string; username: string; email: string } | null };
type WebsiteAccountTrial = { startsAt: string; expiresAt: string; days: number };
type SubscriptionTrialSettings = { disabled: boolean; days: number };
type EditingSubmission = { kind: "seller"; item: Seller } | { kind: "buyer"; item: Buyer } | null;
type Dialog = "create" | "signin" | "forgot-password" | "account-details-required" | "seller-market-edit" | "listing-details" | "buyer-request-details" | "sell" | "buy" | "review" | "submissions" | "subscription" | "my-market-produce" | "my-wanted-produce" | "my-licenses" | "commerce" | "my-profile" | "bank-information" | "private-offer" | "support" | "signout" | null;

function parseEstimatedDeliveryDays(value: unknown): EstimatedDeliveryDays {
  const days = Number(value);
  return days === 1 || days === 2 || days === 3 ? days : 1;
}

function parseWebsiteAccountType(value: unknown): WebsiteAccountType | null {
  if (value === "individual" || value === "individual_trader") return "individual_trader";
  if (value === "farmer_producer" || value === "company") return value;
  return null;
}

function getMarketplaceAccountTypeBadge(accountType: WebsiteAccountType | null | undefined) {
  if (!accountType) return null;
  const badgeDetails: Record<WebsiteAccountType, { className: string; label: string }> = {
    farmer_producer: { className: "is-farmer-producer", label: "Farmer/Producer account type" },
    individual_trader: { className: "is-individual-trader", label: "Individual Trader account type" },
    company: { className: "is-company", label: "Company account type" },
  };
  return badgeDetails[accountType];
}

function parseWebsiteAccountProfile(value: unknown): WebsiteAccountProfile | null {
  if (typeof value !== "object" || value === null) return null;
  const profile = value as Record<string, unknown>;
  const accountType = parseWebsiteAccountType(profile.account_type);
  if (typeof profile.id !== "string" || typeof profile.display_name !== "string" ||
    typeof profile.username !== "string" || !accountType ||
    typeof profile.email !== "string" || typeof profile.email_edit_unlocked !== "boolean" ||
    typeof profile.phone_edit_unlocked !== "boolean") return null;
  const optionalText = (field: unknown) => typeof field === "string" ? field : null;
  return {
    id: profile.id,
    display_name: profile.display_name,
    username: profile.username,
    account_type: accountType,
    company_name: optionalText(profile.company_name),
    email: profile.email,
    phone: optionalText(profile.phone),
    email_edit_unlocked: profile.email_edit_unlocked,
    phone_edit_unlocked: profile.phone_edit_unlocked,
    delivery_country: optionalText(profile.delivery_country),
    delivery_region: optionalText(profile.delivery_region),
    delivery_district: optionalText(profile.delivery_district),
    delivery_address: optionalText(profile.delivery_address),
  };
}

function getBuyerContactDetails(profile: WebsiteAccountProfile): BuyerContactDetails {
  return {
    buyer: profile.account_type === "company" ? profile.company_name || profile.display_name : profile.display_name,
    location: [profile.delivery_address, profile.delivery_district, profile.delivery_region, profile.delivery_country]
      .filter((part): part is string => Boolean(part?.trim()))
      .join(", "),
    email: profile.email,
    phone: profile.phone ?? "",
  };
}

function formatBuyerLocation(location: string) {
  const seen = new Set<string>();
  return location.split(",").map((part) => part.trim()).filter((part) => {
    const key = part.replace(/\s+/g, " ").toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join(", ");
}

const SELLERS_STORAGE_KEY = "mazaomarket:sellers:v1";
const BUYERS_STORAGE_KEY = "mazaomarket:buyers:v1";
const USER_STORAGE_KEY = "mazaomarket:user:v1";
const SALES_LEDGER_PAGE_SIZE = 25;
const MARKETPLACE_PAGE_SIZE = 24;
const PRODUCE_CHART_COLORS = ["#2f5944", "#b6ca7a", "#ba634e", "#8298ad", "#d0a858", "#735d89", "#528e87", "#ba8297", "#7d8760", "#aa7150"];
const signedProduceImageUrls = new Map<string, { url: string; expiresAt: number }>();

type MarketplacePageOptions = {
  sellerOffset?: number | null;
  buyerOffset?: number | null;
  search?: string;
  includeAdminReviewQueue?: boolean;
};

type MarketplacePage = {
  sellers: Seller[];
  buyers: Buyer[];
  sellerHasMore: boolean;
  buyerHasMore: boolean;
  sellerNextOffset: number;
  buyerNextOffset: number;
};

function marketplaceSearchFilter(search: string, columns: string[]) {
  const escaped = search
    .replace(/\\/g, "\\\\")
    .replace(/"/g, "\\\"")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .replace(/[\r\n]/g, " ");
  const pattern = `"%${escaped}%"`;
  return columns.map((column) => `${column}.ilike.${pattern}`).join(",");
}

const PRODUCE_SEARCH_COLUMN_COUNT = 4;
const PRODUCE_SEARCH_ROWS_PER_COLUMN = 5;
const PRODUCE_SEARCH_PAGE_SIZE = PRODUCE_SEARCH_COLUMN_COUNT * PRODUCE_SEARCH_ROWS_PER_COLUMN;

function ProduceSearchInput({
  id,
  options,
  value,
  onChange,
  placeholder,
  label,
  className = "",
}: {
  id: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(true);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = `${id}-options`;
  const filteredOptions = useMemo(() => {
    const search = value.trim().toLocaleLowerCase();
    return showAll || !search
      ? options
      : options.filter((produce) => produce.toLocaleLowerCase().includes(search));
  }, [options, showAll, value]);
  const optionPages = useMemo(() => {
    const pages: Array<{ startIndex: number; options: string[] }> = [];
    for (let startIndex = 0; startIndex < filteredOptions.length; startIndex += PRODUCE_SEARCH_PAGE_SIZE) {
      pages.push({
        startIndex,
        options: filteredOptions.slice(startIndex, startIndex + PRODUCE_SEARCH_PAGE_SIZE),
      });
    }
    return pages;
  }, [filteredOptions]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    rootRef.current?.querySelector<HTMLElement>('.produce-search-option[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const selectProduce = (produce: string) => {
    onChange(produce);
    setOpen(false);
    setShowAll(false);
    setActiveIndex(-1);
  };
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setShowAll(true);
        setOpen(true);
      } else {
        setActiveIndex((index) => Math.min(index + 1, filteredOptions.length - 1));
      }
    } else if (event.key === "ArrowUp" && open && filteredOptions.length) {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && open && activeIndex >= 0) {
      event.preventDefault();
      const produce = filteredOptions[activeIndex];
      if (produce) selectProduce(produce);
    }
  };

  return <div
    className={`header-search produce-search ${className}`}
    ref={rootRef}
    onBlur={(event) => {
      if (!(event.relatedTarget instanceof Node) || !rootRef.current?.contains(event.relatedTarget)) setOpen(false);
    }}
  >
    <Search size={17} aria-hidden="true" />
    <input
      id={id}
      role="combobox"
      aria-autocomplete="list"
      aria-expanded={open}
      aria-controls={listId}
      aria-activedescendant={activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
      aria-label={label}
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
        setShowAll(false);
        setOpen(true);
        setActiveIndex(-1);
      }}
      onFocus={() => { setShowAll(true); setOpen(true); setActiveIndex(-1); }}
      onClick={() => { setShowAll(true); setOpen(true); setActiveIndex(-1); }}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
    />
    <button
      type="button"
      className="produce-search-toggle"
      aria-label={open ? "Close produce list" : "Show produce list"}
      aria-expanded={open}
      aria-controls={listId}
      onPointerDown={(event) => event.preventDefault()}
      onClick={() => {
        if (open) {
          setOpen(false);
          setActiveIndex(-1);
        } else {
          setShowAll(true);
          setOpen(true);
        }
      }}
    ><ChevronDown size={16} aria-hidden="true" /></button>
    {open && <div className="produce-search-options" id={listId} role="listbox" aria-label="Available produce">
      {filteredOptions.length
        ? optionPages.map(({ options: pageOptions, startIndex }) => <div
          className="produce-search-options-page"
          key={startIndex}
          role="group"
          aria-label={`Produce options ${startIndex + 1} to ${startIndex + pageOptions.length}`}
        >{pageOptions.map((produce, pageIndex) => {
          const index = startIndex + pageIndex;
          return <button
            type="button"
            role="option"
            id={`${id}-option-${index}`}
            aria-selected={activeIndex === index}
            className="produce-search-option"
            key={produce}
            title={produce}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => selectProduce(produce)}
          >{produce}</button>;
        })}</div>)
        : <div className="produce-search-empty" role="status">No matching produce names. You can keep typing your search.</div>}
    </div>}
  </div>;
}

function parseProduceDistribution(value: unknown): ProduceDistribution | null {
  if (typeof value !== "object" || value === null || !("total" in value) || !("produce" in value)) return null;
  const total = value.total;
  const rows = value.produce;
  if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0 || !Array.isArray(rows)) return null;

  const produce: ProduceCount[] = [];
  for (const entry of rows) {
    if (typeof entry !== "object" || entry === null || !("name" in entry) || !("count" in entry)
      || typeof entry.name !== "string" || !entry.name.trim()
      || typeof entry.count !== "number" || !Number.isSafeInteger(entry.count) || entry.count < 1) return null;
    produce.push({ name: entry.name.trim(), count: entry.count });
  }

  if (produce.reduce((sum, item) => sum + item.count, 0) !== total) return null;
  return { total, produce };
}

function parseMarketplaceProduceStats(value: unknown): MarketplaceProduceStats | null {
  if (typeof value !== "object" || value === null || !("buyerRequests" in value) || !("sellerListings" in value)) return null;
  const buyerRequests = parseProduceDistribution(value.buyerRequests);
  const sellerListings = parseProduceDistribution(value.sellerListings);
  return buyerRequests && sellerListings ? { buyerRequests, sellerListings } : null;
}

function getProduceChartSegments(distribution: ProduceDistribution): ProduceChartSegment[] {
  if (!distribution.total) return [];

  const visible: ProduceCount[] = [];
  let otherCount = 0;
  for (const item of distribution.produce) {
    if (item.count / distribution.total >= 0.1) visible.push(item);
    else otherCount += item.count;
  }
  if (otherCount) visible.push({ name: "Other", count: otherCount });
  visible.sort((left, right) =>
    right.count - left.count || left.name.localeCompare(right.name, "en", { sensitivity: "base" }));

  return visible.map((item, index) => ({
    ...item,
    share: item.count / distribution.total * 100,
    color: PRODUCE_CHART_COLORS[index % PRODUCE_CHART_COLORS.length],
  }));
}

function getProduceChartGradient(segments: ProduceChartSegment[]) {
  let position = 0;
  const stops = segments.map((segment, index) => {
    const start = position;
    position = index === segments.length - 1 ? 100 : position + segment.share;
    return `${segment.color} ${start}% ${position}%`;
  });
  return `conic-gradient(${stops.join(", ")})`;
}

function formatProduceShare(share: number) {
  return `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(share)}%`;
}

function salesLedgerPeriodKeys(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const year = Number(values.year);
  const month = Number(values.month);
  const day = Number(values.day);
  const localDate = new Date(Date.UTC(year, month - 1, day));
  localDate.setUTCDate(localDate.getUTCDate() - ((localDate.getUTCDay() + 6) % 7));
  return {
    day: `${values.year}-${values.month}-${values.day}`,
    week: localDate.toISOString().slice(0, 10),
    month: `${values.year}-${values.month}`,
    year: values.year,
  };
}
function parseSalesLedgerDateKey(dateKey: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return date.toISOString().slice(0, 10) === dateKey ? date : null;
}
function salesLedgerChartBucketKey(dateKey: string, granularity: SalesLedgerChartGranularity) {
  const date = parseSalesLedgerDateKey(dateKey);
  if (!date) return null;
  if (granularity === "week") date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  if (granularity === "month") date.setUTCDate(1);
  if (granularity === "year") date.setUTCMonth(0, 1);
  return date.toISOString().slice(0, 10);
}
function createSalesLedgerChartBuckets(
  startDate: string,
  endDate: string,
  granularity: SalesLedgerChartGranularity,
): SalesLedgerChartBucket[] {
  const start = parseSalesLedgerDateKey(startDate);
  const end = parseSalesLedgerDateKey(endDate);
  if (!start || !end || startDate > endDate) return [];

  if (granularity === "week") start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  if (granularity === "month") start.setUTCDate(1);
  if (granularity === "year") start.setUTCMonth(0, 1);

  const includesMultipleYears = startDate.slice(0, 4) !== endDate.slice(0, 4);
  const buckets: SalesLedgerChartBucket[] = [];
  for (const cursor = start; cursor <= end;) {
    const key = cursor.toISOString().slice(0, 10);
    let label: string;
    if (granularity === "day") {
      label = cursor.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        ...(includesMultipleYears ? { year: "numeric" } : {}),
        timeZone: "UTC",
      });
    } else if (granularity === "week") {
      const weekEnd = new Date(cursor);
      weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
      const formatWeekDate = (date: Date) => date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });
      label = `${formatWeekDate(cursor)} – ${formatWeekDate(weekEnd)}`;
    } else if (granularity === "month") {
      label = cursor.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
    } else {
      label = cursor.toLocaleDateString("en-GB", { year: "numeric", timeZone: "UTC" });
    }

    buckets.push({
      key,
      label,
      values: { grossSales: 0, sellerAmount: 0, marketplaceFee: 0, subscriptionRevenue: 0 },
    });
    if (granularity === "day") cursor.setUTCDate(cursor.getUTCDate() + 1);
    else if (granularity === "week") cursor.setUTCDate(cursor.getUTCDate() + 7);
    else if (granularity === "month") cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
  }
  return buckets;
}
const defaultMarketHours: MarketHoursSchedule = {
  openDays: [0, 1, 2, 3, 4, 5, 6],
  openTime: "00:00",
  closeTime: "00:00",
  updatedAt: null,
  manuallyClosed: false,
};
const marketWeekdays = [
  { day: 1, label: "Monday" },
  { day: 2, label: "Tuesday" },
  { day: 3, label: "Wednesday" },
  { day: 4, label: "Thursday" },
  { day: 5, label: "Friday" },
  { day: 6, label: "Saturday" },
  { day: 0, label: "Sunday" },
];

function onBrowserResume(refresh: () => void | Promise<void>) {
  let lastRefreshAt = 0;
  const refreshWhenActive = () => {
    if (document.visibilityState !== "visible" || Date.now() - lastRefreshAt < 1_000) return;
    lastRefreshAt = Date.now();
    void refresh();
  };
  document.addEventListener("visibilitychange", refreshWhenActive);
  window.addEventListener("focus", refreshWhenActive);
  window.addEventListener("pageshow", refreshWhenActive);
  window.addEventListener("online", refreshWhenActive);
  return () => {
    document.removeEventListener("visibilitychange", refreshWhenActive);
    window.removeEventListener("focus", refreshWhenActive);
    window.removeEventListener("pageshow", refreshWhenActive);
    window.removeEventListener("online", refreshWhenActive);
  };
}

const money = (value: string | number, currency: Currency) => {
  const numericValue = String(value).replace(/,/g, "");
  const fractionDigits = numericValue.match(/\.(\d+)$/)?.[1].length ?? 0;
  const formattedValue = new Intl.NumberFormat("en-US", {
    useGrouping: true,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(Number(numericValue));
  return `${currency === "TZS" ? "TSh" : "$"} ${formattedValue}`;
};
function getBuyerOfferPerUnit(request: Pick<Buyer, "weight" | "unit" | "offer" | "currency">) {
  const weight = request.weight.trim();
  const range = weight.match(/^(.+?)\s*(?:-|[–—]|\bto\b)\s*(.+)$/i);
  const parseQuantity = (value: string) => {
    const normalized = value.replace(/,/g, "").trim();
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return null;
    const quantity = Number(normalized);
    return Number.isFinite(quantity) && quantity > 0 ? quantity : null;
  };
  const quantities = range
    ? [parseQuantity(range[1]), parseQuantity(range[2])]
    : [parseQuantity(weight)];
  const validQuantities = quantities.filter((quantity): quantity is number => quantity !== null);
  const offer = Number(request.offer.replace(/,/g, "").trim());
  if (validQuantities.length !== quantities.length || !Number.isFinite(offer) || offer <= 0) return null;
  const fractionDigits = request.currency === "TZS" ? 0 : 2;
  const rates = validQuantities.map((quantity) => Number((offer / quantity).toFixed(fractionDigits)));
  const lowRate = Math.min(...rates);
  const highRate = Math.max(...rates);
  if (lowRate <= 0) return null;
  const rate = lowRate === highRate
    ? money(lowRate, request.currency)
    : `${money(lowRate, request.currency)}–${money(highRate, request.currency).replace(/^(?:TSh|\$) /, "")}`;
  return { rate, unit: formatWeightUnit(request.unit) };
}
function BuyerOfferPerUnit({ rate, unit, positionStyle }: {
  rate: string;
  unit: string;
  positionStyle: ReturnType<typeof getMarketplaceCardPositionProperties>;
}) {
  const valueRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const value = valueRef.current;
    const rateElement = value?.querySelector<HTMLElement>(".buyer-offer-unit-rate");
    const unitElement = value?.querySelector<HTMLElement>(".buyer-offer-unit-label");
    if (!value || !rateElement || !unitElement) return;

    let lastWidth = value.clientWidth;
    const fitValue = () => {
      value.style.removeProperty("font-size");
      const baseSize = Number.parseFloat(getComputedStyle(value).fontSize);
      const availableWidth = value.clientWidth;
      const gap = Number.parseFloat(getComputedStyle(value).columnGap) || 0;
      if (baseSize <= 0 || availableWidth <= 0) return;

      rateElement.style.flex = "0 0 auto";
      const rateWidth = rateElement.getBoundingClientRect().width;
      rateElement.style.removeProperty("flex");
      const requiredWidth = rateWidth + unitElement.getBoundingClientRect().width + gap;
      if (requiredWidth > availableWidth) {
        value.style.fontSize = `${baseSize * availableWidth / requiredWidth * 0.98}px`;
      }
      const renderedWidth = value.scrollWidth;
      if (renderedWidth > availableWidth) {
        const fittedSize = Number.parseFloat(getComputedStyle(value).fontSize);
        value.style.fontSize = `${fittedSize * availableWidth / renderedWidth * 0.98}px`;
      }
      lastWidth = availableWidth;
    };

    fitValue();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (Math.abs(entry.contentRect.width - lastWidth) > 0.5) fitValue();
    });
    observer.observe(value);
    return () => observer.disconnect();
  }, [positionStyle, rate, unit]);

  return <small ref={valueRef} className="buyer-offer-unit-value marketplace-card-positioned" data-marketplace-card-key="unitOfferValue" style={positionStyle} title={`${rate} / ${unit}`} data-no-translate><span className="buyer-offer-unit-rate">{rate}</span><span className="buyer-offer-unit-label"> / {unit}</span></small>;
}
const formatTanzaniaDateTime = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" }) : "—";
const formatSubscriptionMonths = (months: number) => `${months} month${months === 1 ? "" : "s"}`;
const produceDetails = (variety: string | null | undefined, grade: string | null | undefined) => {
  const details = [
    variety && `Variety: ${variety}`,
    grade && grade !== "Not specified" && `Grade: ${grade}`,
  ].filter(Boolean);
  return details.join(" · ") || "No variety or grade specified";
};
const formatFeePercent = (value: number) => value.toFixed(2);
const formatMarketOpening = (value: string) => {
  const opening = new Date(value);
  const date = opening.toLocaleDateString("en-GB", {
    timeZone: MARKET_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const time = opening.toLocaleTimeString("en-GB", {
    timeZone: MARKET_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const hour = Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: MARKET_TIME_ZONE,
    hour: "2-digit",
    hourCycle: "h23",
  }).format(opening));
  const timeOfDay = hour < 5 ? "at night" : hour < 12 ? "in the morning" : hour < 17 ? "in the afternoon" : hour < 21 ? "in the evening" : "at night";
  return `${date} at ${time} ${timeOfDay}`;
};
const sellerBasePrice = (listing: Pick<Seller, "seller_price" | "price">) =>
  listing.seller_price ?? listing.price;
const sellerPlatformFeeAmount = (listing: Pick<Seller, "seller_price" | "platform_fee_amount" | "price">) =>
  listing.platform_fee_amount ?? String(Number(listing.price) - Number(sellerBasePrice(listing)));
const sellerPriceDetails = (listing: Pick<Seller, "seller_price" | "platform_fee_amount" | "price" | "currency">) => {
  return `Seller receives ${money(sellerBasePrice(listing), listing.currency)} · Mazaomarket fee ${money(sellerPlatformFeeAmount(listing), listing.currency)}`;
};
const isAdminRole = (role: "user" | "admin" | "staff" | null): boolean => role === "admin";

function defaultStaffPanel(permissions: StaffPermission[]): AdminPanel {
  if (permissions.includes("marketplace_orders")) return "orders";
  if (permissions.includes("order_disputes")) return "order-disputes";
  if (permissions.includes("buyer_refunds")) return "buyer-refunds";
  if (permissions.includes("seller_submission_reviews")) return "seller-reviews";
  if (permissions.includes("buyer_submission_reviews")) return "buyer-reviews";
  if (permissions.includes("accounts")) return "accounts";
  if (permissions.includes("customer_support")) return "support";
  if (permissions.includes("translations")) return "translations";
  if (permissions.includes("homepage_headlines")) return "homepage";
  if (permissions.includes("subscription_payment_confirmations")) return "subscriptions";
  return "delivery";
}
function readStoredArray<T>(key: string): T[] {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return [];
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed as T[] : [];
  } catch {
    return [];
  }
}

async function storeProducePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = 800;
  const sourceSide = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image processing is unavailable.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, side, side);
  context.drawImage(
    bitmap,
    (bitmap.width - sourceSide) / 2,
    (bitmap.height - sourceSide) / 2,
    sourceSide,
    sourceSide,
    0,
    0,
    side,
    side,
  );
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

async function readApiObject(response: Response, endpointLabel: string): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = JSON.parse(await response.text());
  } catch {
    throw new Error(`${endpointLabel} returned an invalid response (HTTP ${response.status}).`);
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${endpointLabel} returned an invalid response (HTTP ${response.status}).`);
  }
  return value as Record<string, unknown>;
}

function getApiError(result: Record<string, unknown>, fallback: string) {
  return typeof result.error === "string" ? result.error : fallback;
}

const publicTranslationCacheKey = "mazaomarket:public-translations:v1";

function parseTranslationPairs(value: unknown): TranslationPair[] | null {
  if (!Array.isArray(value)) return null;
  const pairs: TranslationPair[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return null;
    const pair = entry as Record<string, unknown>;
    if (typeof pair.id !== "string" || typeof pair.english_phrase !== "string" ||
      typeof pair.swahili_phrase !== "string") return null;
    pairs.push({
      id: pair.id,
      english_phrase: pair.english_phrase,
      swahili_phrase: pair.swahili_phrase,
    });
  }
  return pairs;
}

function readCachedTranslationPairs() {
  if (typeof window === "undefined") return null;
  try {
    const cached = localStorage.getItem(publicTranslationCacheKey);
    return cached === null ? null : parseTranslationPairs(JSON.parse(cached));
  } catch (error) {
    console.warn("Could not read cached language translations.", error);
    return null;
  }
}

function cacheTranslationPairs(pairs: TranslationPair[]) {
  try {
    localStorage.setItem(publicTranslationCacheKey, JSON.stringify(pairs));
  } catch (error) {
    console.warn("Could not cache language translations.", error);
  }
}

async function fetchPublicApiObjectWithRetry(
  url: string,
  endpointLabel: string,
  options: { cache?: RequestCache; timeoutMs?: number; signal?: AbortSignal; retryOnServerError?: boolean; retryOnTimeout?: boolean } = {},
) {
  let lastError: Error = new Error(`Could not load ${endpointLabel}.`);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (options.signal?.aborted) throw new Error(`${endpointLabel} request was cancelled.`);
    let response: Response | null = null;
    const controller = new AbortController();
    const abortFromParent = () => controller.abort();
    options.signal?.addEventListener("abort", abortFromParent, { once: true });
    const timeoutId = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 18_000);
    try {
      response = await fetch(url, {
        cache: options.cache ?? "no-store",
        signal: controller.signal,
      });
      if (response.status === 304) return { notModified: true };
      const result = await readApiObject(response, endpointLabel);
      if (!response.ok) {
        const error = new Error(getApiError(result, `Could not load ${endpointLabel}.`));
        if (response.status !== 408 && response.status < 500) throw error;
        lastError = error;
        if (attempt === 1 || (response.status >= 500 && options.retryOnServerError === false)) throw error;
      } else {
        return result;
      }
    } catch (error) {
      if (response && (
        (response.status !== 408 && response.status < 500) ||
        (response.status >= 500 && options.retryOnServerError === false)
      )) throw error;
      const requestTimedOut = controller.signal.aborted && !options.signal?.aborted;
      lastError = requestTimedOut
        ? new Error(`${endpointLabel} request timed out.`)
        : error instanceof Error ? error : new Error(`Could not load ${endpointLabel}.`);
      if (options.signal?.aborted || attempt === 1 || (requestTimedOut && options.retryOnTimeout === false)) {
        throw lastError;
      }
    } finally {
      window.clearTimeout(timeoutId);
      options.signal?.removeEventListener("abort", abortFromParent);
    }
    await new Promise((resolve) => window.setTimeout(resolve, 350 + Math.random() * 250));
  }
  throw lastError;
}

async function getSignedProduceImageUrl(
  supabase: ReturnType<typeof getSupabaseBrowserClient>,
  imagePath: string,
  refreshedUrl?: string,
) {
  const cached = signedProduceImageUrls.get(imagePath);
  if (cached && cached.expiresAt > Date.now() + 30_000) return cached.url;

  try {
    let url = refreshedUrl ?? "";
    if (!url) {
      const { data, error } = await supabase.storage.from("produce-images").createSignedUrl(imagePath, 3600);
      if (error) throw error;
      url = data.signedUrl;
    }
    if (url) signedProduceImageUrls.set(imagePath, { url, expiresAt: Date.now() + 50 * 60 * 1000 });
    return url;
  } catch (error) {
    console.error("Could not create a signed produce image URL.", error);
    return "";
  }
}

async function loadMarketplaceListings(
  includeOwnSubmissions = false,
  adminAccessToken?: string,
  options: MarketplacePageOptions = {},
): Promise<MarketplacePage> {
  const supabase = getSupabaseBrowserClient();
  const sellerOffset = options.sellerOffset === undefined ? 0 : options.sellerOffset;
  const buyerOffset = options.buyerOffset === undefined ? 0 : options.buyerOffset;
  const search = options.search?.trim() ?? "";

  const loadPublicSellerRows = async (offset: number | null) => {
    if (offset === null) return { rows: [], hasMore: false, nextOffset: 0 };
    const attempts = [
      () => {
        let query = supabase.from("market_listing_feed").select("*")
          .order("created_at", { ascending: true }).order("id", { ascending: true });
        if (search) query = query.or(marketplaceSearchFilter(search, ["produce_name", "color", "comment", "country", "region", "district"]));
        return query.range(offset, offset + MARKETPLACE_PAGE_SIZE);
      },
      () => {
        let query = supabase.from("marketplace_listings").select("*")
          .order("created_at", { ascending: true }).order("id", { ascending: true });
        if (search) query = query.or(marketplaceSearchFilter(search, ["produce_name", "country", "region", "district"]));
        return query.range(offset, offset + MARKETPLACE_PAGE_SIZE);
      },
    ];

    let fetchedRows: Awaited<ReturnType<(typeof attempts)[number]>>["data"] = null;
    for (let index = 0; index < attempts.length; index += 1) {
      try {
        const { data, error } = await attempts[index]();
        if (error) throw error;
        fetchedRows = data ?? [];
        break;
      } catch (error) {
        const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
        const canUseFallback = index === 0 &&
          typeof code === "string" &&
          ["42P01", "42703", "PGRST204", "PGRST205"].includes(code);
        if (!canUseFallback) throw error;
      }
    }

    const publicRows = (fetchedRows ?? []).slice(0, MARKETPLACE_PAGE_SIZE);
    if (publicRows.length === 0) {
      return { rows: [], hasMore: false, nextOffset: offset };
    }
    const { data: reservationRows, error: reservationError } = await supabase
      .from("marketplace_listing_reservations")
      .select("listing_id, reservation_status")
      .in("listing_id", publicRows.map((row) => Number(row.id)));
    if (reservationError) throw reservationError;
    const reservationStatusByListing = new Map(
      (reservationRows ?? []).map((row) => [Number(row.listing_id), row.reservation_status as string]),
    );
    return {
      rows: publicRows.map((row) => ({
        ...row,
        reservation_status: reservationStatusByListing.get(Number(row.id)) ?? null,
      })),
      hasMore: (fetchedRows ?? []).length > MARKETPLACE_PAGE_SIZE,
      nextOffset: offset + publicRows.length,
    };
  };

  const loadPublicBuyerRows = async (offset: number | null) => {
    if (offset === null) return { rows: [], hasMore: false, nextOffset: 0 };
    try {
      let query = supabase.from("marketplace_buy_requests").select("*")
        .order("created_at", { ascending: false }).order("id", { ascending: false });
      if (search) query = query.or(marketplaceSearchFilter(search, ["produce_name", "location"]));
      const { data, error } = await query.range(offset, offset + MARKETPLACE_PAGE_SIZE);
      if (error) throw error;
      const fetchedRows = data ?? [];
      const rows = fetchedRows.slice(0, MARKETPLACE_PAGE_SIZE);
      return {
        rows,
        hasMore: fetchedRows.length > MARKETPLACE_PAGE_SIZE,
        nextOffset: offset + rows.length,
      };
    } catch (error) {
      console.error("Could not load public marketplace buyer requests.", error);
      return { rows: [], hasMore: false, nextOffset: offset };
    }
  };

  const [sellerResult, buyerResult] = await Promise.all([
    loadPublicSellerRows(sellerOffset),
    loadPublicBuyerRows(buyerOffset),
  ]);

  let sellerRows = sellerResult.rows;
  let buyerRows = buyerResult.rows;
  const ownedSellerListingIds = new Set<number>();
  const ownedBuyerRequestIds = new Set<number>();
  if (adminAccessToken && options.includeAdminReviewQueue !== false && sellerOffset === 0 && buyerOffset === 0) {
    const response = await fetch("/api/admin/review-queue", {
      headers: { Authorization: `Bearer ${adminAccessToken}` },
      cache: "no-store",
    });
    const reviewQueue = await response.json();
    if (!response.ok) throw new Error(reviewQueue.error ?? "Could not load pending submissions.");
    sellerRows = [...sellerRows, ...(reviewQueue.sellers ?? [])];
    buyerRows = [...buyerRows, ...(reviewQueue.buyers ?? [])];
  }
  if (includeOwnSubmissions && sellerOffset === 0 && buyerOffset === 0) {
    try {
      const response = await fetchWithWebsiteSession("/api/website-submissions", { cache: "no-store" });
      if (response.ok) {
        const ownSubmissions = await response.json();
        sellerRows = [...sellerRows, ...(ownSubmissions.sellers ?? [])];
        buyerRows = [...buyerRows, ...(ownSubmissions.buyers ?? [])];
        for (const listing of ownSubmissions.marketSellers ?? []) {
          const id = Number(listing.id);
          if (Number.isSafeInteger(id) && id > 0) ownedSellerListingIds.add(id);
        }
        for (const request of ownSubmissions.marketBuyers ?? []) {
          const id = Number(request.id);
          if (Number.isSafeInteger(id) && id > 0) ownedBuyerRequestIds.add(id);
        }
      }
    } catch {
      // Public listings remain available if a website account session has expired.
    }
  }

  const sellers = await Promise.all(sellerRows.map(async (row) => {
    let image = "";
    if (row.image_path) {
      image = await getSignedProduceImageUrl(supabase, row.image_path, row.signed_image_url);
    }
    const imageGalleryPaths = Array.isArray(row.image_gallery_paths)
      ? row.image_gallery_paths.filter((path: unknown): path is string => typeof path === "string")
      : [];
    const imageGallery = Array.isArray(row.signed_image_gallery_urls)
      ? row.signed_image_gallery_urls.filter((url: unknown): url is string => typeof url === "string" && Boolean(url))
      : (await Promise.all(imageGalleryPaths.map((path: string) => getSignedProduceImageUrl(supabase, path)))).filter(Boolean);
    return {
      id: Number(row.id), user_id: row.website_user_id ?? row.user_id, account_type: parseWebsiteAccountType(row.account_type), is_own: ownedSellerListingIds.has(Number(row.id)), produce: row.produce_name, weight: String(row.weight),
      available_weight: row.available_weight == null ? String(row.weight) : String(row.available_weight),
      minimum_purchase_weight: row.minimum_purchase_weight == null ? undefined : String(row.minimum_purchase_weight),
      minimum_purchase_unit: isWeightUnit(row.minimum_purchase_unit) ? row.minimum_purchase_unit : row.unit as Unit,
      estimated_delivery_days: parseEstimatedDeliveryDays(row.estimated_delivery_days),
      color: typeof row.color === "string" ? row.color : "",
      comment: typeof row.comment === "string" ? row.comment : "",
      other_details: typeof row.other_details === "string" ? row.other_details : "",
      unit: row.unit as Unit, price: String(row.price), currency: row.currency as Currency,
      seller_price: row.seller_price == null ? undefined : String(row.seller_price),
      platform_fee_rate: row.platform_fee_rate == null ? undefined : Number(row.platform_fee_rate),
      platform_fee_amount: row.platform_fee_amount == null ? undefined : String(row.platform_fee_amount),
      seller: "", country: row.country, region: row.region, district: row.district,
      location: [row.district, row.region, row.country].filter(Boolean).join(", "), email: "", phone: "",
      image, image_path: row.image_path, image_gallery_paths: imageGalleryPaths, image_gallery: imageGallery, accent: "#43866b", status: row.status as SubmissionStatus,
      reservation_status: row.reservation_status ?? null,
      marketplace_state: row.marketplace_state,
      is_active: row.is_active,
      review_message: row.review_message,
      pending_reason: typeof row.pending_reason === "string" ? row.pending_reason : undefined,
      website_account_seller: row.website_account_seller === true,
    } satisfies Seller;
  }));
  const buyers = buyerRows.map((row) => ({
    id: Number(row.id), user_id: row.website_user_id ?? row.user_id, account_type: parseWebsiteAccountType(row.account_type), is_own: ownedBuyerRequestIds.has(Number(row.id)), produce: row.produce_name, weight: String(row.weight),
    unit: row.unit as Unit, color: row.color, shape: typeof row.shape === "string" ? row.shape : "", quality: row.quality,
    offer: String(row.offer), currency: row.currency as Currency, buyer: row.buyer_name, location: row.location,
    email: "", phone: "", status: row.status as SubmissionStatus, review_message: row.review_message,
    pending_reason: typeof row.pending_reason === "string" ? row.pending_reason : undefined,
    offer_enabled: row.offer_enabled === true,
  } satisfies Buyer));
  return {
    sellers,
    buyers,
    sellerHasMore: sellerResult.hasMore,
    buyerHasMore: buyerResult.hasMore,
    sellerNextOffset: sellerResult.nextOffset,
    buyerNextOffset: buyerResult.nextOffset,
  };
}

function mergeMarketplacePage<T extends { id: number }>(fresh: T[], retained: T[]) {
  const freshIds = new Set(fresh.map((item) => item.id));
  return [...fresh, ...retained.filter((item) => !freshIds.has(item.id))];
}

async function loadAdminAccounts(
  accessToken: string,
  query: { page: number; filter: AdminAccountFilter; search: string },
): Promise<AdminAccountPage> {
  const params = new URLSearchParams({
    page: String(query.page),
    filter: query.filter,
    search: query.search,
  });
  const response = await fetch(`/api/admin/website-accounts?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not load website accounts.");
  if (typeof result !== "object" || result === null || !Array.isArray(result.accounts) ||
    !Number.isSafeInteger(result.page) || !Number.isSafeInteger(result.totalCount) ||
    !Number.isSafeInteger(result.pendingLicenceAccountCount) ||
    !Number.isSafeInteger(result.pendingAccountTypeChangeCount)) {
    throw new Error("Account page data is invalid.");
  }
  return {
    accounts: result.accounts as WebsiteAccount[],
    page: result.page as number,
    totalCount: result.totalCount as number,
    pendingLicenceAccountCount: result.pendingLicenceAccountCount as number,
    pendingAccountTypeChangeCount: result.pendingAccountTypeChangeCount as number,
  };
}

async function loadAdminSalesLedger(accessToken: string): Promise<SalesLedgerData> {
  const response = await fetch("/api/admin/sales-ledger", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not load the marketplace sales ledger.");
  if (typeof result !== "object" || result === null || !Array.isArray(result.transactions) || !Array.isArray(result.subscriptions) ||
    typeof result.timeZone !== "string" || typeof result.periods !== "object" || result.periods === null) {
    throw new Error("Marketplace sales ledger data is invalid.");
  }
  return result as SalesLedgerData;
}

async function loadAdminCertificates(accessToken: string, accountIds: string[]): Promise<AdminCertificate[]> {
  if (!accountIds.length) return [];
  const params = new URLSearchParams({ accountIds: accountIds.join(",") });
  const response = await fetch(`/api/admin/certificates?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not load licence reviews.");
  return result.certificates as AdminCertificate[];
}

async function loadAdminTranslations(accessToken: string): Promise<AdminTranslationCatalog> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const [response, emailResponse] = await Promise.all([
    fetch("/api/admin/translations", { headers, cache: "no-store" }),
    fetch("/api/admin/email-translations", { headers, cache: "no-store" }),
  ]);
  const [result, emailResult] = await Promise.all([response.json(), emailResponse.json()]);
  if (!response.ok) throw new Error(result.error ?? "Could not load translation pairs.");
  if (!emailResponse.ok) throw new Error(emailResult.error ?? "Could not load email translations.");
  if (!Array.isArray(result.translations) || !Array.isArray(result.pendingPhrases) || !Array.isArray(emailResult.translations)) {
    throw new Error("Translation catalog data is invalid.");
  }
  return {
    translations: result.translations as TranslationPair[],
    pendingPhrases: result.pendingPhrases as PendingTranslationPhrase[],
    emailTranslations: emailResult.translations as EmailTemplateTranslation[],
  };
}

async function loadAdminSiteContent(accessToken: string, scope?: "homepage"): Promise<{ swahiliEnabled?: boolean; headlineFontSize: number; headlineSpeedSeconds: number; sellerCardsPerColumn: number; buyerCardsPerColumn: number; marketplaceCardAppearance: MarketplaceCardAppearanceSettings; accountCreationDisabled?: boolean; nonAdminSignInDisabled?: boolean; marketplaceTransactionsDisabled?: boolean; marketplaceContactDetailsEnabled?: boolean; homepageAnnouncement: string; headlines: HomepageHeadline[]; welcomeHeroHidden: boolean; welcomeHeroSettings: WelcomeHeroSettings }> {
  const response = await fetch(`/api/admin/site-content${scope ? `?scope=${scope}` : ""}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not load homepage and language settings.");
  const welcomeHeroSettings = parsePublicWelcomeHeroSettings(result.welcomeHeroSettings);
  const marketplaceCardAppearance = parseMarketplaceCardAppearanceSettings(result.marketplaceCardAppearance);
  if ((scope !== "homepage" && (typeof result.swahiliEnabled !== "boolean" || typeof result.accountCreationDisabled !== "boolean" || typeof result.nonAdminSignInDisabled !== "boolean" || typeof result.marketplaceTransactionsDisabled !== "boolean" || typeof result.marketplaceContactDetailsEnabled !== "boolean")) || typeof result.homepageAnnouncement !== "string" || typeof result.welcomeHeroHidden !== "boolean" || !welcomeHeroSettings || !Number.isInteger(result.headlineFontSize) ||
    result.headlineFontSize < 24 || result.headlineFontSize > 72 || !Number.isInteger(result.headlineSpeedSeconds) || result.headlineSpeedSeconds < 10 || result.headlineSpeedSeconds > 120 || !Number.isSafeInteger(result.sellerCardsPerColumn) || result.sellerCardsPerColumn < 1 ||
    !Number.isSafeInteger(result.buyerCardsPerColumn) || result.buyerCardsPerColumn < 1 || !marketplaceCardAppearance || !Array.isArray(result.headlines) ||
    !result.headlines.every((headline: unknown) =>
      typeof headline === "object" && headline !== null &&
      "id" in headline && typeof headline.id === "string" &&
      "main_phrase" in headline && typeof headline.main_phrase === "string" &&
      "accent_phrase" in headline && typeof headline.accent_phrase === "string",
    )) {
    throw new Error("Homepage and language settings are invalid.");
  }
  return {
    ...(typeof result.swahiliEnabled === "boolean" ? { swahiliEnabled: result.swahiliEnabled } : {}),
    headlineFontSize: result.headlineFontSize,
    headlineSpeedSeconds: result.headlineSpeedSeconds,
    sellerCardsPerColumn: result.sellerCardsPerColumn,
    buyerCardsPerColumn: result.buyerCardsPerColumn,
    marketplaceCardAppearance,
    ...(typeof result.accountCreationDisabled === "boolean" ? { accountCreationDisabled: result.accountCreationDisabled } : {}),
    ...(typeof result.nonAdminSignInDisabled === "boolean" ? { nonAdminSignInDisabled: result.nonAdminSignInDisabled } : {}),
    ...(typeof result.marketplaceTransactionsDisabled === "boolean" ? { marketplaceTransactionsDisabled: result.marketplaceTransactionsDisabled } : {}),
    ...(typeof result.marketplaceContactDetailsEnabled === "boolean" ? { marketplaceContactDetailsEnabled: result.marketplaceContactDetailsEnabled } : {}),
    homepageAnnouncement: result.homepageAnnouncement,
    headlines: result.headlines,
    welcomeHeroHidden: result.welcomeHeroHidden,
    welcomeHeroSettings,
  };
}

async function loadAdminSubscriptions(accessToken: string): Promise<{
  plans: SubscriptionPlan[];
  pendingSubscriptions: AccountSubscription[];
  trialSettings: SubscriptionTrialSettings | null;
}> {
  const response = await fetch("/api/admin/subscriptions", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not load subscription administration data.");
  return {
    plans: result.plans as SubscriptionPlan[],
    pendingSubscriptions: result.pendingSubscriptions as AccountSubscription[],
    trialSettings: result.trialSettings && typeof result.trialSettings.disabled === "boolean" &&
      Number.isInteger(result.trialSettings.days)
      ? { disabled: result.trialSettings.disabled, days: result.trialSettings.days }
      : null,
  };
}

export default function Marketplace() {
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [sellerCardsPerColumn, setSellerCardsPerColumn] = useState(4);
  const [buyerCardsPerColumn, setBuyerCardsPerColumn] = useState(4);
  const [websiteAccounts, setWebsiteAccounts] = useState<WebsiteAccount[]>([]);
  const [websiteAccountsTotalCount, setWebsiteAccountsTotalCount] = useState(0);
  const [pendingLicenceAccountCount, setPendingLicenceAccountCount] = useState(0);
  const [pendingAccountTypeChangeCount, setPendingAccountTypeChangeCount] = useState(0);
  const [accountPageStatus, setAccountPageStatus] = useState<"idle" | "loading" | "loaded" | "error">("idle");
  const [usdEnabled, setUsdEnabled] = useState(true);
  const [currencySettingsLoaded, setCurrencySettingsLoaded] = useState(!isSupabaseConfigured);
  const [listingFeePercent, setListingFeePercent] = useState(5);
  const [listingFeePercentInput, setListingFeePercentInput] = useState("5");
  const [listingFeeUpdatedAt, setListingFeeUpdatedAt] = useState<string | null>(null);
  const [listingFeeSettingsLoaded, setListingFeeSettingsLoaded] = useState(!isSupabaseConfigured);
  const [autoPublishSubmissions, setAutoPublishSubmissions] = useState(false);
  const [autoPublishSettingsLoaded, setAutoPublishSettingsLoaded] = useState(!isSupabaseConfigured);
  const [autoPublishSettingsError, setAutoPublishSettingsError] = useState("");
  const [autoPublishSettingsBusy, setAutoPublishSettingsBusy] = useState(false);
  const listingFeeDraftDirty = useRef(false);
  const [marketHours, setMarketHours] = useState<MarketHoursSchedule>(defaultMarketHours);
  const [marketHoursDraft, setMarketHoursDraft] = useState<MarketHoursSchedule>(defaultMarketHours);
  const [marketHoursLoaded, setMarketHoursLoaded] = useState(!isSupabaseConfigured);
  const [marketHoursHasSnapshot, setMarketHoursHasSnapshot] = useState(false);
  const marketHoursLastSuccessAt = useRef<number | null>(null);
  const marketHoursDraftDirty = useRef(false);
  const [marketIsOpen, setMarketIsOpen] = useState(!isSupabaseConfigured);
  const [currentMarketHours, setCurrentMarketHours] = useState<string | null>(null);
  const [nextMarketOpenAt, setNextMarketOpenAt] = useState<string | null>(null);
  const [marketHoursError, setMarketHoursError] = useState("");
  const [marketHoursIsStale, setMarketHoursIsStale] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [accountSearchQuery, setAccountSearchQuery] = useState("");
  const [accountFilter, setAccountFilter] = useState<AdminAccountFilter>("all");
  const [accountPage, setAccountPage] = useState(1);
  const accountPageLoadedKey = useRef("");
  const accountListRef = useRef<HTMLDivElement>(null);
  const accountListScrollTop = useRef<number | null>(null);
  const [adminSalesLedger, setAdminSalesLedger] = useState<SalesLedgerData | null>(null);
  const [adminSalesLedgerError, setAdminSalesLedgerError] = useState("");
  const [salesLedgerChartGranularity, setSalesLedgerChartGranularity] = useState<SalesLedgerChartGranularity>("month");
  const [salesLedgerChartStartDate, setSalesLedgerChartStartDate] = useState(() => {
    const today = salesLedgerPeriodKeys(new Date(), "Africa/Dar_es_Salaam").day;
    return `${today.slice(0, 4)}-01-01`;
  });
  const [salesLedgerChartEndDate, setSalesLedgerChartEndDate] = useState(() =>
    salesLedgerPeriodKeys(new Date(), "Africa/Dar_es_Salaam").day);
  const [salesLedgerChartCurrency, setSalesLedgerChartCurrency] = useState<Currency>("TZS");
  const [selectedSalesLedgerChartPoint, setSelectedSalesLedgerChartPoint] = useState<{
    bucketKey: string;
    metric: SalesLedgerChartMetric;
  } | null>(null);
  const [salesLedgerExportBusy, setSalesLedgerExportBusy] = useState<"excel" | "pdf" | null>(null);
  const [salesLedgerExportError, setSalesLedgerExportError] = useState("");
  const [salesLedgerSearchInput, setSalesLedgerSearchInput] = useState("");
  const [salesLedgerSearch, setSalesLedgerSearch] = useState("");
  const [salesLedgerCurrency, setSalesLedgerCurrency] = useState<"all" | Currency>("all");
  const [salesLedgerStatus, setSalesLedgerStatus] = useState("all");
  const [salesLedgerPeriod, setSalesLedgerPeriod] = useState<SalesLedgerPeriodFilter>("all");
  const [salesLedgerPage, setSalesLedgerPage] = useState(1);
  const [salesLedgerView, setSalesLedgerView] = useState<"payments" | "subscriptions">("payments");
  const [subscriptionLedgerPage, setSubscriptionLedgerPage] = useState(1);
  const [translationPairs, setTranslationPairs] = useState<TranslationPair[]>(() =>
    readCachedTranslationPairs() ?? []);
  const [adminTranslationPairs, setAdminTranslationPairs] = useState<TranslationPair[]>([]);
  const [pendingTranslationPhrases, setPendingTranslationPhrases] = useState<PendingTranslationPhrase[]>([]);
  const [emailTemplateTranslations, setEmailTemplateTranslations] = useState<EmailTemplateTranslation[]>([]);
  const translationCatalogRequest = useRef(0);
  const [translationForm, setTranslationForm] = useState({ english_phrase: "", swahili_phrase: "" });
  const [editingTranslationId, setEditingTranslationId] = useState<string | null>(null);
  const [selectedTranslationPhrase, setSelectedTranslationPhrase] = useState<PendingTranslationPhrase | null>(null);
  const [editingEmailTemplateKey, setEditingEmailTemplateKey] = useState<EmailTemplateKey | null>(null);
  const [emailTranslationForm, setEmailTranslationForm] = useState({ swahili_subject: "", swahili_body: "" });
  const [translationSearch, setTranslationSearch] = useState("");
  const [translationPendingPage, setTranslationPendingPage] = useState(1);
  const [swahiliEnabled, setSwahiliEnabled] = useState(true);
  const [accountCreationDisabled, setAccountCreationDisabled] = useState(false);
  const [nonAdminSignInDisabled, setNonAdminSignInDisabled] = useState(false);
  const [marketplaceTransactionsDisabled, setMarketplaceTransactionsDisabled] = useState(false);
  const [marketplaceContactDetailsEnabled, setMarketplaceContactDetailsEnabled] = useState(false);
  const [signOutAllUsersAction, setSignOutAllUsersAction] = useState(false);
  const [homepageAnnouncement, setHomepageAnnouncement] = useState("");
  const [homepageAnnouncementDraft, setHomepageAnnouncementDraft] = useState("");
  const homepageAnnouncementDirty = useRef(false);
  const [siteContentLoaded, setSiteContentLoaded] = useState(false);
  const [footerContact, setFooterContact] = useState<FooterContact>({ phone: "", email: "" });
  const [footerContactError, setFooterContactError] = useState("");
  const [homepageHeadlines, setHomepageHeadlines] = useState<HomepageHeadline[]>([]);
  const [welcomeHeroSettings, setWelcomeHeroSettings] = useState<WelcomeHeroSettings | null>(null);
  const [welcomeHeroHidden, setWelcomeHeroHidden] = useState(false);
  const [homepageHeadlineFontSize, setHomepageHeadlineFontSize] = useState(49);
  const [homepageHeadlineFontSizeInput, setHomepageHeadlineFontSizeInput] = useState("49");
  const [homepageHeadlineSpeedSeconds, setHomepageHeadlineSpeedSeconds] = useState(36);
  const [homepageHeadlineSpeedSecondsInput, setHomepageHeadlineSpeedSecondsInput] = useState("36");
  const [sellerCardsPerColumnInput, setSellerCardsPerColumnInput] = useState("4");
  const [buyerCardsPerColumnInput, setBuyerCardsPerColumnInput] = useState("4");
  const [marketplaceCardAppearance, setMarketplaceCardAppearance] = useState(DEFAULT_MARKETPLACE_CARD_APPEARANCE);
  const [sellerContacts, setSellerContacts] = useState<Record<number, MarketplaceContact>>({});
  const [buyerContacts, setBuyerContacts] = useState<Record<number, MarketplaceContact>>({});
  const [marketplaceContactsLoading, setMarketplaceContactsLoading] = useState(false);
  const marketplaceContactsRequest = useRef(0);
  const [marketplaceContactNow, setMarketplaceContactNow] = useState(0);
  const homepageHeadlineWindowRef = useRef<HTMLDivElement>(null);
  const homepageHeadlineGroupRef = useRef<HTMLDivElement>(null);
  const [homepageHeadlineOverflowing, setHomepageHeadlineOverflowing] = useState(false);
  const [homepageHeadlineRepeatCount, setHomepageHeadlineRepeatCount] = useState(2);
  const [failedSellerImageIds, setFailedSellerImageIds] = useState<Set<number>>(() => new Set());
  const [sellerEmptySlotCount, setSellerEmptySlotCount] = useState(4);
  const [buyerEmptySlotCount, setBuyerEmptySlotCount] = useState(4);
  const filteredSalesLedgerTransactions = useMemo(() => {
    const transactions = adminSalesLedger?.transactions ?? [];
    const query = salesLedgerSearch.trim().toLocaleLowerCase();
    const currentPeriods = adminSalesLedger
      ? salesLedgerPeriodKeys(new Date(), adminSalesLedger.timeZone)
      : null;
    return transactions.filter((transaction) => {
      if (salesLedgerCurrency !== "all" && transaction.currency !== salesLedgerCurrency) return false;
      if (salesLedgerStatus !== "all" && transaction.status !== salesLedgerStatus) return false;
      if (query && !`${transaction.controlNumber} ${transaction.produceName}`.toLocaleLowerCase().includes(query)) return false;
      if (salesLedgerPeriod !== "all" && currentPeriods && adminSalesLedger) {
        const transactionPeriods = salesLedgerPeriodKeys(new Date(transaction.verifiedAt), adminSalesLedger.timeZone);
        const periodKey = salesLedgerPeriod === "today" ? "day"
          : salesLedgerPeriod === "thisWeek" ? "week"
            : salesLedgerPeriod === "thisMonth" ? "month" : "year";
        if (transactionPeriods[periodKey] !== currentPeriods[periodKey]) return false;
      }
      return true;
    });
  }, [adminSalesLedger, salesLedgerCurrency, salesLedgerPeriod, salesLedgerSearch, salesLedgerStatus]);
  const salesLedgerChartBuckets = useMemo(() => {
    if (!adminSalesLedger) return [];
    const buckets = createSalesLedgerChartBuckets(
      salesLedgerChartStartDate,
      salesLedgerChartEndDate,
      salesLedgerChartGranularity,
    );
    const bucketsByKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
    const bucketForDate = (date: string) => {
      const localDate = salesLedgerPeriodKeys(new Date(date), adminSalesLedger.timeZone).day;
      if (localDate < salesLedgerChartStartDate || localDate > salesLedgerChartEndDate) return undefined;
      const key = salesLedgerChartBucketKey(localDate, salesLedgerChartGranularity);
      return key ? bucketsByKey.get(key) : undefined;
    };

    for (const transaction of adminSalesLedger.transactions) {
      if (transaction.currency !== salesLedgerChartCurrency) continue;
      const bucket = bucketForDate(transaction.verifiedAt);
      if (!bucket) continue;
      bucket.values.grossSales += transaction.grossSales;
      bucket.values.sellerAmount += transaction.sellerAmount;
      bucket.values.marketplaceFee += transaction.marketplaceFee;
    }
    for (const subscription of adminSalesLedger.subscriptions) {
      if (subscription.currency !== salesLedgerChartCurrency) continue;
      const bucket = bucketForDate(subscription.paidAt);
      if (bucket) bucket.values.subscriptionRevenue += subscription.amount;
    }
    return buckets;
  }, [
    adminSalesLedger,
    salesLedgerChartCurrency,
    salesLedgerChartEndDate,
    salesLedgerChartGranularity,
    salesLedgerChartStartDate,
  ]);
  const salesLedgerChartMax = Math.max(
    0,
    ...salesLedgerChartBuckets.flatMap((bucket) => Object.values(bucket.values)),
  );
  const salesLedgerChartMetrics: { key: SalesLedgerChartMetric; label: string }[] = [
    { key: "grossSales", label: "Gross sales" },
    { key: "sellerAmount", label: "Seller amount" },
    { key: "marketplaceFee", label: "Mazaomarket fee" },
    { key: "subscriptionRevenue", label: "Seller/buyer subscriptions" },
  ];
  const selectedSalesLedgerChartBucket = selectedSalesLedgerChartPoint
    ? salesLedgerChartBuckets.find((bucket) => bucket.key === selectedSalesLedgerChartPoint.bucketKey)
    : undefined;
  const selectedSalesLedgerChartMetric = selectedSalesLedgerChartPoint
    ? salesLedgerChartMetrics.find((metric) => metric.key === selectedSalesLedgerChartPoint.metric)
    : undefined;
  const salesLedgerChartRangeValid = Boolean(
    salesLedgerChartStartDate &&
    salesLedgerChartEndDate &&
    salesLedgerChartStartDate <= salesLedgerChartEndDate
  );
  const exportSalesLedgerChart = async (format: "excel" | "pdf") => {
    if (!salesLedgerChartRangeValid || !salesLedgerChartBuckets.length) {
      setSalesLedgerExportError("Choose a valid date range with chart periods before downloading.");
      return;
    }
    setSalesLedgerExportBusy(format);
    setSalesLedgerExportError("");
    try {
      const report: SalesLedgerTrendReport = {
        grouping: salesLedgerChartGranularity,
        startDate: salesLedgerChartStartDate,
        endDate: salesLedgerChartEndDate,
        currency: salesLedgerChartCurrency,
        rows: salesLedgerChartBuckets.map((bucket) => ({
          period: bucket.label,
          grossSales: bucket.values.grossSales,
          sellerAmount: bucket.values.sellerAmount,
          marketplaceFee: bucket.values.marketplaceFee,
          subscriptionRevenue: bucket.values.subscriptionRevenue,
        })),
      };
      const { downloadSalesLedgerTrendExcel, downloadSalesLedgerTrendPdf } = await import("@/lib/ledger-report");
      if (format === "excel") downloadSalesLedgerTrendExcel(report);
      else downloadSalesLedgerTrendPdf(report);
    } catch (error) {
      setSalesLedgerExportError(error instanceof Error
        ? `Could not create the ${format === "excel" ? "Excel" : "PDF"} download: ${error.message}`
        : `Could not create the ${format === "excel" ? "Excel" : "PDF"} download.`);
    } finally {
      setSalesLedgerExportBusy(null);
    }
  };
  const salesLedgerPageCount = Math.max(1, Math.ceil(filteredSalesLedgerTransactions.length / SALES_LEDGER_PAGE_SIZE));
  const activeSalesLedgerPage = Math.min(salesLedgerPage, salesLedgerPageCount);
  const visibleSalesLedgerTransactions = filteredSalesLedgerTransactions.slice(
    (activeSalesLedgerPage - 1) * SALES_LEDGER_PAGE_SIZE,
    activeSalesLedgerPage * SALES_LEDGER_PAGE_SIZE,
  );
  const subscriptionLedgerEntries = adminSalesLedger?.subscriptions ?? [];
  const subscriptionLedgerPageCount = Math.max(1, Math.ceil(subscriptionLedgerEntries.length / SALES_LEDGER_PAGE_SIZE));
  const activeSubscriptionLedgerPage = Math.min(subscriptionLedgerPage, subscriptionLedgerPageCount);
  const visibleSubscriptionLedgerEntries = subscriptionLedgerEntries.slice(
    (activeSubscriptionLedgerPage - 1) * SALES_LEDGER_PAGE_SIZE,
    activeSubscriptionLedgerPage * SALES_LEDGER_PAGE_SIZE,
  );
  const translatedTranslationPhraseKeys = useMemo(() =>
    new Set(adminTranslationPairs.map((pair) => normalizeTranslationPhrase(pair.english_phrase))),
  [adminTranslationPairs]);
  const filteredPendingTranslationPhrases = useMemo(() => {
    const search = translationSearch.trim().toLocaleLowerCase();
    return pendingTranslationPhrases.filter((phrase) =>
      !translatedTranslationPhraseKeys.has(normalizeTranslationPhrase(phrase.english_phrase)) &&
      (!search || phrase.english_phrase.toLocaleLowerCase().includes(search)));
  }, [pendingTranslationPhrases, translatedTranslationPhraseKeys, translationSearch]);
  const visiblePendingTranslationPhrases = filteredPendingTranslationPhrases.slice(0, translationPendingPage * 50);
  const filteredTranslationPairs = useMemo(() => {
    const search = translationSearch.trim().toLocaleLowerCase();
    return adminTranslationPairs.filter((pair) =>
      !search || pair.english_phrase.toLocaleLowerCase().includes(search));
  }, [adminTranslationPairs, translationSearch]);
  const filteredEmailTemplates = useMemo(() => {
    const search = translationSearch.trim().toLocaleLowerCase();
    const translationsByKey = new Map(emailTemplateTranslations.map((translation) => [translation.template_key, translation]));
    return Object.entries(emailTemplateCatalog).flatMap(([key, template]) => {
      const templateKey = key as EmailTemplateKey;
      const translation = translationsByKey.get(templateKey);
      const matches = !search || search === "email" || [
        template.label,
        template.subject,
        template.body,
        translation?.swahili_subject ?? "",
        translation?.swahili_body ?? "",
      ].some((value) => value.toLocaleLowerCase().includes(search));
      return matches ? [{ key: templateKey, ...template, translation }] : [];
    });
  }, [emailTemplateTranslations, translationSearch]);
  const homepageHeadlineStyle = {
    "--homepage-headline-font-size": `${homepageHeadlineFontSize}px`,
  } as CSSProperties & { "--homepage-headline-font-size": string };
  useLayoutEffect(() => {
    const windowElement = homepageHeadlineWindowRef.current;
    const groupElement = homepageHeadlineGroupRef.current;
    if (!windowElement || !groupElement || !homepageHeadlines.length) {
      setHomepageHeadlineOverflowing(false);
      setHomepageHeadlineRepeatCount(2);
      return;
    }

    let active = true;
    const measureOverflow = () => {
      const groupWidth = groupElement.scrollWidth;
      const containerWidth = windowElement.clientWidth;
      const shouldScroll = homepageHeadlines.length > 0;
      const repeatCount = shouldScroll && groupWidth > 0
        ? Math.max(2, Math.ceil(containerWidth / groupWidth) + 1)
        : 2;
      setHomepageHeadlineOverflowing((current) => current === shouldScroll ? current : shouldScroll);
      setHomepageHeadlineRepeatCount((current) => current === repeatCount ? current : repeatCount);
    };
    const resizeObserver = new ResizeObserver(measureOverflow);
    const mutationObserver = new MutationObserver(measureOverflow);
    resizeObserver.observe(windowElement);
    resizeObserver.observe(groupElement);
    mutationObserver.observe(groupElement, { childList: true, characterData: true, subtree: true });
    window.addEventListener("resize", measureOverflow);
    measureOverflow();
    void document.fonts.ready.then(() => {
      if (active) measureOverflow();
    });

    return () => {
      active = false;
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("resize", measureOverflow);
    };
  }, [
    homepageHeadlines,
    homepageAnnouncement,
    homepageHeadlineFontSize,
    homepageHeadlineOverflowing,
  ]);
  const [homepageHeadlineForm, setHomepageHeadlineForm] = useState({ mainPhrase: "", accentPhrase: "" });
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>([]);
  const [pendingSubscriptions, setPendingSubscriptions] = useState<AccountSubscription[]>([]);
  const [subscriptionTrialSettings, setSubscriptionTrialSettings] = useState<SubscriptionTrialSettings>({ disabled: false, days: 14 });
  const [subscriptionTrialSettingsLoaded, setSubscriptionTrialSettingsLoaded] = useState(false);
  const [subscriptionPlanForm, setSubscriptionPlanForm] = useState({ months: "", price_tzs: "", price_usd: "" });
  const [editingSubscriptionPlanId, setEditingSubscriptionPlanId] = useState<string | null>(null);
  const [userSubscriptionPlans, setUserSubscriptionPlans] = useState<SubscriptionPlan[]>([]);
  const [subscriptionPaymentMethods, setSubscriptionPaymentMethods] = useState<SubscriptionPaymentMethod[]>([]);
  const [subscriptionPaymentInstructions, setSubscriptionPaymentInstructions] = useState("");
  const [activeSubscription, setActiveSubscription] = useState<AccountSubscription | null>(null);
  const [scheduledSubscription, setScheduledSubscription] = useState<AccountSubscription | null>(null);
  const [userSubscriptionTrial, setUserSubscriptionTrial] = useState<WebsiteAccountTrial | null>(null);
  const [trialRemainingDaysSnapshot, setTrialRemainingDaysSnapshot] = useState<{ expiresAt: string; days: number } | null>(null);
  const [pendingUserSubscription, setPendingUserSubscription] = useState<AccountSubscription | null>(null);
  const [previousSubscription, setPreviousSubscription] = useState<AccountSubscription | null>(null);
  const [selectedSubscriptionRequest, setSelectedSubscriptionRequest] = useState<{ planId: string; currency: Currency } | null>(null);
  const [subscriptionReceiptName, setSubscriptionReceiptName] = useState("");
  const [subscriptionRejectionNotes, setSubscriptionRejectionNotes] = useState<Record<string, string>>({});
  const [userSubscriptionLoaded, setUserSubscriptionLoaded] = useState(false);
  const [userSubscriptionError, setUserSubscriptionError] = useState("");
  const [userSubscriptionAccountId, setUserSubscriptionAccountId] = useState("");
  const userSubscriptionRequestId = useRef(0);
  const [userSubscriptionAccessStatus, setUserSubscriptionAccessStatus] = useState<"active" | "inactive" | "checking" | "error">("checking");
  const [userSubscriptionAccessAccountId, setUserSubscriptionAccessAccountId] = useState("");
  const userSubscriptionAccessAccountIdRef = useRef("");
  const userSubscriptionAccessRequestId = useRef(0);
  const [language, setLanguage] = useState<Language>("en");
  const [certificates, setCertificates] = useState<Partial<Record<CertificateKind, CertificateSubmission>>>({});
  const [certificateFiles, setCertificateFiles] = useState<Partial<Record<CertificateKind, File>>>({});
  const licenceFileInputRef = useRef<HTMLInputElement>(null);
  const [adminCertificates, setAdminCertificates] = useState<AdminCertificate[]>([]);
  const [accountTypeChangeReviewMessages, setAccountTypeChangeReviewMessages] = useState<Record<string, string>>({});
  const [myMarketProduce, setMyMarketProduce] = useState<AccountMarketListing[]>([]);
  const [myWantedProduce, setMyWantedProduce] = useState<AccountWantedProduce[]>([]);
  const [accountMarketLoaded, setAccountMarketLoaded] = useState<{ accountId: string; selling: boolean; buying: boolean }>({ accountId: "", selling: false, buying: false });
  const [accountMarketError, setAccountMarketError] = useState("");
  const [userAccountListSearch, setUserAccountListSearch] = useState("");
  const [userAccountListFilter, setUserAccountListFilter] = useState<"all" | "pending" | "rejected">("all");
  const [userAccountListPage, setUserAccountListPage] = useState(1);
  const accountListScroll = useRef({ submissions: 0, market: 0, wanted: 0 });
  const submissionsListRef = useRef<HTMLDivElement>(null);
  const marketListRef = useRef<HTMLDivElement>(null);
  const wantedListRef = useRef<HTMLDivElement>(null);
  const [certificateRejectionMessages, setCertificateRejectionMessages] = useState<Record<string, string>>({});
  const [busyCertificate, setBusyCertificate] = useState<CertificateKind | string | null>(null);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);
  const [busyActions, setBusyActions] = useState<Set<string>>(() => new Set());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [listingDetailsSeller, setListingDetailsSeller] = useState<Seller | null>(null);
  const [listingDetailsBuyer, setListingDetailsBuyer] = useState<Buyer | null>(null);
  const listingDetailsCloseButton = useRef<HTMLButtonElement>(null);
  const [editingMarketPost, setEditingMarketPost] = useState<AccountMarketListing | null>(null);
  const [editingBuyerRequestId, setEditingBuyerRequestId] = useState<number | null>(null);
  const [editingMarketPriceUnit, setEditingMarketPriceUnit] = useState<WeightUnit>("kg");
  const [editingMarketListingUnit, setEditingMarketListingUnit] = useState<WeightUnit>("kg");
  const [marketPhotoDraft, setMarketPhotoDraft] = useState<{
    listingId: number;
    primaryImageData: string;
    galleryPaths: string[];
    galleryUrls: string[];
    galleryImageData: string[];
  } | null>(null);
  const returnToOrdersAfterSignIn = useRef(false);
  const [privateOfferRequest, setPrivateOfferRequest] = useState<Buyer | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [activeAdminPanel, setActiveAdminPanel] = useState<AdminPanel | null>(null);
  const [user, setUser] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [userId, setUserId] = useState("");
  const [websiteAccountType, setWebsiteAccountType] = useState<WebsiteAccountType | null>(null);
  const [registrationAccountType, setRegistrationAccountType] = useState<WebsiteAccountType | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacySecurityAccepted, setPrivacySecurityAccepted] = useState(false);
  const [websiteAccountDetailsRequired, setWebsiteAccountDetailsRequired] = useState(false);
  const [websitePersonalDetailsRequired, setWebsitePersonalDetailsRequired] = useState(false);
  const [websiteNinRequired, setWebsiteNinRequired] = useState(false);
  const [accountOrderStatusChannel, setAccountOrderStatusChannel] = useState("");
  const [marketplaceOrdersNeedingAction, setMarketplaceOrdersNeedingAction] = useState(0);
  const [staffMarketplaceQueueCounts, setStaffMarketplaceQueueCounts] = useState<{
    userId: string;
    disputes: number;
    refunds: number;
    deliveries: number;
  } | null>(null);
  const [cartListingIds, setCartListingIds] = useState<Set<number>>(() => new Set());
  const [cartListingAccountId, setCartListingAccountId] = useState("");
  const [sellerOpenOrdersCount, setSellerOpenOrdersCount] = useState(0);
  const [buyerOpenOrdersCount, setBuyerOpenOrdersCount] = useState(0);
  const [buyerAwaitingPaymentItemCount, setBuyerAwaitingPaymentItemCount] = useState(0);
  const [privateOffersCount, setPrivateOffersCount] = useState(0);
  const [sellingCount, setSellingCount] = useState(0);
  const [buyingCount, setBuyingCount] = useState(0);
  const [commerceCountsLoadedAccount, setCommerceCountsLoadedAccount] = useState("");
  const updateAccountMenuCounts = useCallback((counts: { sellerOpenOrdersCount: number; buyerOpenOrdersCount: number; buyerAwaitingPaymentItemCount: number; privateOffersCount: number; sellingCount: number; buyingCount: number; cartListingIds: number[] }) => {
    setSellerOpenOrdersCount(counts.sellerOpenOrdersCount);
    setBuyerOpenOrdersCount(counts.buyerOpenOrdersCount);
    setBuyerAwaitingPaymentItemCount(counts.buyerAwaitingPaymentItemCount);
    setPrivateOffersCount(counts.privateOffersCount);
    setSellingCount(counts.sellingCount);
    setBuyingCount(counts.buyingCount);
    setCartListingIds(new Set(counts.cartListingIds));
    setCartListingAccountId(userId);
    setCommerceCountsLoadedAccount(userId);
  }, [userId]);
  const [role, setRole] = useState<"user" | "admin" | "staff" | null>(null);
  const isUserTrialActive = Boolean(
    userSubscriptionTrial &&
    Date.parse(userSubscriptionTrial.startsAt) <= marketplaceContactNow &&
    Date.parse(userSubscriptionTrial.expiresAt) > marketplaceContactNow,
  );
  const userSubscriptionTrialDaysRemaining = userSubscriptionTrial && isUserTrialActive &&
    trialRemainingDaysSnapshot?.expiresAt === userSubscriptionTrial.expiresAt
    ? trialRemainingDaysSnapshot.days
    : null;
  const hasActiveBuyerSubscription = Boolean(
    role === "user" && userId && userSubscriptionAccessAccountId === userId &&
    userSubscriptionAccessStatus === "active",
  );
  const buyerSubscriptionStatus: "active" | "inactive" | "checking" | "error" =
    role !== "user" || !userId || userSubscriptionAccessAccountId !== userId
      ? "checking"
      : userSubscriptionAccessStatus;
  const needsSubscriptionReminder = Boolean(
    user && role === "user" && userSubscriptionLoaded &&
    userSubscriptionAccountId === userId && !userSubscriptionError &&
    !hasActiveBuyerSubscription && !activeSubscription && !scheduledSubscription && !pendingUserSubscription,
  );
  const [staffPermissions, setStaffPermissions] = useState<StaffPermission[]>([]);
  const [staffRoles, setStaffRoles] = useState<StaffRoleDetails[]>([]);
  const [staffAccessStatus, setStaffAccessStatus] = useState<"idle" | "loading" | "loaded" | "error">("idle");
  const [staffChatUnreadCount, setStaffChatUnreadCount] = useState(0);
  const [supportUnreadCount, setSupportUnreadCount] = useState(0);
  const [supportRealtimeChannel, setSupportRealtimeChannel] = useState<{ accountId: string; token: string } | null>(null);
  const supportRealtimeChannelToken = role === "user" && supportRealtimeChannel?.accountId === userId
    ? supportRealtimeChannel.token
    : null;
  const staffAccessCache = useRef<{ userId: string; permissions: StaffPermission[]; roles: StaffRoleDetails[]; fullName: string | null } | null>(null);
  const staffAccessRequest = useRef<{ userId: string; promise: Promise<{ permissions: StaffPermission[]; roles: StaffRoleDetails[]; fullName: string | null }> } | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [appUpdateAvailable, setAppUpdateAvailable] = useState(false);
  const appVersion = useRef<string | null>(process.env.NEXT_PUBLIC_APP_VERSION ?? null);
  const [query, setQuery] = useState("");
  const [serverSearch, setServerSearch] = useState("");
  const [sellerHasMore, setSellerHasMore] = useState(false);
  const [buyerHasMore, setBuyerHasMore] = useState(false);
  const [sellerNextOffset, setSellerNextOffset] = useState(0);
  const [buyerNextOffset, setBuyerNextOffset] = useState(0);
  const [marketplaceSearchLoading, setMarketplaceSearchLoading] = useState(false);
  const marketplaceSearchRequest = useRef(0);
  const lastMarketplaceSearch = useRef("");
  const [notice, setNotice] = useState("");
  const [sellerStockUnit, setSellerStockUnit] = useState<WeightUnit>("kg");
  const [sellerPriceUnit, setSellerPriceUnit] = useState<WeightUnit>("kg");
  const [websiteAccountProfile, setWebsiteAccountProfile] = useState<WebsiteAccountProfile | null>(null);
  const [myProfileNin, setMyProfileNin] = useState<MyProfileNinState | null>(null);
  const [myProfileLoading, setMyProfileLoading] = useState(false);
  const [myProfileError, setMyProfileError] = useState("");
  const [myAccountTypeChangeRequest, setMyAccountTypeChangeRequest] = useState<AccountTypeChangeRequest | null>(null);
  const [myAccountTypeChangeRequestStatus, setMyAccountTypeChangeRequestStatus] = useState<"idle" | "loading" | "loaded" | "error">("idle");
  const [myAccountTypeChangeRequestError, setMyAccountTypeChangeRequestError] = useState("");
  const [myAccountTypeChangePermissionEnabled, setMyAccountTypeChangePermissionEnabled] = useState(false);
  const [myAccountTypeChangeFormOpen, setMyAccountTypeChangeFormOpen] = useState(false);
  const [myAccountTypeChangeTarget, setMyAccountTypeChangeTarget] = useState<WebsiteAccountType | "">("");
  const [myAccountTypeChangeReason, setMyAccountTypeChangeReason] = useState("");
  const [myProfileEmailDraft, setMyProfileEmailDraft] = useState("");
  const [myProfilePhoneDraft, setMyProfilePhoneDraft] = useState("");
  const [myProfileEmailVerificationSentTo, setMyProfileEmailVerificationSentTo] = useState("");
  const [buyerContactSource, setBuyerContactSource] = useState<"account" | "manual">("manual");
  const buyerManualContact = useRef<BuyerContactDetails | null>(null);
  const [sellerImageFileName, setSellerImageFileName] = useState("");
  const [sellerImagePreview, setSellerImagePreview] = useState<string | null>(null);
  const [sellerGalleryPaths, setSellerGalleryPaths] = useState<string[]>([]);
  const [sellerGalleryUrls, setSellerGalleryUrls] = useState<string[]>([]);
  const [sellerGalleryPreviewUrls, setSellerGalleryPreviewUrls] = useState<string[]>([]);
  const sellerGallerySavedCount = Math.max(sellerGalleryPaths.length, sellerGalleryUrls.length);
  const sellerGalleryDisplayCount = sellerGalleryPreviewUrls.length || sellerGallerySavedCount;
  const [sellerGallerySaving, setSellerGallerySaving] = useState(false);
  const [galleryViewer, setGalleryViewer] = useState<{ images: string[]; produce: string; index: number } | null>(null);
  const [sellerCardPhotoIndexes, setSellerCardPhotoIndexes] = useState<Record<number, number>>({});
  const galleryTouchStartX = useRef<number | null>(null);
  const initialMarketplaceRailsPositioned = useRef(false);
  const [storageReady, setStorageReady] = useState(false);
  const [rejectionMessages, setRejectionMessages] = useState<Record<string, string>>({});
  const [produceStatsView, setProduceStatsView] = useState<ProduceStatsView | null>(null);
  const [produceStats, setProduceStats] = useState<MarketplaceProduceStats | null>(null);
  const [produceStatsLoading, setProduceStatsLoading] = useState(false);
  const [produceStatsError, setProduceStatsError] = useState("");
  const [produceStatsRefreshVersion, setProduceStatsRefreshVersion] = useState(0);
  const produceStatsTrigger = useRef<HTMLButtonElement | null>(null);
  const produceStatsCloseButton = useRef<HTMLButtonElement | null>(null);
  const closeProduceStats = useCallback(() => {
    setProduceStatsView(null);
    setProduceStatsLoading(false);
    window.requestAnimationFrame(() => produceStatsTrigger.current?.focus());
  }, []);
  const openProduceStats = (view: ProduceStatsView, trigger: HTMLButtonElement) => {
    produceStatsTrigger.current = trigger;
    setProduceStats(null);
    setProduceStatsError("");
    setProduceStatsLoading(true);
    setProduceStatsView(view);
  };
  const loadStaffAccess = async (userId: string, accessToken: string) => {
    const cached = staffAccessCache.current;
    if (cached?.userId === userId) {
      setStaffAccessStatus("loaded");
      return cached;
    }
    const pending = staffAccessRequest.current;
    if (pending?.userId === userId) return pending.promise;

    setStaffAccessStatus("loading");
    const request = (async () => {
      const response = await fetch("/api/staff/access", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      const access = await response.json();
      if (!response.ok) throw new Error(access.error ?? "Could not load staff access.");
      const result = {
        userId,
        permissions: access.permissions as StaffPermission[],
        roles: parseStaffRoleDetails(access.roleDetails),
        fullName: typeof access.fullName === "string" && access.fullName ? access.fullName : null,
      };
      staffAccessCache.current = result;
      setStaffPermissions(result.permissions);
      setStaffRoles(result.roles);
      if (result.fullName) setDisplayName(result.fullName);
      setActiveAdminPanel((current) => current ?? defaultStaffPanel(result.permissions));
      setStaffAccessStatus("loaded");
      return result;
    })();
    const requestEntry = { userId, promise: request };
    staffAccessRequest.current = requestEntry;
    try {
      return await request;
    } catch (error) {
      setStaffAccessStatus("error");
      throw error;
    } finally {
      if (staffAccessRequest.current === requestEntry) staffAccessRequest.current = null;
    }
  };

  useEffect(() => {
    const staffChatProvidesUnreadCount = activeAdminPanel === "staff-chat" ||
      (role === "staff" && staffAccessStatus === "loaded" && staffPermissions.length === 0);
    if (!isSupabaseConfigured || (role !== "admin" && role !== "staff") || staffChatProvidesUnreadCount) {
      return;
    }
    let active = true;
    let requestInFlight = false;
    let realtimeRefreshPending = false;
    let loggedUnreadCountError = false;
    let realtimeRefreshTimer: number | undefined;
    const loadUnreadCount = async () => {
      if (!active || document.visibilityState !== "visible") return;
      if (requestInFlight) {
        realtimeRefreshPending = true;
        return;
      }
      requestInFlight = true;
      try {
        const { data } = await getSupabaseBrowserClient().auth.getSession();
        if (!data.session?.access_token) return;
        const response = await fetch(role === "admin"
          ? "/api/admin/staff-chat?unreadOnly=1"
          : "/api/staff/admin-chat?unreadOnly=1", {
          headers: { Authorization: `Bearer ${data.session.access_token}` },
          cache: "no-store",
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load unread staff messages.");
        if (active) {
          setStaffChatUnreadCount(result.unreadCount ?? 0);
          loggedUnreadCountError = false;
        }
      } catch (error) {
        if (active && !loggedUnreadCountError) {
          console.error("Could not load unread staff messages.", error);
          loggedUnreadCountError = true;
        }
      } finally {
        requestInFlight = false;
        if (active && realtimeRefreshPending && document.visibilityState === "visible") {
          realtimeRefreshPending = false;
          window.setTimeout(() => void loadUnreadCount(), 250);
        }
      }
    };
    const refreshOnReturn = () => {
      if (document.visibilityState === "visible") void loadUnreadCount();
    };
    const refreshFromRealtime = () => {
      if (document.visibilityState !== "visible") return;
      if (realtimeRefreshTimer !== undefined) window.clearTimeout(realtimeRefreshTimer);
      realtimeRefreshTimer = window.setTimeout(() => {
        realtimeRefreshTimer = undefined;
        void loadUnreadCount();
      }, 250);
    };
    void loadUnreadCount();
    const interval = window.setInterval(() => void loadUnreadCount(), 60_000);
    document.addEventListener("visibilitychange", refreshOnReturn);
    window.addEventListener(STAFF_ADMIN_CHAT_REALTIME_EVENT, refreshFromRealtime);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshOnReturn);
      window.removeEventListener(STAFF_ADMIN_CHAT_REALTIME_EVENT, refreshFromRealtime);
      if (realtimeRefreshTimer !== undefined) window.clearTimeout(realtimeRefreshTimer);
    };
  }, [activeAdminPanel, role, staffAccessStatus, staffPermissions.length]);

  useEffect(() => {
    const canReadSupport = role === "admin" || (role === "staff" && staffPermissions.includes("customer_support"));
    if (!userId || (role !== "user" && !canReadSupport)) return;
    const supportInboxOpen = role === "user" ? dialog === "support" : activeAdminPanel === "support";
    let active = true;
    let loggedUnreadCountError = false;
    let loggedRealtimeTokenError = false;
    let requestInFlight = false;
    let refreshQueued = false;
    let realtimeRefreshTimer: number | undefined;
    const loadUnreadCount = async (
      includeRealtime = role === "user" && !supportRealtimeChannelToken,
    ) => {
      if (!active) return;
      if (requestInFlight) {
        refreshQueued = true;
        return;
      }
      requestInFlight = true;
      try {
        let response: Response;
        if (role === "user") {
          response = await fetchWithWebsiteSession(
            `/api/support?unreadOnly=1${includeRealtime ? "&includeRealtime=1" : ""}`,
            { cache: "no-store" },
          );
        } else {
          const { data, error } = await getSupabaseBrowserClient().auth.getSession();
          if (error) throw error;
          if (!data.session?.access_token) return;
          response = await fetch("/api/admin/support?unreadOnly=1", {
            headers: { Authorization: `Bearer ${data.session.access_token}` },
            cache: "no-store",
          });
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load unread support messages.");
        if (active) {
          setSupportUnreadCount(result.unread_count ?? 0);
          loggedUnreadCountError = false;
          if (role === "user" && includeRealtime) {
            if (typeof result.realtime_channel_token === "string") {
              setSupportRealtimeChannel({ accountId: userId, token: result.realtime_channel_token });
              loggedRealtimeTokenError = false;
            } else {
              if (!loggedRealtimeTokenError) {
                console.error(result.realtime_error ?? "Support live updates are unavailable; 60-second fallback polling remains active.");
                loggedRealtimeTokenError = true;
              }
            }
          }
        }
      } catch (error) {
        if (active && !loggedUnreadCountError) {
          console.error("Could not load unread support messages.", error);
          loggedUnreadCountError = true;
        }
      } finally {
        requestInFlight = false;
        if (active && refreshQueued) {
          refreshQueued = false;
          window.setTimeout(() => void loadUnreadCount(), 250);
        }
      }
    };
    const onRealtimeChange = () => {
      if (supportInboxOpen || document.visibilityState !== "visible") return;
      if (realtimeRefreshTimer !== undefined) window.clearTimeout(realtimeRefreshTimer);
      realtimeRefreshTimer = window.setTimeout(() => {
        realtimeRefreshTimer = undefined;
        void loadUnreadCount();
      }, 250);
    };
    const refreshOnReturn = () => {
      if ((!supportInboxOpen || (role === "user" && !supportRealtimeChannelToken))
        && document.visibilityState === "visible") void loadUnreadCount();
    };
    void loadUnreadCount();
    const interval = window.setInterval(() => {
      if ((!supportInboxOpen || (role === "user" && !supportRealtimeChannelToken))
        && document.visibilityState === "visible") void loadUnreadCount();
    }, 60_000);
    document.addEventListener("visibilitychange", refreshOnReturn);
    window.addEventListener(SUPPORT_INBOX_REALTIME_EVENT, onRealtimeChange);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshOnReturn);
      window.removeEventListener(SUPPORT_INBOX_REALTIME_EVENT, onRealtimeChange);
      if (realtimeRefreshTimer !== undefined) window.clearTimeout(realtimeRefreshTimer);
    };
  }, [activeAdminPanel, dialog, role, staffPermissions, supportRealtimeChannelToken, userId]);

  useEffect(() => {
    if (!isSupabaseConfigured || !userId) return;
    const canReadSupport = role === "admin" || (role === "staff" && staffPermissions.includes("customer_support"));
    if (role !== "user" && !canReadSupport) return;
    if (role === "user" && !supportRealtimeChannelToken) return;

    const supabase = getSupabaseBrowserClient();
    const topic = role === "user"
      ? `support-user:${supportRealtimeChannelToken}`
      : "support-admin-inbox-updates";
    let active = true;
    let loggedRealtimeError = false;
    const channel = supabase
      .channel(topic, role === "user" ? undefined : { config: { private: true } })
      .on("broadcast", { event: "support_changed" }, ({ payload }) => {
        dispatchSupportInboxRealtimeChange(
          typeof payload?.thread_id === "string" ? payload.thread_id : undefined,
        );
      })
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          loggedRealtimeError = false;
          dispatchSupportInboxRealtimeChange();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          if (!loggedRealtimeError) {
            console.error("Support Realtime subscription failed; 60-second fallback polling remains active.");
            loggedRealtimeError = true;
          }
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [role, staffPermissions, supportRealtimeChannelToken, userId]);

  useEffect(() => {
    if (!isSupabaseConfigured || !userId || (role !== "admin" && role !== "staff")) return;

    const supabase = getSupabaseBrowserClient();
    const topic = role === "admin"
      ? "staff-admin-inbox-updates"
      : `staff-admin-user:${userId}`;
    let active = true;
    let loggedRealtimeError = false;
    const channel = supabase
      .channel(topic, { config: { private: true } })
      .on("broadcast", { event: "staff_chat_changed" }, ({ payload }) => {
        if (!active) return;
        dispatchStaffAdminChatRealtimeChange(
          typeof payload?.conversation_id === "string" ? payload.conversation_id : undefined,
        );
      })
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          loggedRealtimeError = false;
          dispatchStaffAdminChatRealtimeChange();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          if (!loggedRealtimeError) {
            console.error("Staff chat Realtime subscription failed; polling fallback remains active.");
            loggedRealtimeError = true;
          }
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [role, userId]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("signin") !== "1") return;
    returnToOrdersAfterSignIn.current = url.searchParams.get("returnTo") === "orders";
    url.searchParams.delete("signin");
    url.searchParams.delete("returnTo");
    url.searchParams.delete("listingId");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    const frame = window.requestAnimationFrame(() => setDialog("signin"));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const [websiteDrafts, setWebsiteDrafts] = useState<{ seller: WebsiteDraft | null; buyer: WebsiteDraft | null }>({ seller: null, buyer: null });
  const [editingSubmission, setEditingSubmission] = useState<EditingSubmission>(null);
  const showUsdOption = currencySettingsLoaded && usdEnabled;
  const currencyOptions: [string, string][] = showUsdOption
    ? [["TZS", "TSh"], ["USD", "USD"]]
    : [["TZS", "TSh"]];
  const getCurrencyDefault = (currency?: Currency): Currency =>
    currency && currencyOptions.some(([value]) => value === currency) ? currency : "TZS";
  const getMarketEditCurrencyOptions = (currency: Currency): [string, string][] => {
    if (currencyOptions.some(([value]) => value === currency)) return currencyOptions;
    const currentOption: [string, string] = [currency, `${currency} (current)`];
    return [...currencyOptions, currentOption];
  };
  const marketHoursChanged = marketHoursDraft.openTime !== marketHours.openTime ||
    marketHoursDraft.closeTime !== marketHours.closeTime ||
    marketHoursDraft.openDays.length !== marketHours.openDays.length ||
    marketHoursDraft.openDays.some((day) => !marketHours.openDays.includes(day));
  const draftSaveTimers = useRef<{ seller: number | null; buyer: number | null }>({ seller: null, buyer: null });
  const draftRestoreDialog = useRef<Dialog>(null);
  const sellerRail = useRef<HTMLDivElement>(null);
  const buyerRail = useRef<HTMLDivElement>(null);
  const accountPageSize = ADMIN_ACCOUNT_PAGE_SIZE;
  const accountPageCount = Math.max(1, Math.ceil(websiteAccountsTotalCount / accountPageSize));
  const activeAccountPage = Math.min(accountPage, accountPageCount);
  const visibleWebsiteAccounts = websiteAccounts;

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setAccountSearchQuery(accountSearch.trim());
      setAccountPage(1);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [accountSearch]);

  useLayoutEffect(() => {
    const scrollTop = accountListScrollTop.current;
    if (scrollTop === null) return;
    if (accountListRef.current) accountListRef.current.scrollTop = scrollTop;
    accountListScrollTop.current = null;
  }, [websiteAccounts]);

  const withProgress = async (key: string, action: () => Promise<void>) => {
    if (busyActions.has(key)) return;
    setBusyActions((current) => new Set(current).add(key));
    try {
      await action();
    } finally {
      setBusyActions((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  };

  useEffect(() => {
    if (role !== "user" || !userId || !isSupabaseConfigured) return;
    let active = true;
    let loading = false;
    const refreshAccountCounts = async () => {
      if (loading || document.visibilityState !== "visible") return;
      loading = true;
      try {
        const response = await fetchWithWebsiteSession("/api/commerce?summaryOnly=true", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load account counts.");
        if (active) {
          setSellerOpenOrdersCount(Number(result.sellerOpenOrdersCount) || 0);
          setBuyerOpenOrdersCount(Number(result.buyerOpenOrdersCount) || 0);
          setBuyerAwaitingPaymentItemCount(Number(result.buyerAwaitingPaymentItemCount) || 0);
          setPrivateOffersCount(Number(result.privateOffersCount) || 0);
          setSellingCount(Number(result.sellingCount) || 0);
          setBuyingCount(Number(result.buyingCount) || 0);
          setCartListingIds(new Set((result.cartListingIds ?? []).map(Number).filter(Number.isSafeInteger)));
          setCartListingAccountId(userId);
          setCommerceCountsLoadedAccount(userId);
          setAccountOrderStatusChannel(typeof result.orderStatusChannel === "string" ? result.orderStatusChannel : "");
        }
      } catch (error) {
        if (active) console.error("Could not refresh account counts.", error);
      } finally {
        loading = false;
      }
    };
    void refreshAccountCounts();
    const interval = window.setInterval(() => void refreshAccountCounts(), 5 * 60_000);
    const removeResumeListener = onBrowserResume(refreshAccountCounts);
    return () => {
      active = false;
      window.clearInterval(interval);
      removeResumeListener();
    };
  }, [role, userId]);
  useEffect(() => {
    if (role !== "user" || !userId || !accountOrderStatusChannel || !isSupabaseConfigured) return;
    let active = true;
    let loading = false;
    let refreshTimer: number | undefined;
    const refreshCartCount = async () => {
      if (loading || document.visibilityState !== "visible") return;
      loading = true;
      try {
        const response = await fetchWithWebsiteSession("/api/commerce?cartOnly=true", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not refresh cart count.");
        if (active) {
          setCartListingIds(new Set((result.cartListingIds ?? []).map(Number).filter(Number.isSafeInteger)));
          setCartListingAccountId(userId);
        }
      } catch (error) {
        if (active) console.error("Could not refresh cart count.", error);
      } finally {
        loading = false;
      }
    };
    const scheduleRefresh = () => {
      if (document.visibilityState !== "visible" || refreshTimer !== undefined) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        void refreshCartCount();
      }, 200);
    };
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`marketplace-order-status:${accountOrderStatusChannel}`)
      .on("broadcast", { event: "cart_changed" }, scheduleRefresh)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          scheduleRefresh();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn(`Cart count Realtime subscription status: ${status}.`);
        }
      });
    return () => {
      active = false;
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [accountOrderStatusChannel, role, userId]);
  useEffect(() => {
    if ((role !== "admin" && !(role === "staff" && (
      staffPermissions.includes("marketplace_orders") ||
      staffPermissions.includes("order_disputes") ||
      staffPermissions.includes("buyer_refunds") ||
      staffPermissions.includes("delivery_confirmation")
    ))) ||
      !userId || !isSupabaseConfigured) return;
    let active = true;
    let loading = false;
    let refreshTimer: number | undefined;
    const refreshMarketplaceOrdersNeedingAction = async () => {
      if (loading || document.visibilityState !== "visible") return;
      loading = true;
      try {
        const { data: { session }, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
        if (sessionError) throw sessionError;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/marketplace-orders?summary=1", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load marketplace orders needing action.");
        if (role === "admin" || staffPermissions.includes("marketplace_orders")) {
          if (!Number.isSafeInteger(result.marketplaceOrdersNeedingAction) || result.marketplaceOrdersNeedingAction < 0) {
            throw new Error("Marketplace orders needing action count is invalid.");
          }
          if (active) setMarketplaceOrdersNeedingAction(result.marketplaceOrdersNeedingAction);
        }
        if (role === "staff") {
          const disputes = staffPermissions.includes("order_disputes") ? result.orderDisputeCount : 0;
          const refunds = staffPermissions.includes("buyer_refunds") ? result.buyerRefundCount : 0;
          const deliveries = staffPermissions.includes("delivery_confirmation") ? result.deliveryConfirmationCount : 0;
          if ((staffPermissions.includes("order_disputes") && (!Number.isSafeInteger(disputes) || disputes < 0)) ||
            (staffPermissions.includes("buyer_refunds") && (!Number.isSafeInteger(refunds) || refunds < 0)) ||
            (staffPermissions.includes("delivery_confirmation") && (!Number.isSafeInteger(deliveries) || deliveries < 0))) {
            throw new Error("Staff marketplace queue count is invalid.");
          }
          if (active) setStaffMarketplaceQueueCounts({ userId, disputes, refunds, deliveries });
        }
      } catch (error) {
        if (active) console.error("Could not refresh marketplace orders needing action.", error);
      } finally {
        loading = false;
      }
    };
    const scheduleRefresh = () => {
      if (document.visibilityState !== "visible" || refreshTimer !== undefined) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        void refreshMarketplaceOrdersNeedingAction();
      }, 200);
    };
    const supabase = getSupabaseBrowserClient();
    void refreshMarketplaceOrdersNeedingAction();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshMarketplaceOrdersNeedingAction();
    }, 30_000);
    const channel = supabase
      .channel("admin-marketplace-order-count", { config: { private: true } })
      .on("broadcast", { event: "marketplace_orders_changed" }, scheduleRefresh)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          scheduleRefresh();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn(`Marketplace order count Realtime subscription status: ${status}.`);
        }
      });
    const removeResumeListener = onBrowserResume(refreshMarketplaceOrdersNeedingAction);
    return () => {
      active = false;
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
      removeResumeListener();
    };
  }, [role, staffPermissions, userId]);

  const addProduceToCart = async (listing: Seller) => {
    if (role !== "user") {
      setNotice("Sign in or create an account to add products to your cart.");
      setDialog("signin");
      return;
    }
    if (websiteAccountType === "farmer_producer") {
      setNotice("Farmer/Producer accounts can sell produce and send private offers, but cannot buy listings.");
      return;
    }
    if (!hasActiveBuyerSubscription) {
      if (buyerSubscriptionStatus === "inactive") {
        setNotice("An active subscription is required to add products to your cart.");
        setDialog("subscription");
      } else if (buyerSubscriptionStatus === "error") {
        setNotice("Could not verify your subscription. Check your subscription details before adding to cart.");
        setDialog("subscription");
      } else {
        setNotice("Checking your subscription. Please try again once verification completes.");
      }
      return;
    }
    if (!listing.website_account_seller) {
      setNotice("This seller has not connected a Mazaomarket account for checkout yet.");
      return;
    }
    if (listing.user_id === userId) {
      setNotice("You cannot add your own listing to your cart.");
      return;
    }
    await withProgress(`cart-add-${listing.id}`, async () => {
      try {
        const response = await fetchWithWebsiteSession("/api/commerce", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "add_to_cart", listingId: listing.id }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not add this product to your cart.");
        setCartListingIds((current) => new Set(current).add(listing.id));
        setCartListingAccountId(userId);
        const cartResponse = await fetchWithWebsiteSession("/api/commerce", { cache: "no-store" });
        const cartResult = await cartResponse.json();
        if (!cartResponse.ok) throw new Error(cartResult.error ?? "The item was added, but your cart could not be refreshed.");
        const nextCartListingIds = new Set<number>((cartResult.cartItems ?? []).map((item: { listing_id: number }) => Number(item.listing_id)).filter(Number.isSafeInteger));
        setCartListingIds(nextCartListingIds);
        setCartListingAccountId(userId);
        setNotice(`${listing.produce} added to your cart.`);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not add this product to your cart.");
      }
    });
  };

  const openPrivateOfferForm = (request: Buyer) => {
    if (request.is_own || request.user_id === userId) {
      setNotice("You cannot send a private offer to your own buying request.");
      return;
    }
    if (role !== "user") {
      setNotice("Sign in to send a private offer through Mazaomarket.");
      setDialog("signin");
      return;
    }
    if (!hasApprovedCertificate && websiteAccountType !== "farmer_producer") {
      setNotice(`An approved ${getAccountLicenceLabel(websiteAccountType).toLowerCase()} is required before sending a private product offer.`);
      void openAccountLicences();
      return;
    }
    if (!request.offer_enabled) return;
    setPrivateOfferRequest(request);
    setDialog("private-offer");
  };

  const sendPrivateOffer = async (details: Record<string, unknown>) => {
    await withProgress("private-offer-submit", async () => {
      try {
        const response = await fetchWithWebsiteSession("/api/marketplace-offers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(details),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not send your private offer.");
        setDialog(null);
        setPrivateOfferRequest(null);
        setNotice(result.emailSent
          ? "Private offer sent, and the buyer was notified by email."
          : "Private offer sent. The buyer’s email notification is queued for delivery or automatic retry.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not send your private offer.");
      }
    });
  };

  useEffect(() => {
    if (!sellerImagePreview?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(sellerImagePreview);
  }, [sellerImagePreview]);
  useEffect(() => () => sellerGalleryPreviewUrls.forEach((url) => URL.revokeObjectURL(url)), [sellerGalleryPreviewUrls]);
  useEffect(() => {
    if (!galleryViewer) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setGalleryViewer(null);
      if (event.key === "ArrowLeft") setGalleryViewer((current) => current && ({ ...current, index: (current.index + current.images.length - 1) % current.images.length }));
      if (event.key === "ArrowRight") setGalleryViewer((current) => current && ({ ...current, index: (current.index + 1) % current.images.length }));
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [galleryViewer]);
  useEffect(() => {
    if (dialog !== "listing-details" && dialog !== "buyer-request-details") return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setListingDetailsSeller(null);
        setListingDetailsBuyer(null);
        setDialog(null);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    listingDetailsCloseButton.current?.focus();
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [dialog]);
  useEffect(() => {
    if (!produceStatsView) return;
    const controller = new AbortController();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeProduceStats();
    };
    window.addEventListener("keydown", handleKeyDown);
    produceStatsCloseButton.current?.focus();

    const loadStatistics = async () => {
      try {
        const response = await fetch("/api/marketplace-produce-stats", {
          cache: "no-store",
          signal: controller.signal,
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : "Could not load market produce statistics.";
          throw new Error(message);
        }
        const statistics = parseMarketplaceProduceStats(result);
        if (!statistics) throw new Error("Could not load market produce statistics.");
        setProduceStats(statistics);
      } catch (error) {
        if (!controller.signal.aborted) {
          setProduceStatsError(error instanceof Error ? error.message : "Could not load market produce statistics.");
        }
      } finally {
        if (!controller.signal.aborted) setProduceStatsLoading(false);
      }
    };

    void loadStatistics();
    return () => {
      controller.abort();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeProduceStats, produceStatsRefreshVersion, produceStatsView]);
  useEffect(() => {
    if (!produceStatsView) return;
    const root = document.querySelector<HTMLElement>(".produce-stats-modal");
    if (root) applyVisibleTranslations(root, language, translationPairs);
  }, [language, produceStats, produceStatsError, produceStatsLoading, produceStatsView, translationPairs]);
  useEffect(() => {
    const updateTime = () => setLastUpdated(new Date());
    updateTime();
    const interval = window.setInterval(updateTime, 60_000);
    return () => window.clearInterval(interval);
  }, []);
  useEffect(() => {
    let active = true;
    const checkAppVersion = async () => {
      try {
        const response = await fetch("/api/app-version", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok || typeof result.version !== "string") {
          throw new Error(result.error ?? "Could not check for app updates.");
        }
        if (!active) return;
        if (appVersion.current === null) appVersion.current = result.version;
        else if (appVersion.current !== result.version) setAppUpdateAvailable(true);
      } catch (error) {
        if (active) console.error("Could not check for app updates.", error);
      }
    };
    void checkAppVersion();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void checkAppVersion();
    }, 60_000);
    const removeResumeListener = onBrowserResume(checkAppVersion);
    return () => {
      active = false;
      window.clearInterval(interval);
      removeResumeListener();
    };
  }, []);
  useEffect(() => {
    let active = true;
    const loadFooterContact = async () => {
      try {
        const response = await fetch("/api/footer-contact", { cache: "no-store" });
        const result = await readApiObject(response, "Footer contact details");
        if (!response.ok) throw new Error(getApiError(result, "Could not load footer contact details."));
        if (typeof result.phone !== "string" || typeof result.email !== "string") {
          throw new Error("Footer contact details returned an invalid response.");
        }
        if (!active) return;
        setFooterContact({ phone: result.phone, email: result.email });
        setFooterContactError("");
      } catch (error) {
        if (!active) return;
        console.error("Could not load footer contact details.", error);
        setFooterContactError("Contact details are temporarily unavailable.");
      }
    };
    void loadFooterContact();
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    const validateWebsiteSession = async () => {
      if (!getWebsiteSessionToken()) return;
      try {
        const response = await fetchWithWebsiteSession("/api/auth/website-session", { cache: "no-store" });
        const result = response.ok ? await response.json() : null;
        if (!active) return;
        if (result?.account) {
          const savedLanguagePreference = getSavedLanguagePreference();
          if (savedLanguagePreference) {
            setLanguage(savedLanguagePreference);
          } else if (result.account.preferred_language === "en" || result.account.preferred_language === "sw") {
            setLanguage(result.account.preferred_language);
            try {
              sessionStorage.setItem("mazaomarket:language:v1", result.account.preferred_language);
            } catch {
              setNotice("This browser could not save your language preference.");
            }
          }
          setWebsiteAccountType(parseWebsiteAccountType(result.account.account_type));
          const accountDetailsRequired = result.accountDetailsRequired === true;
          const personalDetailsRequired = result.personalDetailsRequired === true;
          const ninRequired = result.ninRequired === true;
          setWebsiteAccountDetailsRequired(accountDetailsRequired);
          setWebsitePersonalDetailsRequired(personalDetailsRequired);
          setWebsiteNinRequired(ninRequired);
          if (accountDetailsRequired) {
            setRole(null);
            setDialog("account-details-required");
          } else {
            setRole((current) => current ?? "user");
            setDialog((current) => current === "account-details-required" ? null : current);
          }
          return;
        }
        clearWebsiteSessionToken();
        setUser("");
        setDisplayName("");
        setUserId("");
        setWebsiteAccountType(null);
        setRole(null);
        setWebsiteAccountDetailsRequired(false);
        setWebsitePersonalDetailsRequired(false);
        setWebsiteNinRequired(false);
        setStaffPermissions([]);
        setStaffRoles([]);
        setActiveAdminPanel(null);
        setCertificates({});
        setSellerOpenOrdersCount(0);
        setBuyerOpenOrdersCount(0);
        setPrivateOffersCount(0);
        setDialog(null);
        setNotice("Your session has ended. Please sign in again.");
      } catch {
        // Keep the current session until the next validation attempt.
      }
    };
    void validateWebsiteSession();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void validateWebsiteSession();
    }, 30_000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void validateWebsiteSession();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);
  useEffect(() => {
    let active = true;
    let translationsLoaded = readCachedTranslationPairs() !== null;
    let siteContentLoadedOnce = false;
    const refreshTranslations = async (forceFresh = false) => {
      try {
        const url = forceFresh ? `/api/translations?refresh=${Date.now()}` : "/api/translations";
        const result = await fetchPublicApiObjectWithRetry(url, "Language translations", {
          cache: forceFresh ? "no-store" : "default",
          timeoutMs: 10_000,
          retryOnServerError: false,
          retryOnTimeout: false,
        });
        if (result.notModified === true) {
          if (active) translationsLoaded = true;
          return;
        }
        const translations = parseTranslationPairs(result.translations);
        if (!translations) throw new Error("Language translations returned an invalid response.");
        if (active) {
          translationsLoaded = true;
          setTranslationPairs(translations);
          cacheTranslationPairs(translations);
        }
      } catch (error) {
        if (active && !translationsLoaded) {
          setNotice(error instanceof Error ? error.message : "Could not load language translations.");
        }
      }
    };
    const refreshSiteContent = async (forceFresh = false) => {
      try {
        const url = forceFresh ? `/api/site-content?refresh=${Date.now()}` : "/api/site-content";
        const result = await fetchPublicApiObjectWithRetry(url, "Homepage and language settings", {
          cache: "no-store",
        });
        const nextWelcomeHeroSettings = parsePublicWelcomeHeroSettings(result.welcomeHeroSettings);
        const nextMarketplaceCardAppearance = parseMarketplaceCardAppearanceSettings(result.marketplaceCardAppearance);
        if (typeof result.swahiliEnabled !== "boolean" || typeof result.accountCreationDisabled !== "boolean" || typeof result.nonAdminSignInDisabled !== "boolean" || typeof result.marketplaceTransactionsDisabled !== "boolean" || typeof result.marketplaceContactDetailsEnabled !== "boolean" || typeof result.homepageAnnouncement !== "string" || typeof result.welcomeHeroHidden !== "boolean" || !nextWelcomeHeroSettings ||
          typeof result.headlineFontSize !== "number" || !Number.isInteger(result.headlineFontSize) || result.headlineFontSize < 24 || result.headlineFontSize > 72 ||
          typeof result.headlineSpeedSeconds !== "number" || !Number.isInteger(result.headlineSpeedSeconds) || result.headlineSpeedSeconds < 10 || result.headlineSpeedSeconds > 120 ||
          typeof result.sellerCardsPerColumn !== "number" || !Number.isSafeInteger(result.sellerCardsPerColumn) || result.sellerCardsPerColumn < 1 ||
          typeof result.buyerCardsPerColumn !== "number" || !Number.isSafeInteger(result.buyerCardsPerColumn) || result.buyerCardsPerColumn < 1 ||
          !nextMarketplaceCardAppearance || !Array.isArray(result.headlines)) {
          throw new Error(getApiError(result, "Could not load homepage and language settings."));
        }
        if (!active) return;
        siteContentLoadedOnce = true;
        setSwahiliEnabled(result.swahiliEnabled);
        setAccountCreationDisabled(Boolean(result.accountCreationDisabled));
        setNonAdminSignInDisabled(Boolean(result.nonAdminSignInDisabled));
        setMarketplaceTransactionsDisabled(result.marketplaceTransactionsDisabled);
        setMarketplaceContactDetailsEnabled(result.marketplaceContactDetailsEnabled);
        setHomepageAnnouncement(typeof result.homepageAnnouncement === "string" ? result.homepageAnnouncement : "");
        setWelcomeHeroSettings(nextWelcomeHeroSettings);
        setMarketplaceCardAppearance(nextMarketplaceCardAppearance);
        setWelcomeHeroHidden(result.welcomeHeroHidden);
        setHomepageHeadlineFontSize(result.headlineFontSize);
        setHomepageHeadlineFontSizeInput(String(result.headlineFontSize));
        setHomepageHeadlineSpeedSeconds(result.headlineSpeedSeconds);
        setHomepageHeadlineSpeedSecondsInput(String(result.headlineSpeedSeconds));
        setSellerCardsPerColumn(result.sellerCardsPerColumn);
        setSellerCardsPerColumnInput(String(result.sellerCardsPerColumn));
        setBuyerCardsPerColumn(result.buyerCardsPerColumn);
        setBuyerCardsPerColumnInput(String(result.buyerCardsPerColumn));
        setSiteContentLoaded(true);
        setHomepageHeadlines((current) => {
          const next = result.headlines as HomepageHeadline[];
          return current.length === next.length && current.every((headline, index) =>
            headline.id === next[index]?.id &&
            headline.main_phrase === next[index]?.main_phrase &&
            headline.accent_phrase === next[index]?.accent_phrase,
          ) ? current : next;
        });
        if (!result.swahiliEnabled) {
          setLanguage("en");
          try {
            sessionStorage.setItem("mazaomarket:language:v1", "en");
          } catch {
            setNotice("This browser could not update its language preference.");
          }
        } else {
          try {
            if (sessionStorage.getItem("mazaomarket:language:v1") === "sw") setLanguage("sw");
          } catch {
            setNotice("This browser could not load your language preference.");
          }
        }
      } catch (error) {
        if (active && !siteContentLoadedOnce) {
          setNotice(error instanceof Error ? error.message : "Could not load homepage and language settings.");
        }
      }
    };
    let refreshInFlight = false;
    let refreshQueued = false;
    let refreshQueuedForceFresh = false;
    let realtimeRefreshTimeout: number | null = null;
    const refreshAll = async (forceFresh = false) => {
      if (refreshInFlight) {
        refreshQueued = true;
        refreshQueuedForceFresh ||= forceFresh;
        return;
      }
      refreshInFlight = true;
      try {
        await Promise.all([refreshTranslations(forceFresh), refreshSiteContent(forceFresh)]);
      } finally {
        refreshInFlight = false;
        if (active && refreshQueued) {
          const queuedForceFresh = refreshQueuedForceFresh;
          refreshQueued = false;
          refreshQueuedForceFresh = false;
          void refreshAll(queuedForceFresh);
        }
      }
    };
    const scheduleRealtimeRefresh = () => {
      if (realtimeRefreshTimeout !== null) window.clearTimeout(realtimeRefreshTimeout);
      realtimeRefreshTimeout = window.setTimeout(() => {
        realtimeRefreshTimeout = null;
        window.dispatchEvent(new Event("translation-catalog-changed"));
        void refreshAll(true);
      }, 300);
    };
    void refreshAll();
    const realtimeChannel = isSupabaseConfigured
      ? getSupabaseBrowserClient()
        .channel("public-translation-catalog")
        .on("broadcast", { event: "translation_catalog_changed" }, () => {
          scheduleRealtimeRefresh();
        })
        .subscribe((status) => {
          if (active && (status === "CHANNEL_ERROR" || status === "TIMED_OUT")) {
            setNotice("Live homepage translation updates are unavailable. The page will continue refreshing periodically.");
          }
        })
      : null;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshAll();
      }
    }, 60_000);
    const removeResumeListener = onBrowserResume(() => {
      void refreshAll();
    });
    return () => {
      active = false;
      window.clearInterval(interval);
      if (realtimeRefreshTimeout !== null) window.clearTimeout(realtimeRefreshTimeout);
      removeResumeListener();
      if (realtimeChannel) void realtimeChannel.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    let loaded = false;
    const refreshCurrencySettings = async () => {
      try {
        const response = await fetch("/api/currency-settings");
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load marketplace currency settings.");
        if (typeof result.usdEnabled !== "boolean") throw new Error("Marketplace currency settings are invalid.");
        loaded = true;
        if (active) {
          setUsdEnabled(result.usdEnabled);
          setCurrencySettingsLoaded(true);
        }
      } catch (error) {
        if (!active) return;
        if (!loaded) {
          setUsdEnabled(false);
          setCurrencySettingsLoaded(true);
          setNotice(error instanceof Error ? error.message : "Could not load marketplace currency settings.");
        }
        loaded = true;
      }
    };
    void refreshCurrencySettings();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshCurrencySettings();
    }, 60_000);
    const removeResumeListener = onBrowserResume(refreshCurrencySettings);
    return () => {
      active = false;
      window.clearInterval(interval);
      removeResumeListener();
    };
  }, []);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    let initialLoadComplete = false;
    const refreshListingFeeSettings = async () => {
      try {
        const response = await fetch("/api/listing-fee-settings");
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load produce listing fee settings.");
        if (typeof result.feePercent !== "number" || !Number.isFinite(result.feePercent) ||
          result.feePercent < 0 || result.feePercent > 100) {
          throw new Error("Produce listing fee settings are invalid.");
        }
        initialLoadComplete = true;
        if (!active) return;
        setListingFeePercent(result.feePercent);
        setListingFeeUpdatedAt(typeof result.updatedAt === "string" ? result.updatedAt : null);
        setListingFeeSettingsLoaded(true);
        if (!listingFeeDraftDirty.current) setListingFeePercentInput(formatFeePercent(result.feePercent));
      } catch (error) {
        if (!active) return;
        if (!initialLoadComplete) {
          setNotice(error instanceof Error ? error.message : "Could not load produce listing fee settings.");
        }
        initialLoadComplete = true;
      }
    };
    void refreshListingFeeSettings();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshListingFeeSettings();
    }, 60_000);
    const removeResumeListener = onBrowserResume(refreshListingFeeSettings);
    return () => {
      active = false;
      window.clearInterval(interval);
      removeResumeListener();
    };
  }, []);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    const refreshAutoPublishSetting = async () => {
      try {
        const response = await fetch("/api/marketplace-posting-settings");
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load automatic posting settings.");
        if (typeof result.autoPublishSubmissions !== "boolean") {
          throw new Error("Automatic posting settings are invalid.");
        }
        if (!active) return;
        setAutoPublishSubmissions(result.autoPublishSubmissions);
        setAutoPublishSettingsLoaded(true);
        setAutoPublishSettingsError("");
      } catch (error) {
        if (!active) return;
        setAutoPublishSettingsLoaded(false);
        setAutoPublishSettingsError(error instanceof Error ? error.message : "Could not load automatic posting settings.");
      }
    };
    void refreshAutoPublishSetting();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshAutoPublishSetting();
    }, 60_000);
    const removeResumeListener = onBrowserResume(refreshAutoPublishSetting);
    return () => {
      active = false;
      window.clearInterval(interval);
      removeResumeListener();
    };
  }, []);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    let boundaryTimer: number | undefined;
    let marketHoursController: AbortController | null = null;
    const staleGraceMs = 90_000;
    const refreshMarketHours = async () => {
      if (marketHoursController) return;
      const controller = new AbortController();
      marketHoursController = controller;
      try {
        const result = await fetchPublicApiObjectWithRetry("/api/market-hours", "Market hours", {
          timeoutMs: 12_000,
          signal: controller.signal,
        });
        const schedule = result.schedule as MarketHoursSchedule;
        if (!Array.isArray(schedule?.openDays) || !schedule.openDays.length ||
          schedule.openDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6) ||
          typeof schedule.openTime !== "string" || typeof schedule.closeTime !== "string" ||
          typeof schedule.manuallyClosed !== "boolean" ||
          typeof result.isOpen !== "boolean" ||
          !(result.currentHours === null || typeof result.currentHours === "string") ||
          !(result.nextOpenAt === null || typeof result.nextOpenAt === "string") ||
          !(result.nextTransitionAt === null || typeof result.nextTransitionAt === "string")) {
          throw new Error("Market hours settings are invalid.");
        }
        if (!active) return;
        marketHoursLastSuccessAt.current = Date.now();
        if (boundaryTimer !== undefined) window.clearTimeout(boundaryTimer);
        if (result.nextTransitionAt) {
          const delay = Date.parse(result.nextTransitionAt) - Date.now() + 250;
          if (Number.isFinite(delay) && delay > 0) {
            boundaryTimer = window.setTimeout(() => void refreshMarketHours(), delay);
          }
        }
        setMarketHours(schedule);
        setMarketHoursHasSnapshot(true);
        if (!marketHoursDraftDirty.current) setMarketHoursDraft(schedule);
        setMarketIsOpen(result.isOpen);
        setCurrentMarketHours(result.currentHours);
        setNextMarketOpenAt(result.nextOpenAt);
        setMarketHoursIsStale(false);
        setMarketHoursError("");
        setMarketHoursLoaded(true);
      } catch (error) {
        if (!active) return;
        if (boundaryTimer !== undefined) window.clearTimeout(boundaryTimer);
        const lastSuccessAt = marketHoursLastSuccessAt.current;
        const snapshotIsStale = lastSuccessAt === null || Date.now() - lastSuccessAt > staleGraceMs;
        setMarketHoursIsStale(snapshotIsStale);
        if (snapshotIsStale) {
          setMarketIsOpen(false);
        }
        setMarketHoursError(error instanceof Error ? error.message : "Could not verify market hours.");
        setMarketHoursLoaded(true);
      } finally {
        if (marketHoursController === controller) marketHoursController = null;
      }
    };
    void refreshMarketHours();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshMarketHours();
    }, 30_000);
    const removeResumeListener = onBrowserResume(refreshMarketHours);
    return () => {
      active = false;
      marketHoursController?.abort();
      window.clearInterval(interval);
      if (boundaryTimer !== undefined) window.clearTimeout(boundaryTimer);
      removeResumeListener();
    };
  }, []);
  const chooseLanguage = (nextLanguage: Language) => {
    if (!swahiliEnabled && nextLanguage === "sw") return;
    setLanguage(nextLanguage);
    try {
      sessionStorage.setItem("mazaomarket:language:v1", nextLanguage);
    } catch {
      setNotice("This browser could not save your language preference.");
    }
    const websiteSessionToken = getWebsiteSessionToken();
    if (!websiteSessionToken && !isSupabaseConfigured) return;
    void (async () => {
      try {
        let response: Response | null = null;
        if (websiteSessionToken) {
          response = await fetchWithWebsiteSession("/api/account-language", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ language: nextLanguage }),
          });
        } else {
          const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
          if (error) throw error;
          if (session) {
            response = await fetch("/api/account-language", {
              method: "PATCH",
              headers: {
                Authorization: `Bearer ${session.access_token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ language: nextLanguage }),
            });
          }
        }
        if (!response) return;
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not save your email language preference.");
        setNotice("Your email language preference has been saved.");
      } catch (error) {
        setNotice(error instanceof Error
          ? `${error.message} Your website language changed, but the email preference may not have been saved.`
          : "Your website language changed, but the email preference may not have been saved.");
      }
    })();
  };
  useEffect(() => {
    const roots = Array.from(document.querySelectorAll<HTMLElement>(
      ".market-shell, .modal-backdrop, .menu-popover, .site-footer, .gallery-viewer-backdrop",
    ));
    if (!roots.length) return;
    const observers = roots.map((root) => {
      const apply = () => applyVisibleTranslations(root, language, translationPairs);
      apply();
      const observer = new MutationObserver(apply);
      observer.observe(root, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["alt", "aria-description", "aria-label", "placeholder", "title"],
      });
      return observer;
    });
    return () => observers.forEach((observer) => observer.disconnect());
  }, [language, translationPairs, role, dialog, galleryViewer]);
  useEffect(() => {
    if (isSupabaseConfigured) {
      let active = true;
      const supabase = getSupabaseBrowserClient();
      const hydrate = async (session: Session | null) => {
        let isStaff = false;
        let marketplaceListingsLoaded = false;
        try {
          let isAdmin = false;
          let assignedPermissions: StaffPermission[] = [];
          let hasWebsiteAccount = false;
          if (session) {
            const { data: profile, error: profileError } = await supabase
              .from("profiles")
              .select("id, username, display_name, role, preferred_language")
              .eq("id", session.user.id)
              .maybeSingle();
            if (profileError) throw profileError;
            isAdmin = profile?.role === "admin";
            isStaff = profile?.role === "staff";
            const savedLanguagePreference = getSavedLanguagePreference();
            const hasProfileLanguage = profile?.preferred_language === "en" || profile?.preferred_language === "sw";
            if (isAdmin && active) {
              if (savedLanguagePreference) {
                setLanguage(savedLanguagePreference);
                if (savedLanguagePreference === "sw" && !hasProfileLanguage) {
                  void persistEmailLanguagePreference("sw", session.access_token).catch((error) => {
                    setNotice(error instanceof Error
                      ? `${error.message} Your existing Swahili choice could not be saved for emails.`
                      : "Your existing Swahili choice could not be saved for emails.");
                  });
                }
              } else if (hasProfileLanguage) {
                setLanguage(profile.preferred_language);
                try {
                  sessionStorage.setItem("mazaomarket:language:v1", profile.preferred_language);
                } catch {
                  setNotice("This browser could not save your language preference.");
                }
              }
              staffAccessCache.current = null;
              setStaffAccessStatus("idle");
              setStaffPermissions([]);
              setStaffRoles([]);
              setUser(profile?.username ?? "");
              setDisplayName(profile?.display_name ?? profile?.username ?? "");
              setUserId(session.user.id);
              setRole("admin");
            }
            if (isStaff && active) {
              if (savedLanguagePreference) {
                setLanguage(savedLanguagePreference);
                if (savedLanguagePreference === "sw" && !hasProfileLanguage) {
                  void persistEmailLanguagePreference("sw", session.access_token).catch((error) => {
                    setNotice(error instanceof Error
                      ? `${error.message} Your existing Swahili choice could not be saved for emails.`
                      : "Your existing Swahili choice could not be saved for emails.");
                  });
                }
              } else if (hasProfileLanguage) {
                setLanguage(profile.preferred_language);
                try {
                  sessionStorage.setItem("mazaomarket:language:v1", profile.preferred_language);
                } catch {
                  setNotice("This browser could not save your language preference.");
                }
              }
              setUser(profile?.username ?? "");
              setDisplayName(profile?.display_name ?? profile?.username ?? "");
              setUserId(session.user.id);
              setRole("staff");
              const access = await loadStaffAccess(session.user.id, session.access_token);
              assignedPermissions = access.permissions;
            }
            if (!isAdmin && !isStaff) await supabase.auth.signOut({ scope: "local" });
          }
          if (!isAdmin && !isStaff) {
            staffAccessCache.current = null;
            const response = await fetchWithWebsiteSession("/api/auth/website-session", { cache: "no-store" });
            const result = response.ok ? await response.json() : null;
            const accountDetailsRequired = Boolean(result?.account && result.accountDetailsRequired);
            const personalDetailsRequired = Boolean(result?.account && result.personalDetailsRequired);
            const ninRequired = Boolean(result?.account && result.ninRequired);
            hasWebsiteAccount = Boolean(result?.account && !accountDetailsRequired);
            if (!result?.account) clearWebsiteSessionToken();
            if (active) {
              const savedLanguagePreference = getSavedLanguagePreference();
              const hasAccountLanguage = result?.account?.preferred_language === "en" || result?.account?.preferred_language === "sw";
              if (savedLanguagePreference) {
                setLanguage(savedLanguagePreference);
                if (savedLanguagePreference === "sw" && !hasAccountLanguage) {
                  void persistEmailLanguagePreference("sw").catch((error) => {
                    setNotice(error instanceof Error
                      ? `${error.message} Your existing Swahili choice could not be saved for emails.`
                      : "Your existing Swahili choice could not be saved for emails.");
                  });
                }
              } else if (hasAccountLanguage) {
                setLanguage(result.account.preferred_language);
                try {
                  sessionStorage.setItem("mazaomarket:language:v1", result.account.preferred_language);
                } catch {
                  setNotice("This browser could not save your language preference.");
                }
              }
              setUser(result?.account?.username ?? "");
              setDisplayName(result?.account?.display_name ?? "");
              setUserId(result?.account?.id ?? "");
              setWebsiteAccountProfile(parseWebsiteAccountProfile(result?.account));
              setWebsiteAccountType(parseWebsiteAccountType(result?.account?.account_type));
              setWebsiteAccountDetailsRequired(accountDetailsRequired);
              setWebsitePersonalDetailsRequired(personalDetailsRequired);
              setWebsiteNinRequired(ninRequired);
              setRole(result?.account && !accountDetailsRequired ? "user" : null);
              if (accountDetailsRequired) setDialog("account-details-required");
              setStaffAccessStatus("idle");
              setStaffPermissions([]);
              setStaffRoles([]);
              if (!result?.account) {
                setWebsiteAccountDetailsRequired(false);
                setWebsitePersonalDetailsRequired(false);
                setWebsiteNinRequired(false);
              }
              if (!result?.account) setCertificates({});
            }
            if (result?.account && !accountDetailsRequired) {
              const certificateResponse = await fetchWithWebsiteSession("/api/website-certificates", { cache: "no-store" });
              if (certificateResponse.ok) {
                const certificateResult = await certificateResponse.json();
                const nextCertificates: Partial<Record<CertificateKind, CertificateSubmission>> = {};
                for (const certificate of certificateResult.certificates as CertificateSubmission[]) nextCertificates[certificate.kind] = certificate;
                if (active) setCertificates(nextCertificates);
              }
            }
          }
          if (isStaff) {
            if (active) setStorageReady(true);
          } else {
            try {
              const listings = await loadMarketplaceListings(hasWebsiteAccount, isAdmin ? session?.access_token : undefined);
              marketplaceListingsLoaded = true;
              if (active) {
                setSellers(listings.sellers);
                setBuyers(listings.buyers);
                setSellerHasMore(listings.sellerHasMore);
                setBuyerHasMore(listings.buyerHasMore);
                setSellerNextOffset(listings.sellerNextOffset);
                setBuyerNextOffset(listings.buyerNextOffset);
                setLastUpdated(new Date());
                setStorageReady(true);
              }
            } catch {
              if (active) {
                setNotice("Could not load marketplace data from Supabase.");
                setStorageReady(true);
              }
            }
          }
          if (active && (isAdmin || isStaff) && session) {
            const can = (permission: StaffPermission) => isAdmin || assignedPermissions.includes(permission);
            const adminLoads: { label: string; load: Promise<unknown> }[] = [];
            if ((can("seller_submission_reviews") || can("buyer_submission_reviews")) && !marketplaceListingsLoaded) {
              adminLoads.push({
                label: "review submissions",
                load: loadMarketplaceListings(false, session.access_token).then((listings) => {
                  setSellers(listings.sellers);
                  setBuyers(listings.buyers);
                  setSellerHasMore(listings.sellerHasMore);
                  setBuyerHasMore(listings.buyerHasMore);
                  setSellerNextOffset(listings.sellerNextOffset);
                  setBuyerNextOffset(listings.buyerNextOffset);
                  setLastUpdated(new Date());
                }),
              });
            }
            if (can("accounts")) {
              adminLoads.push({
                label: "accounts and licences",
                load: loadAdminAccounts(session.access_token, { page: 1, filter: "all", search: "" }).then(async (pageData) => {
                  setWebsiteAccounts(pageData.accounts);
                  setWebsiteAccountsTotalCount(pageData.totalCount);
                  setPendingLicenceAccountCount(pageData.pendingLicenceAccountCount);
                  setPendingAccountTypeChangeCount(pageData.pendingAccountTypeChangeCount);
                  setAccountPageStatus("loaded");
                  setAccountPage(pageData.page);
                  accountPageLoadedKey.current = getAdminAccountPageKey(
                    session.user.id,
                    isAdmin ? "admin" : "staff",
                    pageData.page,
                    "all",
                    "",
                  );
                  const certificates = await loadAdminCertificates(
                    session.access_token,
                    pageData.accounts.map((account) => account.id),
                  );
                  if (!active) return;
                  setAdminCertificates(certificates);
                }),
              });
            }
            if (can("translations")) {
              const translationRequest = ++translationCatalogRequest.current;
              adminLoads.push({
                label: "translations",
                load: loadAdminTranslations(session.access_token).then((catalog) => {
                  if (translationRequest !== translationCatalogRequest.current) return;
                  setAdminTranslationPairs(catalog.translations);
                  setTranslationPairs(catalog.translations);
                  setPendingTranslationPhrases(catalog.pendingPhrases);
                  setEmailTemplateTranslations(catalog.emailTranslations);
                }),
              });
            }
            if (can("homepage_headlines")) {
              adminLoads.push({
                label: "homepage headlines",
                load: loadAdminSiteContent(session.access_token, isAdmin ? undefined : "homepage").then((siteContent) => {
                if (siteContent.swahiliEnabled !== undefined) setSwahiliEnabled(siteContent.swahiliEnabled);
                if (siteContent.accountCreationDisabled !== undefined) setAccountCreationDisabled(siteContent.accountCreationDisabled);
                if (siteContent.nonAdminSignInDisabled !== undefined) setNonAdminSignInDisabled(siteContent.nonAdminSignInDisabled);
                if (siteContent.marketplaceTransactionsDisabled !== undefined) setMarketplaceTransactionsDisabled(siteContent.marketplaceTransactionsDisabled);
                if (siteContent.marketplaceContactDetailsEnabled !== undefined) setMarketplaceContactDetailsEnabled(siteContent.marketplaceContactDetailsEnabled);
                setHomepageAnnouncement(siteContent.homepageAnnouncement);
                if (!homepageAnnouncementDirty.current) setHomepageAnnouncementDraft(siteContent.homepageAnnouncement);
                setWelcomeHeroSettings(siteContent.welcomeHeroSettings);
                setMarketplaceCardAppearance(siteContent.marketplaceCardAppearance);
                setWelcomeHeroHidden(siteContent.welcomeHeroHidden);
                setHomepageHeadlineFontSize(siteContent.headlineFontSize);
                setHomepageHeadlineFontSizeInput(String(siteContent.headlineFontSize));
                setHomepageHeadlineSpeedSeconds(siteContent.headlineSpeedSeconds);
                setHomepageHeadlineSpeedSecondsInput(String(siteContent.headlineSpeedSeconds));
                setSellerCardsPerColumn(siteContent.sellerCardsPerColumn);
                setSellerCardsPerColumnInput(String(siteContent.sellerCardsPerColumn));
                setBuyerCardsPerColumn(siteContent.buyerCardsPerColumn);
                setBuyerCardsPerColumnInput(String(siteContent.buyerCardsPerColumn));
                setSiteContentLoaded(true);
                setHomepageHeadlines(siteContent.headlines);
                }),
              });
            }
            if (can("subscription_payment_confirmations")) {
              setSubscriptionTrialSettingsLoaded(false);
              adminLoads.push({
                label: "subscriptions",
                load: loadAdminSubscriptions(session.access_token).then((subscriptions) => {
                setSubscriptionPlans(subscriptions.plans);
                setPendingSubscriptions(subscriptions.pendingSubscriptions);
                if (subscriptions.trialSettings) setSubscriptionTrialSettings(subscriptions.trialSettings);
                setSubscriptionTrialSettingsLoaded(Boolean(subscriptions.trialSettings));
                }),
              });
            }
            void Promise.allSettled(adminLoads.map((item) => item.load)).then((results) => {
              const failures = results.map((result, index) => result.status === "rejected" ? { label: adminLoads[index].label, result } : null).filter((item): item is { label: string; result: PromiseRejectedResult } => item !== null);
              if (failures.length && active) {
                const first = failures[0];
                const detail = first.result.reason instanceof Error ? first.result.reason.message : "";
                setNotice(detail ? `${detail} (${first.label})` : `Could not load admin ${first.label}. Refresh or retry this panel.`);
              }
            });
          }
        } catch {
          if (active) {
            if (isStaff) setStaffAccessStatus("error");
            setNotice("Could not load marketplace data from Supabase.");
            setStorageReady(true);
          }
        }
      };
      const hasPendingPasswordRecovery = () => {
        const createdAt = Number(window.sessionStorage.getItem(SUPABASE_PASSWORD_RECOVERY_KEY));
        if (createdAt > 0 && createdAt <= Date.now() &&
          Date.now() - createdAt < SUPABASE_PASSWORD_RECOVERY_LIFETIME) return true;
        window.sessionStorage.removeItem(SUPABASE_PASSWORD_RECOVERY_KEY);
        return false;
      };
      const recoveryInUrl = new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery" ||
        new URLSearchParams(window.location.search).get("type") === "recovery";
      if (recoveryInUrl) window.sessionStorage.setItem(SUPABASE_PASSWORD_RECOVERY_KEY, String(Date.now()));
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === "PASSWORD_RECOVERY" && session) {
          window.sessionStorage.setItem(SUPABASE_PASSWORD_RECOVERY_KEY, String(Date.now()));
          if (window.location.pathname !== "/reset-password") {
            window.location.replace("/reset-password");
            return;
          }
        }
        window.setTimeout(() => void hydrate(session), 0);
      });
      void supabase.auth.getSession().then(({ data }) => {
        if (hasPendingPasswordRecovery()) {
          if (window.location.pathname !== "/reset-password") window.location.replace("/reset-password");
          return;
        }
        void hydrate(data.session);
      });
      const refreshSession = async () => {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        await hydrate(data.session);
      };
      const removeResumeListener = onBrowserResume(() => refreshSession().catch((error: unknown) => {
        setNotice(error instanceof Error ? error.message : "Could not refresh the current session.");
      }));
      return () => {
        active = false;
        subscription.unsubscribe();
        removeResumeListener();
      };
    }

    const hydrationTimer = window.setTimeout(() => {
      setSellers(readStoredArray<Seller>(SELLERS_STORAGE_KEY).sort((a, b) => a.id - b.id));
      setBuyers(readStoredArray<Buyer>(BUYERS_STORAGE_KEY));
      try {
        const storedUser = localStorage.getItem(USER_STORAGE_KEY) ?? "";
        setUser(storedUser);
        setDisplayName(storedUser);
        setUserId(storedUser);
        setRole(storedUser ? "user" : null);
      } catch {
        setUser("");
      }
      setStorageReady(true);
    }, 0);
    return () => window.clearTimeout(hydrationTimer);
  }, []);
  useEffect(() => {
    if (!isSupabaseConfigured || role !== "admin" || activeAdminPanel !== "ledger") return;
    let active = true;
    let isLoading = false;
    const refreshSalesLedger = async () => {
      if (isLoading || document.visibilityState !== "visible") return;
      isLoading = true;
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Your admin session has expired. Sign in again to view the sales ledger.");
        const salesLedger = await loadAdminSalesLedger(session.access_token);
        if (active) {
          setAdminSalesLedger(salesLedger);
          setAdminSalesLedgerError("");
        }
      } catch (error) {
        if (active) setAdminSalesLedgerError(error instanceof Error ? error.message : "Could not refresh the sales ledger.");
      } finally {
        isLoading = false;
      }
    };
    void refreshSalesLedger();
    const interval = window.setInterval(() => void refreshSalesLedger(), 60_000);
    let realtimeRefreshTimer: number | undefined;
    const scheduleRefresh = () => {
      if (document.visibilityState !== "visible" || realtimeRefreshTimer !== undefined) return;
      realtimeRefreshTimer = window.setTimeout(() => {
        realtimeRefreshTimer = undefined;
        void refreshSalesLedger();
      }, 250);
    };
    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel("marketplace-sales-ledger-updates")
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "marketplace_orders",
        filter: "payment_status=eq.paid",
      }, scheduleRefresh)
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn(`Sales ledger Realtime subscription status: ${status}. Polling remains enabled.`);
        }
      });
    const removeResumeListener = onBrowserResume(refreshSalesLedger);
    return () => {
      active = false;
      window.clearInterval(interval);
      if (realtimeRefreshTimer !== undefined) window.clearTimeout(realtimeRefreshTimer);
      void supabase.removeChannel(channel);
      removeResumeListener();
    };
  }, [role, activeAdminPanel]);
  useEffect(() => {
    if (!storageReady || isSupabaseConfigured) return;
    try {
      localStorage.setItem(SELLERS_STORAGE_KEY, JSON.stringify(sellers));
      localStorage.setItem(BUYERS_STORAGE_KEY, JSON.stringify(buyers));
      if (user) localStorage.setItem(USER_STORAGE_KEY, user);
      else localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      window.setTimeout(() => setNotice("This browser could not save your marketplace changes."), 0);
    }
  }, [storageReady, sellers, buyers, user]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3600);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const resetUserAccountList = () => {
    setUserAccountListSearch("");
    setUserAccountListFilter("all");
    setUserAccountListPage(1);
    accountListScroll.current = { submissions: 0, market: 0, wanted: 0 };
  };
  const invalidateAccountMarketCache = (panel: "selling" | "buying") => {
    setAccountMarketLoaded((current) => current.accountId === userId
      ? { ...current, [panel]: false }
      : { accountId: userId, selling: false, buying: false });
  };
  const openDialog = (next: Exclude<Dialog, null>) => {
    setMenuOpen(false);
    if (next === "submissions") resetUserAccountList();
    setDialog(next);
  };
  const setOwnedWantedProduce = (requests: AccountWantedRequest[]) => {
    setMyWantedProduce(requests.map((item) => ({
      id: Number(item.id), produce: item.produce_name, weight: String(item.weight), unit: item.unit,
      color: item.color, shape: item.shape, quality: item.quality, offer: String(item.offer),
      currency: item.currency, location: item.location, marketplace_status: item.marketplace_status ?? "available",
      can_manage: item.can_manage, manage_block_reason: item.manage_block_reason,
    })));
  };
  const openAccountMarket = async (next: "my-market-produce" | "my-wanted-produce", forceReload = false) => {
    const panel = next === "my-market-produce" ? "selling" : "buying";
    const loadedForAccount = accountMarketLoaded.accountId === userId;
    setMenuOpen(false);
    if (!forceReload) {
      resetUserAccountList();
      setEditingBuyerRequestId(null);
    }
    setAccountMarketError("");
    setDialog(next);
    if (!loadedForAccount) {
      setMyMarketProduce([]);
      setMyWantedProduce([]);
      setAccountMarketLoaded({ accountId: userId, selling: false, buying: false });
    } else if (!forceReload && accountMarketLoaded[panel]) {
      return;
    }
    await withProgress(`load-${next}`, async () => {
      try {
        if (isSupabaseConfigured && role === "user") {
          const response = await fetchWithWebsiteSession(`/api/website-submissions?market=${panel}`, { cache: "no-store" });
          const result = await readApiObject(response, "Your account listings");
          if (!response.ok) throw new Error(getApiError(result, "Could not load your approved market items."));
          if (panel === "selling") {
            const marketSellerRows = Array.isArray(result.marketSellers) ? result.marketSellers : [];
            setMyMarketProduce(marketSellerRows.map((item: {
                id: number; produce_name: string; weight: string | number; unit: Unit;
              available_weight: string | number; minimum_purchase_weight: string | number;
              minimum_purchase_unit?: Unit;
              estimated_delivery_days?: number;
              color?: string | null; comment?: string | null; other_details?: string | null;
              price: string | number;
              seller_price?: string | number | null; platform_fee_rate?: number | null; platform_fee_amount?: string | number | null;
              currency: Currency; country: string; region: string; district: string; signed_image_url: string;
              image_gallery_paths?: string[]; signed_image_gallery_urls?: string[];
              street: string;
              can_manage: boolean; manage_block_reason?: string | null;
            }) => ({
              id: Number(item.id), produce: item.produce_name, color: item.color ?? "", comment: item.comment ?? "", other_details: item.other_details ?? "",
              weight: String(item.weight), available_weight: String(item.available_weight),
              minimum_purchase_weight: String(item.minimum_purchase_weight), minimum_purchase_unit: item.minimum_purchase_unit ?? item.unit,
              estimated_delivery_days: parseEstimatedDeliveryDays(item.estimated_delivery_days), unit: item.unit,
              seller_price: item.seller_price == null ? undefined : String(item.seller_price),
              platform_fee_rate: item.platform_fee_rate == null ? undefined : Number(item.platform_fee_rate),
              platform_fee_amount: item.platform_fee_amount == null ? undefined : String(item.platform_fee_amount),
              price: String(item.price), currency: item.currency,
              country: item.country, region: item.region, district: item.district, street: item.street,
              location: [item.district, item.region, item.country].filter(Boolean).join(", "),
              image: item.signed_image_url,
              image_gallery_paths: item.image_gallery_paths ?? [],
              image_gallery: item.signed_image_gallery_urls ?? [],
              can_manage: item.can_manage, manage_block_reason: item.manage_block_reason,
            })));
          } else {
              const marketBuyerRows = Array.isArray(result.marketBuyers) ? result.marketBuyers : [];
              setOwnedWantedProduce(marketBuyerRows as AccountWantedRequest[]);
          }
        } else {
          if (panel === "selling") {
            setMyMarketProduce(sellers.filter((item) => item.user_id === userId && item.status === "approved").map((item) => ({
              id: item.id, produce: item.produce, color: item.color, comment: item.comment, other_details: item.other_details, weight: item.weight,
              available_weight: item.available_weight, minimum_purchase_weight: item.minimum_purchase_weight,
              minimum_purchase_unit: item.minimum_purchase_unit ?? item.unit,
              estimated_delivery_days: item.estimated_delivery_days ?? 1, unit: item.unit,
              seller_price: item.seller_price,
              platform_fee_rate: item.platform_fee_rate, platform_fee_amount: item.platform_fee_amount, price: item.price,
              currency: item.currency, location: item.location, image: item.image, can_manage: true,
            })));
          } else {
            setMyWantedProduce(buyers.filter((item) => item.user_id === userId && item.status === "approved").map((item) => ({
              id: item.id, produce: item.produce, weight: item.weight, unit: item.unit, color: item.color,
              shape: item.shape, quality: item.quality, offer: item.offer, currency: item.currency, location: item.location,
              marketplace_status: "available" as const, can_manage: true,
            })));
          }
        }
        setAccountMarketLoaded((current) => {
          const base = current.accountId === userId ? current : { accountId: userId, selling: false, buying: false };
          return { ...base, [panel]: true };
        });
      } catch (error) {
        setAccountMarketError(error instanceof Error ? error.message : "Could not load your approved market items.");
      }
    });
  };
  const refreshCertificates = async (expectedWebsiteToken?: string) => {
    const response = await fetchWithWebsiteSession("/api/website-certificates", { cache: "no-store" });
    const result = await readApiObject(response, "Your licences");
    if (!response.ok) throw new Error(getApiError(result, "Could not load your licences."));
    if (expectedWebsiteToken && getWebsiteSessionToken() !== expectedWebsiteToken) return;
    const nextCertificates: Partial<Record<CertificateKind, CertificateSubmission>> = {};
    for (const certificate of result.certificates as CertificateSubmission[]) nextCertificates[certificate.kind] = certificate;
    setCertificates(nextCertificates);
  };
  const openAccountLicences = async () => {
    setMenuOpen(false);
    if (websiteAccountType === "farmer_producer") return;
    try {
      if (isSupabaseConfigured && role === "user") await refreshCertificates();
      openDialog("my-licenses");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load your licences.");
    }
  };
  const hasApprovedCertificate = Boolean(certificates.dealer?.status === "approved" || certificates.broker?.status === "approved");
  const userLicence = certificates.dealer?.status === "approved" ? certificates.dealer
    : certificates.broker?.status === "approved" ? certificates.broker
      : certificates.dealer ?? certificates.broker;
  const userLicenceLabel = getAccountLicenceLabel(websiteAccountType);
  const loadWebsiteAccountProfile = async () => {
    const response = await fetchWithWebsiteSession("/api/auth/website-session", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Could not load your account details.");
    const profile = parseWebsiteAccountProfile(result.account);
    if (!profile) throw new Error("Your account details are unavailable. Please sign in again.");
    setWebsiteAccountProfile(profile);
    setWebsiteAccountType(profile.account_type);
    return profile;
  };
  const loadMyAccountTypeChangeRequest = async () => {
    setMyAccountTypeChangeRequestStatus("loading");
    setMyAccountTypeChangeRequestError("");
    setMyAccountTypeChangeRequest(null);
    setMyAccountTypeChangePermissionEnabled(false);
    try {
      const response = await fetchWithWebsiteSession("/api/auth/website-account/type-change-request", { cache: "no-store" });
      const result = await readApiObject(response, "Account type change request");
      if (!response.ok) throw new Error(getApiError(result, "Could not load your account type change request."));
      const request = result.request === null ? null : parseAccountTypeChangeRequest(result.request);
      if ((result.request !== null && !request) || typeof result.permissionEnabled !== "boolean") {
        throw new Error("Your account type change request is invalid.");
      }
      setMyAccountTypeChangeRequest(request);
      setMyAccountTypeChangePermissionEnabled(result.permissionEnabled);
      if (!result.permissionEnabled) setMyAccountTypeChangeFormOpen(false);
      setMyAccountTypeChangeRequestStatus("loaded");
    } catch (error) {
      setMyAccountTypeChangeRequestStatus("error");
      setMyAccountTypeChangeRequestError(error instanceof Error ? error.message : "Could not load your account type change request.");
    }
  };
  const loadMyProfilePanel = async () => {
    setMyProfileLoading(true);
    setMyProfileError("");
    setWebsiteAccountProfile(null);
    setMyProfileNin(null);
    setMyProfileEmailDraft("");
    setMyProfilePhoneDraft("");
    setMyProfileEmailVerificationSentTo("");
    try {
      const profile = await loadWebsiteAccountProfile();
      setMyProfileEmailDraft(profile.email);
      setMyProfilePhoneDraft(profile.phone ?? "");
      setMyProfileLoading(false);
      void loadMyProfileNin(profile.account_type, true);
    } catch (error) {
      setMyProfileError(error instanceof Error ? error.message : "Could not load your account details.");
      setMyProfileLoading(false);
    }
  };
  const openMyProfile = () => {
    openDialog("my-profile");
    void loadMyProfilePanel();
    void loadMyAccountTypeChangeRequest();
  };
  const submitMyAccountTypeChangeRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const requestedAccountType = String(form.get("requestedAccountType") ?? "");
    const body: Record<string, unknown> = {
      requestedAccountType,
      reason: String(form.get("reason") ?? ""),
    };
    if (requestedAccountType === "company") {
      body.companyName = String(form.get("companyName") ?? "");
      body.companyRegistrationNumber = String(form.get("companyRegistrationNumber") ?? "");
      body.companyRepresentativeName = String(form.get("companyRepresentativeName") ?? "");
    } else if (websiteAccountType === "company") {
      body.firstName = String(form.get("firstName") ?? "");
      body.middleName = String(form.get("middleName") ?? "");
      body.surname = String(form.get("surname") ?? "");
      body.sex = String(form.get("sex") ?? "");
      body.nin = String(form.get("nin") ?? "");
    }
    await withProgress("account-type-change-request-submit", async () => {
      try {
        const response = await fetchWithWebsiteSession("/api/auth/website-account/type-change-request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const result = await readApiObject(response, "Account type change request");
        if (!response.ok) {
          const errorMessage = getApiError(result, "Could not submit your account type change request.");
          if (response.status === 403 && errorMessage === "Account type change requests are not currently enabled for your account.") {
            setMyAccountTypeChangePermissionEnabled(false);
            setMyAccountTypeChangeFormOpen(false);
          }
          throw new Error(errorMessage);
        }
        const changeRequest = parseAccountTypeChangeRequest(result.request);
        if (!changeRequest) throw new Error("The submitted account type change request is invalid.");
        setMyAccountTypeChangeRequest(changeRequest);
        setMyAccountTypeChangePermissionEnabled(false);
        setMyAccountTypeChangeRequestStatus("loaded");
        setMyAccountTypeChangeFormOpen(false);
        setMyAccountTypeChangeReason("");
        setMyAccountTypeChangeTarget("");
        setNotice("Your account type change request is pending admin review.");
      } catch (error) {
        setMyAccountTypeChangeRequestError(error instanceof Error ? error.message : "Could not submit your account type change request.");
      }
    });
  };
  const cancelMyAccountTypeChangeRequest = async () => {
    await withProgress("account-type-change-request-cancel", async () => {
      try {
        const response = await fetchWithWebsiteSession("/api/auth/website-account/type-change-request", { method: "DELETE" });
        const result = await readApiObject(response, "Account type change request");
        if (!response.ok) throw new Error(getApiError(result, "Could not cancel your account type change request."));
        setNotice("Your account type change request was cancelled.");
        await loadMyAccountTypeChangeRequest();
      } catch (error) {
        setMyAccountTypeChangeRequestError(error instanceof Error ? error.message : "Could not cancel your account type change request.");
      }
    });
  };
  const dismissMyAccountTypeChangeRequest = async () => {
    if (!myAccountTypeChangeRequest || myAccountTypeChangeRequest.status === "pending") return;
    await withProgress("account-type-change-request-dismiss", async () => {
      try {
        const response = await fetchWithWebsiteSession("/api/auth/website-account/type-change-request", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ requestId: myAccountTypeChangeRequest.id }),
        });
        const result = await readApiObject(response, "Account type change request");
        if (response.status === 404) {
          await loadMyAccountTypeChangeRequest();
          return;
        }
        if (!response.ok) throw new Error(getApiError(result, "Could not dismiss this account type change request."));
        setMyAccountTypeChangeRequest(null);
        setMyAccountTypeChangeRequestError("");
      } catch (error) {
        setMyAccountTypeChangeRequestError(error instanceof Error ? error.message : "Could not dismiss this account type change request.");
      }
    });
  };
  const updateMyProfileContact = async (event: FormEvent<HTMLFormElement>, field: "email" | "phone") => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = String(form.get("value") ?? "").trim();
    await withProgress(`my-profile-${field}-edit`, async () => {
      try {
        const response = await fetchWithWebsiteSession("/api/auth/website-account/contact", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ field, value }),
        });
        const result = await readApiObject(response, "Account contact update");
        if (!response.ok) throw new Error(getApiError(result, "Could not update your account details."));
        if (field === "email") {
          const sentTo = value.toLowerCase();
          setMyProfileEmailVerificationSentTo(sentTo);
          setNotice("A verification link was sent to your new email. Your account email will change after you confirm it.");
        } else {
          setWebsiteAccountProfile((current) => current?.id === userId
            ? { ...current, phone: value, phone_edit_unlocked: false }
            : current);
          setMyProfilePhoneDraft(value);
          setNotice("Your phone number was updated.");
        }
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update your account details.");
      }
    });
  };
  const loadMyProfileNin = async (accountType: WebsiteAccountType | null = websiteAccountType, force = false) => {
    if (!userId || !accountType || accountType === "company") return;
    const current = myProfileNin?.accountId === userId ? myProfileNin : null;
    if (!force && (current?.status === "loading" || current?.status === "loaded")) return;
    setMyProfileNin({ accountId: userId, status: "loading" });
    try {
      const response = await fetchWithWebsiteSession("/api/auth/website-account/profile", { cache: "no-store" });
      const result = await readApiObject(response, "Your account details");
      if (!response.ok) throw new Error(getApiError(result, "Could not load your account details."));
      if (result.nin !== null && typeof result.nin !== "string") {
        throw new Error("Could not load your account details.");
      }
      setMyProfileNin({ accountId: userId, status: "loaded", value: result.nin });
    } catch {
      setMyProfileNin({ accountId: userId, status: "error" });
    }
  };
  const openListing = async (type: "sell" | "buy") => {
    await withProgress(`open-${type}`, async () => {
    if (!user) { setNotice("Sign in first to post."); openDialog("signin"); return; }
    if (type === "sell" && role !== "user") {
      setNotice("Sign in with a Farmer/Producer, Individual Trader, or Company account to submit a seller listing.");
      return;
    }
    if (isSupabaseConfigured && role === "user" && !autoPublishSettingsLoaded) {
      setNotice(autoPublishSettingsError || "Posting settings are still loading. Please try again.");
      return;
    }
    if (type === "sell" && role === "user" && websiteAccountType !== "farmer_producer" && !hasApprovedCertificate && !autoPublishSubmissions) {
      setNotice(`An approved ${getAccountLicenceLabel(websiteAccountType).toLowerCase()} is required before listing a product.`);
      await openAccountLicences();
      return;
    }
    let drafts: { seller: WebsiteDraft | null; buyer: WebsiteDraft | null } = { seller: null, buyer: null };
    if (isSupabaseConfigured && role === "user") {
      try {
        drafts = await refreshWebsiteDrafts();
      } catch {
        setNotice("Could not load your saved draft. Please try again.");
        return;
      }
    }
    let accountProfile = websiteAccountProfile?.id === userId ? websiteAccountProfile : null;
    if (type === "buy" && isSupabaseConfigured && role === "user") {
      try {
        accountProfile = await loadWebsiteAccountProfile();
      } catch (error) {
        accountProfile = null;
        setWebsiteAccountProfile(null);
        setNotice(error instanceof Error
          ? `${error.message} You can still enter your details manually.`
          : "Your account details could not be loaded. You can still enter your details manually.");
      }
    }
    setSellerImageFileName("");
    setSellerImagePreview(null);
    buyerManualContact.current = null;
    setBuyerContactSource(type === "buy" && accountProfile && !drafts.buyer ? "account" : "manual");
    if (type === "sell") {
      const draftUnit = drafts.seller?.payload.unit;
      const stockUnit = isWeightUnit(draftUnit) ? draftUnit : "kg";
      const draftPriceUnit = drafts.seller?.payload.price_unit;
      setSellerStockUnit(stockUnit);
      setSellerPriceUnit(isWeightUnit(draftPriceUnit) ? draftPriceUnit : stockUnit);
    }
    setSellerGalleryPaths(type === "sell" ? drafts.seller?.image_gallery_paths ?? [] : []);
    setSellerGalleryUrls(type === "sell" ? drafts.seller?.image_gallery_urls ?? [] : []);
    setSellerGalleryPreviewUrls([]);
    setEditingSubmission(null);
    openDialog(type);
    });
  };
  const scrollRail = (rail: HTMLDivElement | null, direction: number) => rail?.scrollBy({ left: direction * 360, behavior: "smooth" });
  const produceSearchOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const item of [...sellers, ...buyers]) {
      if (item.status !== "approved") continue;
      const produce = item.produce.trim();
      if (produce && !names.has(produce.toLocaleLowerCase())) names.set(produce.toLocaleLowerCase(), produce);
    }
    return [...names.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }, [buyers, sellers]);
  const visibleSellers = sellers.filter((item) => item.status === "approved" && `${item.produce} ${item.color ?? ""} ${item.comment ?? ""} ${item.location}`.toLowerCase().includes(query.toLowerCase()));
  useEffect(() => {
    const rail = sellerRail.current;
    if (!rail) return;

    const updateEmptySlots = () => {
      const cardWidth = rail.firstElementChild?.getBoundingClientRect().width ?? 0;
      const gap = Number.parseFloat(window.getComputedStyle(rail).columnGap) || 0;
      const visibleColumns = cardWidth > 0
        ? Math.max(1, Math.ceil(rail.clientWidth / (cardWidth + gap)))
        : 1;
      const fullColumns = Math.max(visibleColumns, Math.ceil(visibleSellers.length / sellerCardsPerColumn), 1);
      setSellerEmptySlotCount(fullColumns * sellerCardsPerColumn - visibleSellers.length);
    };

    updateEmptySlots();
    const frame = window.requestAnimationFrame(updateEmptySlots);
    const observer = new ResizeObserver(updateEmptySlots);
    observer.observe(rail);
    window.addEventListener("resize", updateEmptySlots);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", updateEmptySlots);
    };
  }, [marketHoursLoaded, marketIsOpen, query, sellerCardsPerColumn, visibleSellers.length]);
  const visibleBuyers = buyers.filter((item) => item.status === "approved" && `${item.produce} ${item.location}`.toLowerCase().includes(query.toLowerCase()));
  useEffect(() => {
    const rail = buyerRail.current;
    if (!rail) return;

    const updateEmptySlots = () => {
      const cardWidth = rail.firstElementChild?.getBoundingClientRect().width ?? 0;
      const gap = Number.parseFloat(window.getComputedStyle(rail).columnGap) || 0;
      const visibleColumns = cardWidth > 0
        ? Math.max(1, Math.ceil(rail.clientWidth / (cardWidth + gap)))
        : 1;
      const fullColumns = Math.max(visibleColumns, Math.ceil(visibleBuyers.length / buyerCardsPerColumn), 1);
      setBuyerEmptySlotCount(fullColumns * buyerCardsPerColumn - visibleBuyers.length);
    };

    updateEmptySlots();
    const frame = window.requestAnimationFrame(updateEmptySlots);
    const observer = new ResizeObserver(updateEmptySlots);
    observer.observe(rail);
    window.addEventListener("resize", updateEmptySlots);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", updateEmptySlots);
    };
  }, [buyerCardsPerColumn, marketHoursLoaded, marketIsOpen, query, visibleBuyers.length]);
  useEffect(() => {
    if (initialMarketplaceRailsPositioned.current || !storageReady || !marketHoursLoaded || !marketIsOpen) return;
    const sellerElement = sellerRail.current;
    const buyerElement = buyerRail.current;
    if (!sellerElement || !buyerElement) return;

    let settleFrame = 0;
    let positionFrame = 0;
    settleFrame = window.requestAnimationFrame(() => {
      positionFrame = window.requestAnimationFrame(() => {
        sellerElement.scrollLeft = 0;
        buyerElement.scrollLeft = 0;
        initialMarketplaceRailsPositioned.current = true;
      });
    });

    return () => {
      window.cancelAnimationFrame(settleFrame);
      window.cancelAnimationFrame(positionFrame);
    };
  }, [buyerEmptySlotCount, buyers.length, marketHoursLoaded, marketIsOpen, sellerEmptySlotCount, sellers.length, storageReady]);
  const refreshRemoteListings = async (includeOwnSubmissions = role === "user", preservePages = false, expectedWebsiteToken?: string) => {
    let adminAccessToken: string | undefined;
    if (role === "admin" || role === "staff") {
      const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
      adminAccessToken = session?.access_token;
    }
    const listings = await loadMarketplaceListings(includeOwnSubmissions, adminAccessToken, { search: serverSearch });
    if (expectedWebsiteToken && getWebsiteSessionToken() !== expectedWebsiteToken) return listings;
    setSellers((current) => preservePages ? mergeMarketplacePage(listings.sellers, current) : listings.sellers);
    setBuyers((current) => preservePages ? mergeMarketplacePage(listings.buyers, current) : listings.buyers);
    setSellerHasMore(listings.sellerHasMore);
    setBuyerHasMore(listings.buyerHasMore);
    if (!preservePages) {
      setSellerNextOffset(listings.sellerNextOffset);
      setBuyerNextOffset(listings.buyerNextOffset);
    }
    setLastUpdated(new Date());
    return listings;
  };
  const loadMoreMarketplace = async (kind: "seller" | "buyer") => {
    const offset = kind === "seller" ? sellerNextOffset : buyerNextOffset;
    if (busyActions.has(`marketplace-load-more-${kind}`)) return;
    await withProgress(`marketplace-load-more-${kind}`, async () => {
      try {
        let adminAccessToken: string | undefined;
        if (role === "admin") {
          const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
          if (error) throw error;
          adminAccessToken = session?.access_token;
        }
        const page = await loadMarketplaceListings(false, adminAccessToken, {
          sellerOffset: kind === "seller" ? offset : null,
          buyerOffset: kind === "buyer" ? offset : null,
          search: serverSearch,
          includeAdminReviewQueue: false,
        });
        if (kind === "seller") {
          setSellers((current) => mergeMarketplacePage(current, page.sellers));
          setSellerHasMore(page.sellerHasMore);
          setSellerNextOffset(page.sellerNextOffset);
        } else {
          setBuyers((current) => mergeMarketplacePage(current, page.buyers));
          setBuyerHasMore(page.buyerHasMore);
          setBuyerNextOffset(page.buyerNextOffset);
        }
      } catch (error) {
        setNotice(error instanceof Error ? error.message : `Could not load more ${kind === "seller" ? "listings" : "requests"}.`);
      }
    });
  };
  const loadMarketplaceSearch = useEffectEvent(async (term: string, requestId: number) => {
    try {
      let adminAccessToken: string | undefined;
      if (role === "admin") {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        adminAccessToken = session?.access_token;
      }
      const page = await loadMarketplaceListings(role === "user", adminAccessToken, {
        search: term,
        includeAdminReviewQueue: false,
      });
      if (requestId !== marketplaceSearchRequest.current) return;
      const retainedSellers = role === "admin" || role === "staff" ? sellers.filter((item) => item.status !== "approved") : [];
      const retainedBuyers = role === "admin" || role === "staff" ? buyers.filter((item) => item.status !== "approved") : [];
      setSellers(mergeMarketplacePage(page.sellers, retainedSellers));
      setBuyers(mergeMarketplacePage(page.buyers, retainedBuyers));
      setSellerHasMore(page.sellerHasMore);
      setBuyerHasMore(page.buyerHasMore);
      setSellerNextOffset(page.sellerNextOffset);
      setBuyerNextOffset(page.buyerNextOffset);
      setServerSearch(term);
    } catch (error) {
      if (requestId === marketplaceSearchRequest.current) {
        setNotice(error instanceof Error ? error.message : "Could not search the marketplace.");
      }
    } finally {
      if (requestId === marketplaceSearchRequest.current) setMarketplaceSearchLoading(false);
    }
  });
  useEffect(() => {
    const term = query.trim();
    if (term === lastMarketplaceSearch.current) return;
    const requestId = ++marketplaceSearchRequest.current;
    setMarketplaceSearchLoading(true);
    const timeout = window.setTimeout(() => {
      lastMarketplaceSearch.current = term;
      void loadMarketplaceSearch(term, requestId);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [query]);
  const refreshAccountListingCounts = async () => {
    if (role !== "user" || !userId || !isSupabaseConfigured) return;
    try {
      const response = await fetchWithWebsiteSession("/api/commerce?countsOnly=true", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not refresh account listing counts.");
      setSellingCount(Number(result.sellingCount) || 0);
      setBuyingCount(Number(result.buyingCount) || 0);
    } catch (error) {
      console.error("Could not refresh account listing counts.", error);
    }
  };
  const refreshOpenAccountMarket = useEffectEvent(async () => {
    if (role !== "user" || !userId) return;
    setAccountMarketLoaded((current) => current.accountId === userId
      ? { ...current, selling: false, buying: false }
      : { accountId: userId, selling: false, buying: false });
    if (dialog === "my-market-produce") {
      await openAccountMarket("my-market-produce", true);
    } else if (dialog === "my-wanted-produce") {
      await openAccountMarket("my-wanted-produce", true);
    }
  });
  const refreshListingsFromRealtime = useEffectEvent(async (refreshAccountData = false, refreshPublicListings = true) => {
    if (document.visibilityState !== "visible") return;
    if (refreshPublicListings && produceStatsView) {
      setProduceStatsLoading(true);
      setProduceStatsError("");
      setProduceStatsRefreshVersion((version) => version + 1);
    }
    try {
      await Promise.all([
        ...(refreshPublicListings ? [refreshRemoteListings(role === "user", true)] : []),
        ...(refreshAccountData ? [refreshOpenAccountMarket(), refreshAccountListingCounts()] : []),
      ]);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not refresh marketplace data.");
    }
  });
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const supabase = getSupabaseBrowserClient();
    let refreshTimer: number | undefined;
    let refreshInFlight = false;
    let refreshPending = false;
    let refreshAccountDataPending = false;
    let refreshPublicListingsPending = false;
    const refreshQueuedChanges = async () => {
      refreshTimer = undefined;
      if (refreshInFlight) return;
      const refreshAccountData = refreshAccountDataPending;
      const refreshPublicListings = refreshPublicListingsPending;
      refreshPending = false;
      refreshAccountDataPending = false;
      refreshPublicListingsPending = false;
      refreshInFlight = true;
      try {
        await refreshListingsFromRealtime(refreshAccountData, refreshPublicListings);
      } finally {
        refreshInFlight = false;
        if (refreshPending && document.visibilityState === "visible") {
          const includeAccountData = refreshAccountDataPending;
          const includePublicListings = refreshPublicListingsPending;
          refreshPending = false;
          refreshAccountDataPending = false;
          refreshPublicListingsPending = false;
          scheduleRefresh(includeAccountData, includePublicListings);
        }
      }
    };
    const scheduleRefresh = (refreshAccountData = false, refreshPublicListings = true) => {
      if (document.visibilityState !== "visible") return;
      if (!refreshAccountData && !refreshPublicListings) return;
      refreshPending = true;
      refreshAccountDataPending ||= refreshAccountData;
      refreshPublicListingsPending ||= refreshPublicListings;
      if (refreshTimer !== undefined || refreshInFlight) return;
      refreshTimer = window.setTimeout(() => void refreshQueuedChanges(), 1_000);
    };
    const rowBelongsToCurrentAccount = (row: unknown) => {
      if (role !== "user" || !userId || typeof row !== "object" || row === null) return false;
      return ("website_user_id" in row && row.website_user_id === userId) ||
        ("user_id" in row && row.user_id === userId);
    };
    const isPublicMarketplaceRow = (row: unknown) => {
      if (typeof row !== "object" || row === null) return false;
      return "status" in row && row.status === "approved" &&
        "is_active" in row && row.is_active === true;
    };
    const scheduleMarketplaceChange = (payload: { new: unknown; old: unknown }) => {
      const refreshAccountData = rowBelongsToCurrentAccount(payload.new) || rowBelongsToCurrentAccount(payload.old);
      const refreshPublicListings = role === "admin" || role === "staff" ||
        isPublicMarketplaceRow(payload.new) || isPublicMarketplaceRow(payload.old);
      scheduleRefresh(refreshAccountData, refreshPublicListings);
    };
    const channel = supabase
      .channel("marketplace-live-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "listings" }, scheduleMarketplaceChange)
      .on("postgres_changes", { event: "*", schema: "public", table: "buy_requests" }, scheduleMarketplaceChange)
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn(`Supabase Realtime subscription status: ${status}. Polling remains enabled.`);
        }
      });
    return () => {
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [role, userId]);
  const refreshWebsiteDrafts = async () => {
    const response = await fetchWithWebsiteSession("/api/website-drafts", { cache: "no-store" });
    if (!response.ok) throw new Error("Could not load saved drafts.");
    const result = await response.json();
    const next = { seller: null, buyer: null } as { seller: WebsiteDraft | null; buyer: WebsiteDraft | null };
    for (const draft of result.drafts as WebsiteDraft[]) next[draft.kind] = draft;
    setWebsiteDrafts((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next);
    return next;
  };
  const persistWebsiteDraft = async (kind: "seller" | "buyer", formElement: HTMLFormElement, saveImage: boolean, keepalive = false, replaceGallery = false) => {
    if (!isSupabaseConfigured || role !== "user" || !userId) return;
    const form = new FormData(formElement);
    const payload: Record<string, string | number> = {};
    for (const [key, value] of form.entries()) {
      if (typeof value === "string" && key !== "buyer-contact-source") payload[key] = value;
    }
    if (editingSubmission?.kind === kind) payload.submissionId = editingSubmission.item.id;
    const imageFile = form.get("image");
    let imageData: string | undefined;
    let imageGalleryData: string[] = [];
    if (kind === "seller" && saveImage && imageFile instanceof File && imageFile.size) {
      try {
        imageData = await storeProducePhoto(imageFile);
      } catch {
        setNotice("The photo could not be saved as a draft. Please try another PNG or JPG.");
        return;
      }
    }
    if (kind === "seller" && saveImage) {
      const selectedGalleryFiles = form.getAll("galleryImages").filter((file): file is File => file instanceof File && file.size > 0);
      if (selectedGalleryFiles.length) setSellerGallerySaving(true);
      try {
        imageGalleryData = await Promise.all(selectedGalleryFiles.map(storeProducePhoto));
      } catch {
        setSellerGallerySaving(false);
        setNotice("An additional photo could not be processed. Please choose another PNG or JPG.");
        return;
      }
    }
    let imageGalleryPaths: string[] = [];
    if (kind === "seller") {
      const rawPaths = form.get("image_gallery_paths");
      if (!replaceGallery && typeof rawPaths === "string") {
        try {
          const parsed: unknown = JSON.parse(rawPaths);
          if (Array.isArray(parsed) && parsed.every((path) => typeof path === "string")) imageGalleryPaths = parsed;
        } catch {
          setNotice("The additional photo selection is invalid.");
          return;
        }
      }
    }
    try {
      const response = await fetchWithWebsiteSession("/api/website-drafts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, payload, imageData, imageGalleryData, imageGalleryPaths }),
        keepalive,
      });
      const result = await response.json();
      if (!response.ok) {
        setSellerGallerySaving(false);
        setNotice(result.error ?? "Your draft could not be saved.");
        return;
      }
      setWebsiteDrafts((current) => ({ ...current, [kind]: result.draft as WebsiteDraft }));
      if (kind === "seller" && imageGalleryData.length) {
        const draft = result.draft as WebsiteDraft;
        setSellerGalleryPaths(draft.image_gallery_paths ?? []);
        setSellerGalleryUrls(draft.image_gallery_urls ?? []);
        setSellerGalleryPreviewUrls([]);
        const galleryInput = formElement.elements.namedItem("galleryImages");
        if (galleryInput instanceof HTMLInputElement) galleryInput.value = "";
        const galleryPathsInput = formElement.elements.namedItem("image_gallery_paths");
        if (galleryPathsInput instanceof HTMLInputElement) galleryPathsInput.value = JSON.stringify(draft.image_gallery_paths ?? []);
        await persistWebsiteDraft("seller", formElement, false);
      }
      setSellerGallerySaving(false);
    } catch {
      setSellerGallerySaving(false);
      setNotice("Your draft could not be synchronized. Keep this page open and try again.");
    }
  };
  const queueWebsiteDraftSave = (kind: "seller" | "buyer", formElement: HTMLFormElement, saveImage = false, replaceGallery = false) => {
    if (!isSupabaseConfigured || role !== "user") return;
    if (kind === "seller" && sellerGallerySaving && !saveImage) return;
    const previousTimer = draftSaveTimers.current[kind];
    if (previousTimer !== null) window.clearTimeout(previousTimer);
    if (saveImage) {
      draftSaveTimers.current[kind] = null;
      void persistWebsiteDraft(kind, formElement, true, false, replaceGallery);
      return;
    }
    draftSaveTimers.current[kind] = window.setTimeout(() => {
      draftSaveTimers.current[kind] = null;
      void persistWebsiteDraft(kind, formElement, false);
    }, 350);
  };
  const queueWebsiteDraftSaveEvent = useEffectEvent(queueWebsiteDraftSave);
  const persistWebsiteDraftEvent = useEffectEvent(persistWebsiteDraft);
  useEffect(() => {
    const saveFormChange = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
      const form = target.closest<HTMLFormElement>("form.form-scroll");
      if (!form) return;
      const kind = form.dataset.submissionKind;
      if (kind !== "seller" && kind !== "buyer") return;
      const saveImage = event.type === "change" && target instanceof HTMLInputElement && target.type === "file" && (target.name === "image" || target.name === "galleryImages");
      let replaceGallery = false;
      if (saveImage && target instanceof HTMLInputElement && target.name === "galleryImages") {
        const files = [...(target.files ?? [])];
        replaceGallery = files.length > 0 && sellerGallerySavedCount > 0;
        const available = replaceGallery ? 2 : Math.max(0, 2 - sellerGallerySavedCount);
        if (files.length > available) {
          setNotice(`Choose no more than ${available} additional photo${available === 1 ? "" : "s"}.`);
          target.value = "";
          setSellerGalleryPreviewUrls([]);
          return;
        }
        setSellerGalleryPreviewUrls(files.map((file) => URL.createObjectURL(file)));
      }
      queueWebsiteDraftSaveEvent(kind, form, saveImage, replaceGallery);
    };
    const flushOpenDraft = () => {
      const form = document.querySelector<HTMLFormElement>(".dialog-panel form.form-scroll");
      if (!form) return;
      const kind = form.dataset.submissionKind;
      if (kind === "seller" || kind === "buyer") void persistWebsiteDraftEvent(kind, form, false, true);
    };
    document.addEventListener("input", saveFormChange);
    document.addEventListener("change", saveFormChange);
    window.addEventListener("pagehide", flushOpenDraft);
    return () => {
      document.removeEventListener("input", saveFormChange);
      document.removeEventListener("change", saveFormChange);
      window.removeEventListener("pagehide", flushOpenDraft);
    };
  }, [role, sellerGallerySavedCount, userId]);
  useEffect(() => {
    if (dialog !== "sell" && dialog !== "buy") {
      draftRestoreDialog.current = null;
      return;
    }
    if (draftRestoreDialog.current === dialog) return;
    draftRestoreDialog.current = dialog;
    const kind = dialog === "sell" ? "seller" : "buyer";
    if (editingSubmission) return;
    const draft = websiteDrafts[kind];
    if (!draft) return;
    const form = document.querySelector<HTMLFormElement>(".dialog-panel form.form-scroll");
    if (!form) return;
    for (const [name, value] of Object.entries(draft.payload)) {
      if (name === "submissionId") continue;
      const unsupportedDraftUnit = Object.prototype.hasOwnProperty.call(draft.payload, "unit") && !isWeightUnit(draft.payload.unit);
      if (unsupportedDraftUnit && (name === "unit" || name === "weight")) {
        const draftField = form.elements.namedItem(name);
        if (draftField instanceof HTMLInputElement || draftField instanceof HTMLSelectElement) draftField.value = name === "unit" ? "kg" : "";
        continue;
      }
      const field = form.elements.namedItem(name);
      if (name === "currency" && field instanceof HTMLSelectElement) {
        const currency = String(value);
        field.value = Array.from(field.options).some((option) => option.value === currency) ? currency : "TZS";
        continue;
      }
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) field.value = String(value);
    }
    if (kind === "seller" && draft.image_path) {
      const imageInput = form.elements.namedItem("image");
      if (imageInput instanceof HTMLInputElement) imageInput.required = false;
    }
  }, [dialog, editingSubmission, websiteDrafts]);
      useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    let syncing = false;

    const synchronize = async () => {
      if (!active || syncing || document.visibilityState !== "visible") return;
      syncing = true;

      try {
        let adminAccessToken: string | undefined;
        if (role === "admin") {
          const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
          if (error) throw error;
          adminAccessToken = session?.access_token;
        }
        const listings = await loadMarketplaceListings(role === "user", adminAccessToken, { search: serverSearch });

        if (active) {
          setSellers((previous) => mergeMarketplacePage(listings.sellers, previous));
          setBuyers((previous) => mergeMarketplacePage(listings.buyers, previous));
          setSellerHasMore(listings.sellerHasMore);
          setBuyerHasMore(listings.buyerHasMore);
          setLastUpdated(new Date());
        }
      } catch {
        // Keep the last successful Supabase snapshot when a poll fails.
      }
      if (active && role === "user") {
        await Promise.all([refreshWebsiteDrafts(), refreshCertificates()]).catch(() => {});
      }
      syncing = false;
    };

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void synchronize();
    }, 60_000);
    const removeResumeListener = onBrowserResume(synchronize);
    return () => {
      active = false;
      window.clearInterval(interval);
      removeResumeListener();
    };
  }, [role, serverSearch, userId]);
  const updateReviewMessage = (key: string, message: string) => {
    setRejectionMessages((current) => ({ ...current, [key]: message }));
  };
  const updateAutoPublishSubmissions = async (enabled: boolean) => {
    if (role !== "admin" || !autoPublishSettingsLoaded || autoPublishSettingsBusy) return;
    setAutoPublishSettingsBusy(true);
    try {
      const { data: { session }, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
      if (sessionError) throw sessionError;
      if (!session) throw new Error("Administrator session expired.");
      const response = await fetch("/api/marketplace-posting-settings", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ autoPublishSubmissions: enabled }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save automatic posting settings.");
      if (typeof result.autoPublishSubmissions !== "boolean") {
        throw new Error("Automatic posting settings response is invalid.");
      }
      setAutoPublishSubmissions(result.autoPublishSubmissions);
      setAutoPublishSettingsLoaded(true);
      setAutoPublishSettingsError("");
      try {
        await refreshRemoteListings();
      } catch {
        setNotice("The setting was saved, but the review queue could not be refreshed.");
        return;
      }
      setNotice(enabled
        ? "Automatic posting is on. Eligible pending listings and requests were published."
        : "Automatic posting is off. New listings and requests require admin or authorized staff approval.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save automatic posting settings.");
    } finally {
      setAutoPublishSettingsBusy(false);
    }
  };
  const reviewSubmission = async (kind: "seller" | "buyer", id: number, approved: boolean) => {
    if ((role !== "admin" && role !== "staff") || !isSupabaseConfigured) return;
    if (autoPublishSubmissions) {
      setNotice("Administrative review is disabled while automatic publishing is on.");
      return;
    }
    const key = `${kind}-${id}`;
    const message = rejectionMessages[key]?.trim() ?? "";
    if (!approved && !message) { setNotice("Add a rejection message before rejecting this submission."); return; }
    if (role === "staff") {
      try {
        const { data: { session }, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
        if (sessionError) throw sessionError;
        if (!session) throw new Error("Staff session expired.");
        const response = await fetch("/api/staff/reviews", {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ kind, id, approved, message }),
        });
        const result = await response.json();
        if (response.status === 409) {
          await refreshRemoteListings();
          setNotice(result.error ?? "This review was already completed or claimed by another staff member. The queue has been refreshed.");
          return;
        }
        if (!response.ok) throw new Error(result.error ?? "Could not save the review decision.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save the review decision.");
        return;
      }
    } else {
      const supabase = getSupabaseBrowserClient();
      const { error } = kind === "seller"
        ? await supabase.rpc("review_listing", { p_id: id, p_approved: approved, p_message: message || null })
        : await supabase.rpc("review_buy_request", { p_id: id, p_approved: approved, p_message: message || null });
      if (error) { setNotice(error.message); return; }
    }
    void refreshRemoteListings().catch(() => setNotice("Review saved, but the queue could not be refreshed."));
    updateReviewMessage(key, "");
    setNotice(approved ? "Submission approved and published." : "Submission rejected and returned to its owner.");
  };
  const refreshAdminAccounts = async () => {
    const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
    if (!session) throw new Error("Admin session expired.");
    const pageData = await loadAdminAccounts(session.access_token, {
      page: activeAccountPage,
      filter: accountFilter,
      search: accountSearchQuery,
    });
    accountListScrollTop.current = accountListRef.current?.scrollTop ?? 0;
    setWebsiteAccounts(pageData.accounts);
    setWebsiteAccountsTotalCount(pageData.totalCount);
    setPendingLicenceAccountCount(pageData.pendingLicenceAccountCount);
    setPendingAccountTypeChangeCount(pageData.pendingAccountTypeChangeCount);
    setAccountPage(pageData.page);
    setAccountPageStatus("loaded");
    accountPageLoadedKey.current = getAdminAccountPageKey(
      session.user.id,
      role ?? "",
      pageData.page,
      accountFilter,
      accountSearchQuery,
    );
    setAdminCertificates(await loadAdminCertificates(
      session.access_token,
      pageData.accounts.map((account) => account.id),
    ));
  };
  const updateListingFee = async () => {
    const feePercent = Number(listingFeePercentInput);
    if (!listingFeePercentInput.trim() || !Number.isFinite(feePercent) || feePercent < 0 || feePercent > 100 ||
      Math.abs(feePercent * 100 - Math.round(feePercent * 100)) > 1e-8) {
      setNotice("Enter a fee from 0% to 100%, with up to two decimal places.");
      return;
    }
    await withProgress("listing-fee-setting", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/listing-fee-settings", {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ feePercent }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not update the produce listing fee.");
        if (typeof result.feePercent !== "number" || !Number.isFinite(result.feePercent)) {
          throw new Error("Produce listing fee settings are invalid.");
        }
        setListingFeePercent(result.feePercent);
        setListingFeePercentInput(formatFeePercent(result.feePercent));
        setListingFeeUpdatedAt(typeof result.updatedAt === "string" ? result.updatedAt : null);
        setListingFeeSettingsLoaded(true);
        listingFeeDraftDirty.current = false;
        setNotice(`The ${formatFeePercent(result.feePercent)}% listing fee now applies to new listings. Existing listings keep their saved fee.`);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update the produce listing fee.");
      }
    });
  };
  const cancelListingFeeEdit = () => {
    setListingFeePercentInput(formatFeePercent(listingFeePercent));
    listingFeeDraftDirty.current = false;
  };
  const cancelMarketHoursEdit = () => {
    setMarketHoursDraft(marketHours);
    marketHoursDraftDirty.current = false;
  };
  const updateMarketHoursDraftTime = (field: "openTime" | "closeTime", time: string) => {
    setMarketHoursDraft((current) => {
      const next = { ...current, [field]: time };
      marketHoursDraftDirty.current = next.openTime !== marketHours.openTime ||
        next.closeTime !== marketHours.closeTime ||
        next.openDays.length !== marketHours.openDays.length ||
        next.openDays.some((day) => !marketHours.openDays.includes(day));
      return next;
    });
  };
  const updateMarketHours = async () => {
    if (!marketHoursDraft.openDays.length) {
      setNotice("Select at least one day when the market is open.");
      return;
    }
    await withProgress("market-hours-setting", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/market-hours", {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            openDays: marketHoursDraft.openDays,
            openTime: marketHoursDraft.openTime,
            closeTime: marketHoursDraft.closeTime,
          }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not update market hours.");
        const savedSchedule = result.schedule as MarketHoursSchedule;
        if (!Array.isArray(savedSchedule?.openDays) || !savedSchedule.openDays.length ||
          typeof savedSchedule.openTime !== "string" || typeof savedSchedule.closeTime !== "string" ||
          typeof savedSchedule.manuallyClosed !== "boolean" ||
          typeof result.isOpen !== "boolean" ||
          !(result.currentHours === null || typeof result.currentHours === "string") ||
          !(result.nextOpenAt === null || typeof result.nextOpenAt === "string")) {
          throw new Error("The saved market hours response is invalid.");
        }
        marketHoursLastSuccessAt.current = Date.now();
        setMarketHours(savedSchedule);
        setMarketHoursHasSnapshot(true);
        setMarketHoursDraft(savedSchedule);
        setMarketHoursLoaded(true);
        setMarketIsOpen(result.isOpen);
        setCurrentMarketHours(result.currentHours);
        setNextMarketOpenAt(result.nextOpenAt);
        setMarketHoursError("");
        marketHoursDraftDirty.current = false;
        setNotice("Weekly market hours updated.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update market hours.");
      }
    });
  };
  const updateManualMarketClosure = async (manuallyClosed: boolean) => {
    if (manuallyClosed && !window.confirm("Close the market now? It will remain closed regardless of the saved weekly schedule.")) return;
    await withProgress("market-hours-setting", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/market-hours", {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ manuallyClosed }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not update the manual market closure.");
        const savedSchedule = result.schedule as MarketHoursSchedule;
        if (!savedSchedule || typeof savedSchedule.manuallyClosed !== "boolean" || typeof result.isOpen !== "boolean") {
          throw new Error("The manual market closure response is invalid.");
        }
        marketHoursLastSuccessAt.current = Date.now();
        setMarketHours(savedSchedule);
        setMarketHoursHasSnapshot(true);
        setMarketHoursDraft(savedSchedule);
        setMarketIsOpen(result.isOpen);
        setCurrentMarketHours(result.currentHours);
        setNextMarketOpenAt(result.nextOpenAt);
        setMarketHoursLoaded(true);
        setMarketHoursError("");
        marketHoursDraftDirty.current = false;
        setNotice(manuallyClosed ? "Market closed manually." : "Manual closure removed; the saved schedule is active again.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update the manual market closure.");
      }
    });
  };
  const updateUsdAvailability = async (enabled: boolean) => {
    await withProgress("currency-setting", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/currency-settings", {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ usdEnabled: enabled }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not update marketplace currency settings.");
        if (typeof result.usdEnabled !== "boolean") throw new Error("Marketplace currency settings are invalid.");
        setUsdEnabled(result.usdEnabled);
        setNotice(result.usdEnabled ? "USD currency is enabled for sellers and buyers." : "USD currency is disabled. TSh is the only available currency.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update marketplace currency settings.");
      }
    });
  };
  const refreshAdminCertificates = async () => {
    const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
    if (!session) throw new Error("Admin session expired.");
    setAdminCertificates(await loadAdminCertificates(
      session.access_token,
      websiteAccounts.map((account) => account.id),
    ));
  };
  const refreshAdminTranslations = useCallback(async () => {
    const translationRequest = ++translationCatalogRequest.current;
    const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
    if (!session) throw new Error("Admin session expired.");
    const catalog = await loadAdminTranslations(session.access_token);
    if (translationRequest !== translationCatalogRequest.current) return;
    setAdminTranslationPairs(catalog.translations);
    setTranslationPairs(catalog.translations);
    setPendingTranslationPhrases(catalog.pendingPhrases);
    setEmailTemplateTranslations(catalog.emailTranslations);
  }, []);
  useEffect(() => {
    if (activeAdminPanel !== "translations") return;
    let active = true;
    const refreshCatalog = () => {
      void refreshAdminTranslations().catch((error) => {
        if (active) setNotice(error instanceof Error ? error.message : "Could not refresh the translation catalog.");
      });
    };
    const refreshVisibleCatalog = () => {
      if (document.visibilityState === "visible") refreshCatalog();
    };
    refreshCatalog();
    window.addEventListener("translation-catalog-changed", refreshCatalog);
    document.addEventListener("visibilitychange", refreshVisibleCatalog);
    return () => {
      active = false;
      window.removeEventListener("translation-catalog-changed", refreshCatalog);
      document.removeEventListener("visibilitychange", refreshVisibleCatalog);
    };
  }, [activeAdminPanel, refreshAdminTranslations]);
  const refreshAdminSiteContent = async () => {
    const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
    if (error) throw error;
    if (!session) throw new Error("Admin session expired.");
    const content = await loadAdminSiteContent(session.access_token, role === "staff" ? "homepage" : undefined);
    if (content.swahiliEnabled !== undefined) setSwahiliEnabled(content.swahiliEnabled);
    if (content.accountCreationDisabled !== undefined) setAccountCreationDisabled(content.accountCreationDisabled);
    if (content.nonAdminSignInDisabled !== undefined) setNonAdminSignInDisabled(content.nonAdminSignInDisabled);
    if (content.marketplaceTransactionsDisabled !== undefined) setMarketplaceTransactionsDisabled(content.marketplaceTransactionsDisabled);
    if (content.marketplaceContactDetailsEnabled !== undefined) setMarketplaceContactDetailsEnabled(content.marketplaceContactDetailsEnabled);
    setHomepageAnnouncement(content.homepageAnnouncement);
    if (!homepageAnnouncementDirty.current) setHomepageAnnouncementDraft(content.homepageAnnouncement);
    setHomepageHeadlineFontSize(content.headlineFontSize);
    setHomepageHeadlineFontSizeInput(String(content.headlineFontSize));
    setHomepageHeadlineSpeedSeconds(content.headlineSpeedSeconds);
    setHomepageHeadlineSpeedSecondsInput(String(content.headlineSpeedSeconds));
    setMarketplaceCardAppearance(content.marketplaceCardAppearance);
    setSellerCardsPerColumn(content.sellerCardsPerColumn);
    setSellerCardsPerColumnInput(String(content.sellerCardsPerColumn));
    setBuyerCardsPerColumn(content.buyerCardsPerColumn);
    setBuyerCardsPerColumnInput(String(content.buyerCardsPerColumn));
    setSiteContentLoaded(true);
    setHomepageHeadlines(content.headlines);
  };
  const saveHomepageHeadlineFontSize = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fontSize = Number(homepageHeadlineFontSizeInput);
    if (!Number.isInteger(fontSize) || fontSize < 24 || fontSize > 72) {
      setNotice("Choose a headline font size between 24 and 72 pixels.");
      return;
    }
    await withProgress("homepage-headline-font-size", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
          body: JSON.stringify({ headlineFontSize: fontSize }),
        });
        const result = await response.json();
        if (!response.ok || !Number.isInteger(result.headlineFontSize) || result.headlineFontSize < 24 || result.headlineFontSize > 72) {
          throw new Error(result.error ?? "Could not save the headline font size.");
        }
        setHomepageHeadlineFontSize(result.headlineFontSize);
        setHomepageHeadlineFontSizeInput(String(result.headlineFontSize));
        setNotice("Homepage headline font size saved.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save the headline font size.");
      }
    });
  };
  const saveHomepageHeadlineSpeed = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const speedSeconds = Number(homepageHeadlineSpeedSecondsInput);
    if (!Number.isInteger(speedSeconds) || speedSeconds < 10 || speedSeconds > 120) {
      setNotice("Choose a phrase scroll duration between 10 and 120 seconds.");
      return;
    }
    await withProgress("homepage-headline-speed", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
          body: JSON.stringify({ headlineSpeedSeconds: speedSeconds }),
        });
        const result = await response.json();
        if (!response.ok || !Number.isInteger(result.headlineSpeedSeconds) || result.headlineSpeedSeconds < 10 || result.headlineSpeedSeconds > 120) {
          throw new Error(result.error ?? "Could not save the phrase scroll duration.");
        }
        setHomepageHeadlineSpeedSeconds(result.headlineSpeedSeconds);
        setHomepageHeadlineSpeedSecondsInput(String(result.headlineSpeedSeconds));
        setNotice("Homepage phrase scroll duration saved.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save the phrase scroll duration.");
      }
    });
  };
  const saveCardsPerColumn = async (kind: "seller" | "buyer", event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const seller = kind === "seller";
    const input = seller ? sellerCardsPerColumnInput : buyerCardsPerColumnInput;
    const count = Number(input);
    if (!Number.isSafeInteger(count) || count < 1) {
      setNotice(`Enter a whole number of at least one card ${seller ? "per row" : "per column"}.`);
      return;
    }

    await withProgress(`${kind}-cards-per-column`, async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
          body: JSON.stringify({ [`${kind}CardsPerColumn`]: count }),
        });
        const result = await response.json();
        const savedCount = result[`${kind}CardsPerColumn`];
        if (!response.ok || !Number.isSafeInteger(savedCount) || savedCount < 1) {
          throw new Error(result.error ?? `Could not save the ${seller ? "seller cards-per-row" : "buyer cards-per-column"} setting.`);
        }
        if (seller) {
          setSellerCardsPerColumn(savedCount);
          setSellerCardsPerColumnInput(String(savedCount));
        } else {
          setBuyerCardsPerColumn(savedCount);
          setBuyerCardsPerColumnInput(String(savedCount));
        }
        setNotice(`${seller ? "Seller cards per column" : "Buyer cards per column"} saved.`);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : `Could not save the ${seller ? "seller cards-per-row" : "buyer cards-per-column"} setting.`);
      }
    });
  };
  const saveMarketplaceCardAppearance = async (settings: MarketplaceCardAppearanceSettings) => {
    let saved = false;
    await withProgress("marketplace-card-appearance", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ marketplaceCardAppearance: settings }),
        });
        const result = await response.json();
        const savedAppearance = parseMarketplaceCardAppearanceSettings(result.marketplaceCardAppearance);
        if (!response.ok || !savedAppearance) {
          throw new Error(result.error ?? "Could not save marketplace card settings.");
        }
        setMarketplaceCardAppearance(savedAppearance);
        setNotice("Marketplace card design saved.");
        saved = true;
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save marketplace card settings.");
      }
    });
    return saved;
  };
  const updateSwahiliAvailability = async (enabled: boolean) => {
    await withProgress("swahili-setting", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
          body: JSON.stringify({ swahiliEnabled: enabled }),
        });
        const result = await response.json();
        if (!response.ok || typeof result.swahiliEnabled !== "boolean") {
          throw new Error(result.error ?? "Could not update the language setting.");
        }
        setSwahiliEnabled(result.swahiliEnabled);
        setSiteContentLoaded(true);
        if (!result.swahiliEnabled) {
          setLanguage("en");
          try {
            sessionStorage.setItem("mazaomarket:language:v1", "en");
          } catch {
            setNotice("Language access was updated, but this browser could not save its English preference.");
            return;
          }
        }
        setNotice(result.swahiliEnabled ? "Swahili language switching is available to visitors." : "Swahili language switching is hidden from visitors.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update the language setting.");
      }
    });
  };
  const updateAccountCreationAvailability = async (disabled: boolean) => {
    await withProgress("account-creation-setting", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
          body: JSON.stringify({ accountCreationDisabled: disabled }),
        });
        const result = await response.json();
        if (!response.ok || typeof result.accountCreationDisabled !== "boolean") throw new Error(result.error ?? "Could not update account creation access.");
        setAccountCreationDisabled(result.accountCreationDisabled);
        setNotice(result.accountCreationDisabled ? "Account creation is now suspended." : "Account creation is enabled again.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update account creation access.");
      }
    });
  };
  const updateNonAdminSignInAvailability = async (disabled: boolean) => {
    await withProgress("non-admin-signin-setting", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
          body: JSON.stringify({ nonAdminSignInDisabled: disabled }),
        });
        const result = await response.json();
        if (!response.ok || typeof result.nonAdminSignInDisabled !== "boolean") throw new Error(result.error ?? "Could not update sign-in access.");
        setNonAdminSignInDisabled(result.nonAdminSignInDisabled);
        setNotice(result.nonAdminSignInDisabled ? "Non-administrator sign-in is now suspended." : "Sign-in access is enabled again.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update sign-in access.");
      }
    });
  };
  const updateMarketplaceMode = async (setting: "marketplaceTransactionsDisabled" | "marketplaceContactDetailsEnabled", enabled: boolean) => {
    const action = setting === "marketplaceTransactionsDisabled" ? "marketplace-transactions-setting" : "marketplace-contact-setting";
    await withProgress(action, async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ [setting]: enabled }),
        });
        const result = await response.json();
        if (!response.ok || typeof result[setting] !== "boolean") {
          throw new Error(result.error ?? "Could not update marketplace contact settings.");
        }
        if (setting === "marketplaceTransactionsDisabled") {
          setMarketplaceTransactionsDisabled(result[setting]);
          setSellerContacts({});
          setBuyerContacts({});
          setNotice(result[setting]
            ? "Platform transactions are paused. Existing orders remain available."
            : "Platform transactions are enabled again.");
        } else {
          setMarketplaceContactDetailsEnabled(result[setting]);
          if (!result[setting]) {
            setSellerContacts({});
            setBuyerContacts({});
          }
          setNotice(result[setting]
            ? "Contact display is enabled for signed-in active subscribers when direct-contact mode is on."
            : "Marketplace contact display is disabled.");
        }
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update marketplace contact settings.");
      }
    });
  };
  const signOutAllUsers = async () => {
    if (!window.confirm("Sign out all currently signed-in users? Administrator accounts will remain signed in.")) return;
    await withProgress("sign-out-all-users", async () => {
      try {
        setSignOutAllUsersAction(true);
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
          body: JSON.stringify({ signOutAllUsers: true }),
        });
        const result = await response.json();
        if (!response.ok || !Number.isInteger(result.signedOutUsers)) throw new Error(result.error ?? "Could not sign out all users.");
        setNotice(`All ${result.signedOutUsers} signed-in user sessions have been ended.`);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not sign out all users.");
      } finally {
        window.setTimeout(() => setSignOutAllUsersAction(false), 500);
      }
    });
  };
  const saveHomepageAnnouncement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await withProgress("homepage-announcement-save", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
          body: JSON.stringify({ homepageAnnouncement: homepageAnnouncementDraft }),
        });
        const result = await response.json();
        if (!response.ok || typeof result.homepageAnnouncement !== "string") throw new Error(result.error ?? "Could not save the homepage message.");
        setHomepageAnnouncement(result.homepageAnnouncement);
        setHomepageAnnouncementDraft(result.homepageAnnouncement);
        homepageAnnouncementDirty.current = false;
        await refreshAdminTranslations();
        setNotice(result.homepageAnnouncement ? "Homepage announcement saved." : "Homepage announcement cleared.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save the homepage message.");
      }
    });
  };
  const updateWelcomeHeroVisibility = async (hidden: boolean) => {
    await withProgress("welcome-hero-visibility", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
          body: JSON.stringify({ welcomeHeroHidden: hidden }),
        });
        const result = await response.json();
        if (!response.ok || typeof result.welcomeHeroHidden !== "boolean") {
          throw new Error(result.error ?? "Could not update the welcome hero visibility.");
        }
        setWelcomeHeroHidden(result.welcomeHeroHidden);
        setNotice(result.welcomeHeroHidden ? "Homepage hero hidden." : "Homepage hero shown.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update the welcome hero visibility.");
      }
    });
  };
  const clearHomepageAnnouncement = async () => {
    await withProgress("homepage-announcement-save", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "PATCH",
          headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
          body: JSON.stringify({ homepageAnnouncement: "" }),
        });
        const result = await response.json();
        if (!response.ok || typeof result.homepageAnnouncement !== "string") throw new Error(result.error ?? "Could not clear the homepage message.");
        setHomepageAnnouncement("");
        setHomepageAnnouncementDraft("");
        homepageAnnouncementDirty.current = false;
        await refreshAdminTranslations();
        setNotice("Homepage announcement cleared.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not clear the homepage message.");
      }
    });
  };
  const saveHomepageHeadline = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await withProgress("homepage-headline-save", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "POST",
          headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
          body: JSON.stringify(homepageHeadlineForm),
        });
        const result = await response.json();
        if (!response.ok || !result.headline) throw new Error(result.error ?? "Could not save the homepage phrase.");
        setHomepageHeadlines((current) => [...current, result.headline as HomepageHeadline]);
        setHomepageHeadlineForm({ mainPhrase: "", accentPhrase: "" });
        await refreshAdminTranslations();
        setNotice("Homepage phrase saved.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save the homepage phrase.");
      }
    });
  };
  const deleteHomepageHeadline = async (headline: HomepageHeadline) => {
    await withProgress(`homepage-headline-delete-${headline.id}`, async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/site-content", {
          method: "DELETE",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ id: headline.id }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not delete the homepage phrase.");
        setHomepageHeadlines((current) => current.filter((item) => item.id !== headline.id));
        await refreshAdminTranslations();
        setNotice("Homepage phrase deleted.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not delete the homepage phrase.");
      }
    });
  };
  const refreshAdminSubscriptions = async () => {
    setSubscriptionTrialSettingsLoaded(false);
    const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
    if (!session) throw new Error("Admin session expired.");
    const subscriptions = await loadAdminSubscriptions(session.access_token);
    setSubscriptionPlans(subscriptions.plans);
    setPendingSubscriptions(subscriptions.pendingSubscriptions);
    if (subscriptions.trialSettings) setSubscriptionTrialSettings(subscriptions.trialSettings);
    setSubscriptionTrialSettingsLoaded(Boolean(subscriptions.trialSettings));
  };
  const refreshAdminPanelQueueCount = useEffectEvent(async (
    queue: "subscriptions" | "seller-reviews" | "buyer-reviews" | "account-licences",
  ) => {
    if (queue === "subscriptions") {
      await refreshAdminSubscriptions();
    } else if (queue === "seller-reviews" || queue === "buyer-reviews") {
      await refreshRemoteListings(false);
    } else {
      await Promise.all([refreshAdminAccounts(), refreshAdminCertificates()]);
    }
  });
  useEffect(() => {
    if (!isSupabaseConfigured || !userId || (role !== "admin" && role !== "staff")) return;

    const queueSpecs = [
      {
        permission: "subscription_payment_confirmations",
        queue: "subscriptions",
        topic: "admin-staff-subscription-queue-count",
        event: "subscription_queue_changed",
      },
      {
        permission: "seller_submission_reviews",
        queue: "seller-reviews",
        topic: "admin-staff-seller-review-queue-count",
        event: "seller_review_queue_changed",
      },
      {
        permission: "buyer_submission_reviews",
        queue: "buyer-reviews",
        topic: "admin-staff-buyer-review-queue-count",
        event: "buyer_review_queue_changed",
      },
      {
        permission: "accounts",
        queue: "account-licences",
        topic: "admin-staff-account-licence-queue-count",
        event: "account_licence_queue_changed",
      },
    ] as const;
    const accessibleQueues = role === "admin"
      ? queueSpecs
      : queueSpecs.filter(({ permission }) => staffPermissions.includes(permission));
    if (!accessibleQueues.length) return;

    const supabase = getSupabaseBrowserClient();
    type Queue = (typeof queueSpecs)[number]["queue"];
    let active = true;
    const timers = new Map<Queue, number>();
    const refreshing = new Set<Queue>();
    const queuedRefreshes = new Set<Queue>();
    const loggedRefreshErrors = new Set<Queue>();
    const loggedRealtimeErrors = new Set<Queue>();
    const channelDisposers: (() => void)[] = [];

    const scheduleRefresh = (queue: Queue) => {
      if (!active || document.visibilityState !== "visible") return;
      if (refreshing.has(queue)) {
        queuedRefreshes.add(queue);
        return;
      }
      if (timers.has(queue)) return;
      const timer = window.setTimeout(() => {
        timers.delete(queue);
        if (!active) return;
        refreshing.add(queue);
        void refreshAdminPanelQueueCount(queue)
          .then(() => loggedRefreshErrors.delete(queue))
          .catch((error: unknown) => {
            if (!loggedRefreshErrors.has(queue)) {
              console.error(`Could not refresh the ${queue} queue count.`, error);
              if (queue === "seller-reviews" || queue === "buyer-reviews") {
                const queueName = queue === "seller-reviews" ? "seller submissions" : "buyer requests";
                setNotice(error instanceof Error
                  ? `Could not refresh ${queueName}: ${error.message}`
                  : `Could not refresh ${queueName}.`);
              }
              loggedRefreshErrors.add(queue);
            }
          })
          .finally(() => {
            refreshing.delete(queue);
            if (active && queuedRefreshes.delete(queue)) scheduleRefresh(queue);
          });
      }, 250);
      timers.set(queue, timer);
    };

    for (const { queue, topic, event } of accessibleQueues) {
      const channel = supabase
        .channel(topic, { config: { private: true } })
        .on("broadcast", { event }, () => scheduleRefresh(queue))
        .subscribe((status) => {
          if (!active) return;
          if (status === "SUBSCRIBED") {
            loggedRealtimeErrors.delete(queue);
            scheduleRefresh(queue);
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            if (!loggedRealtimeErrors.has(queue)) {
              console.warn(`Realtime updates for the ${queue} queue are unavailable; 60-second polling remains active.`);
              loggedRealtimeErrors.add(queue);
            }
          }
        });
      channelDisposers.push(() => {
        void supabase.removeChannel(channel);
      });
    }

    const refreshVisibleQueues = () => {
      if (document.visibilityState !== "visible") return;
      for (const { queue } of accessibleQueues) scheduleRefresh(queue);
    };
    refreshVisibleQueues();
    const interval = window.setInterval(refreshVisibleQueues, 60_000);
    document.addEventListener("visibilitychange", refreshVisibleQueues);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshVisibleQueues);
      for (const timer of timers.values()) window.clearTimeout(timer);
      for (const disposeChannel of channelDisposers) disposeChannel();
    };
  }, [role, staffPermissions, userId]);
  const loadUserSubscriptionAccess = useCallback(async (backgroundRefresh = false) => {
    const requestId = ++userSubscriptionAccessRequestId.current;
    const accountChanged = userSubscriptionAccessAccountIdRef.current !== userId;
    userSubscriptionAccessAccountIdRef.current = userId;
    setUserSubscriptionAccessAccountId(userId);
    if (!backgroundRefresh || accountChanged) {
      setUserSubscriptionAccessStatus("checking");
    }
    try {
      const response = await fetchWithWebsiteSession("/api/subscriptions/access", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not verify subscription access.");
      if (requestId !== userSubscriptionAccessRequestId.current) return;
      if (typeof result.hasAccess !== "boolean") throw new Error("Subscription access returned an invalid response.");
      setUserSubscriptionAccessStatus(result.hasAccess ? "active" : "inactive");
    } catch (error) {
      if (requestId !== userSubscriptionAccessRequestId.current) return;
      console.error("Could not verify buyer subscription access.", error);
      setUserSubscriptionAccessStatus("error");
    }
  }, [userId]);
  useEffect(() => {
    if (role === "user" && userId) return;
    userSubscriptionAccessRequestId.current += 1;
    userSubscriptionAccessAccountIdRef.current = "";
  }, [role, userId]);
  const loadUserSubscriptions = useCallback(async (backgroundRefresh = false) => {
    void loadUserSubscriptionAccess(backgroundRefresh);
    const requestId = ++userSubscriptionRequestId.current;
    setUserSubscriptionError("");
    if (!backgroundRefresh) {
      setUserSubscriptionLoaded(false);
    }
    try {
      const response = await fetchWithWebsiteSession("/api/subscriptions", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not load subscription options.");
      if (requestId !== userSubscriptionRequestId.current) return;
      setUserSubscriptionPlans(result.plans as SubscriptionPlan[]);
      setSubscriptionPaymentMethods(Array.isArray(result.paymentMethods)
        ? result.paymentMethods.filter((method: unknown): method is SubscriptionPaymentMethod =>
          typeof method === "object" && method !== null &&
          typeof (method as SubscriptionPaymentMethod).method === "string" &&
          typeof (method as SubscriptionPaymentMethod).accountNumber === "string" &&
          (typeof (method as SubscriptionPaymentMethod).holderName === "undefined" ||
            typeof (method as SubscriptionPaymentMethod).holderName === "string"))
        : []);
      setSubscriptionPaymentInstructions(typeof result.paymentInstructions === "string" ? result.paymentInstructions : "");
      setActiveSubscription(result.activeSubscription as AccountSubscription | null);
      setScheduledSubscription(result.scheduledSubscription as AccountSubscription | null);
      setUserSubscriptionTrial(
        result.trial && typeof result.trial.startsAt === "string" &&
        typeof result.trial.expiresAt === "string" && Number.isInteger(result.trial.days)
          ? { startsAt: result.trial.startsAt, expiresAt: result.trial.expiresAt, days: result.trial.days }
          : null,
      );
      setPendingUserSubscription(result.pendingSubscription as AccountSubscription | null);
      setPreviousSubscription(result.previousSubscription as AccountSubscription | null);
      setUserSubscriptionAccountId(userId);
      if (result.activeSubscription || result.scheduledSubscription || result.pendingSubscription) {
        setSelectedSubscriptionRequest(null);
        setSubscriptionReceiptName("");
      }
      setUserSubscriptionError("");
      setUserSubscriptionLoaded(true);
    } catch (error) {
      if (requestId !== userSubscriptionRequestId.current) return;
      setUserSubscriptionAccountId(userId);
      setUserSubscriptionError(error instanceof Error ? error.message : "Could not load subscription options.");
      setUserSubscriptionLoaded(true);
    }
  }, [loadUserSubscriptionAccess, userId]);
  useEffect(() => {
    const now = Date.now();
    const transitions = [
      activeSubscription?.starts_at,
      activeSubscription?.expires_at,
      scheduledSubscription?.starts_at,
      userSubscriptionTrial?.startsAt,
      userSubscriptionTrial?.expiresAt,
    ]
      .map((value) => value ? Date.parse(value) : Number.NaN)
      .filter((value) => Number.isFinite(value) && value > now);
    const nextTransition = transitions.length ? Math.min(...transitions) : null;
    const updateContactClock = () => setMarketplaceContactNow(Date.now());
    const refreshSubscriptionAccess = () => {
      updateContactClock();
      if (document.visibilityState === "visible") {
        void loadUserSubscriptionAccess(true);
      }
    };
    const initialTimer = window.setTimeout(updateContactClock, 0);
    const transitionTimer = nextTransition === null
      ? null
      : window.setTimeout(refreshSubscriptionAccess, Math.min(2_147_000_000, Math.max(0, nextTransition - now + 1)));
    const trialExpiry = userSubscriptionTrial?.expiresAt
      ? Date.parse(userSubscriptionTrial.expiresAt)
      : Number.NaN;
    const trialExpiryTimer = Number.isFinite(trialExpiry) && trialExpiry > now
      ? window.setTimeout(() => {
        updateContactClock();
        if (trialExpiry <= Date.now() && userSubscriptionAccountId === userId) {
          void loadUserSubscriptions(true);
        }
      }, Math.min(2_147_000_000, Math.max(0, trialExpiry - now + 1)))
      : null;
    document.addEventListener("visibilitychange", refreshSubscriptionAccess);
    return () => {
      window.clearTimeout(initialTimer);
      if (transitionTimer !== null) window.clearTimeout(transitionTimer);
      if (trialExpiryTimer !== null) window.clearTimeout(trialExpiryTimer);
      document.removeEventListener("visibilitychange", refreshSubscriptionAccess);
    };
  }, [activeSubscription?.expires_at, activeSubscription?.starts_at, scheduledSubscription?.starts_at, userSubscriptionTrial?.expiresAt, userSubscriptionTrial?.startsAt, userSubscriptionAccountId, userId, loadUserSubscriptionAccess, loadUserSubscriptions]);
  useEffect(() => {
    if (!userSubscriptionTrial || !isUserTrialActive) return;
    const expiresAt = Date.parse(userSubscriptionTrial.expiresAt);
    if (!Number.isFinite(expiresAt)) return;
    let timer: number;
    const updateRemainingDays = () => {
      const now = Date.now();
      const daysRemaining = Math.max(1, Math.ceil((expiresAt - now) / 86_400_000));
      setTrialRemainingDaysSnapshot({ expiresAt: userSubscriptionTrial.expiresAt, days: daysRemaining });
      const nextDayBoundary = expiresAt - (daysRemaining - 1) * 86_400_000;
      timer = window.setTimeout(updateRemainingDays, Math.max(1, nextDayBoundary - now + 1));
    };
    timer = window.setTimeout(updateRemainingDays, 0);
    return () => window.clearTimeout(timer);
  }, [isUserTrialActive, userSubscriptionTrial]);
  useEffect(() => {
    if (!isSupabaseConfigured || role !== "user" || !userId || dialog === "subscription") return;
    const timer = window.setTimeout(() => void loadUserSubscriptions(true), 0);
    return () => window.clearTimeout(timer);
  }, [role, userId, dialog, loadUserSubscriptions]);
  useEffect(() => {
    const requestId = ++marketplaceContactsRequest.current;
    const hasActiveSubscription = hasActiveBuyerSubscription;
    if (!marketplaceTransactionsDisabled || !marketplaceContactDetailsEnabled || !hasActiveSubscription) {
      const timer = window.setTimeout(() => {
        if (requestId === marketplaceContactsRequest.current) {
          setSellerContacts({});
          setBuyerContacts({});
          setMarketplaceContactsLoading(false);
        }
      }, 0);
      return () => window.clearTimeout(timer);
    }

    let active = true;
    const loadingTimer = window.setTimeout(() => {
      if (active && requestId === marketplaceContactsRequest.current) setMarketplaceContactsLoading(true);
    }, 0);
    void fetchWithWebsiteSession("/api/marketplace-contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        listingIds: sellers.map((seller) => seller.id).slice(0, 60),
        requestIds: buyers.map((buyer) => buyer.id).slice(0, 60),
      }),
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load marketplace contact details.");
        if (!result.sellerContacts || typeof result.sellerContacts !== "object" ||
          !result.buyerContacts || typeof result.buyerContacts !== "object") {
          throw new Error("Marketplace contact details returned an invalid response.");
        }
        if (active && requestId === marketplaceContactsRequest.current) {
          setSellerContacts(result.sellerContacts as Record<number, MarketplaceContact>);
          setBuyerContacts(result.buyerContacts as Record<number, MarketplaceContact>);
        }
      })
      .catch((error: unknown) => {
        if (active && requestId === marketplaceContactsRequest.current) {
          setSellerContacts({});
          setBuyerContacts({});
          setNotice(error instanceof Error ? error.message : "Could not load marketplace contact details.");
        }
      })
      .finally(() => {
        if (active && requestId === marketplaceContactsRequest.current) setMarketplaceContactsLoading(false);
      });
    return () => {
      active = false;
      window.clearTimeout(loadingTimer);
    };
  }, [
    buyers,
    hasActiveBuyerSubscription,
    marketplaceContactDetailsEnabled,
    marketplaceTransactionsDisabled,
    role,
    sellers,
    websiteAccountType,
  ]);
  useEffect(() => {
    if (!isSupabaseConfigured || role !== "user" || dialog !== "subscription") return;
    let active = true;
    let isLoading = false;
    const refreshSubscription = async () => {
      if (!active || isLoading || document.visibilityState !== "visible") return;
      isLoading = true;
      await loadUserSubscriptions(true);
      isLoading = false;
    };
    void refreshSubscription();
    const interval = window.setInterval(() => void refreshSubscription(), 30_000);
    const removeResumeListener = onBrowserResume(refreshSubscription);
    return () => {
      active = false;
      window.clearInterval(interval);
      removeResumeListener();
    };
  }, [role, dialog, loadUserSubscriptions]);
  useEffect(() => {
    const canLoadAccounts = role === "admin" || (role === "staff" && staffPermissions.includes("accounts"));
    if (!isSupabaseConfigured || !canLoadAccounts || activeAdminPanel !== "accounts") return;
    let active = true;
    let isLoading = false;
    const pageKey = getAdminAccountPageKey(userId, role, activeAccountPage, accountFilter, accountSearchQuery);
    const refreshAccountPage = async () => {
      if (!active || isLoading || document.visibilityState !== "visible") return;
      isLoading = true;
      if (accountPageLoadedKey.current !== pageKey) setAccountPageStatus("loading");
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const pageData = await loadAdminAccounts(session.access_token, {
          page: activeAccountPage,
          filter: accountFilter,
          search: accountSearchQuery,
        });
        if (!active) return;
        setWebsiteAccounts(pageData.accounts);
        setWebsiteAccountsTotalCount(pageData.totalCount);
        setPendingLicenceAccountCount(pageData.pendingLicenceAccountCount);
        setPendingAccountTypeChangeCount(pageData.pendingAccountTypeChangeCount);
        setAccountPage(pageData.page);
        setAccountPageStatus("loaded");
        accountPageLoadedKey.current = getAdminAccountPageKey(
          session.user.id,
          role,
          pageData.page,
          accountFilter,
          accountSearchQuery,
        );
        setAdminCertificates(await loadAdminCertificates(
          session.access_token,
          pageData.accounts.map((account) => account.id),
        ));
      } catch (error) {
        if (active) {
          setAccountPageStatus("error");
          setNotice(error instanceof Error ? error.message : "Could not load website accounts.");
        }
      } finally {
        isLoading = false;
      }
    };
    if (accountPageLoadedKey.current !== pageKey) void refreshAccountPage();
    const interval = role === "admin"
      ? window.setInterval(() => void refreshAccountPage(), 60_000)
      : null;
    const removeResumeListener = onBrowserResume(refreshAccountPage);
    return () => {
      active = false;
      if (interval !== null) window.clearInterval(interval);
      removeResumeListener();
    };
  }, [role, staffPermissions, userId, activeAdminPanel, activeAccountPage, accountFilter, accountSearchQuery]);
  const saveSubscriptionPlan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await withProgress("subscription-plan-save", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/subscriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify(subscriptionPlanForm),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not save subscription plan.");
        setSubscriptionPlanForm({ months: "", price_tzs: "", price_usd: "" });
        setEditingSubscriptionPlanId(null);
        await refreshAdminSubscriptions();
        setNotice(`The ${result.plan.months}-month subscription plan is saved and available to users.`);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save subscription plan.");
      }
    });
  };
  const saveSubscriptionTrialSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await withProgress("subscription-trial-save", async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/subscriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            trialsDisabled: subscriptionTrialSettings.disabled,
            trialDays: subscriptionTrialSettings.days,
          }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not save free trial settings.");
        if (result.trialSettings &&
          typeof result.trialSettings.disabled === "boolean" &&
          Number.isInteger(result.trialSettings.days)) {
          setSubscriptionTrialSettings({
            disabled: result.trialSettings.disabled,
            days: result.trialSettings.days,
          });
        }
        await refreshAdminSubscriptions();
        setNotice("Free trial settings saved. They apply to accounts created after this update; existing trials keep their saved end date.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save free trial settings.");
      }
    });
  };
  const reviewSubscriptionPayment = async (subscription: AccountSubscription, paid: boolean) => {
    const reviewNote = subscriptionRejectionNotes[subscription.id]?.trim() ?? "";
    if (!paid && !reviewNote) {
      setNotice("Enter a reason before rejecting this request.");
      return;
    }
    await withProgress(`subscription-review-${subscription.id}`, async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/subscriptions", {
          method: "PATCH",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ subscriptionId: subscription.id, paid, reviewNote }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not update subscription payment.");
        await refreshAdminSubscriptions();
        setSubscriptionRejectionNotes((current) => {
          const next = { ...current };
          delete next[subscription.id];
          return next;
        });
        setNotice(paid
          ? `Payment confirmed for ${subscription.account?.username ?? "user"} (${subscription.months} month${subscription.months === 1 ? "" : "s"}); the subscription is active now or scheduled after their current term.`
          : `Subscription request from ${subscription.account?.username ?? "user"} was rejected. Reason: ${reviewNote}`);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update subscription payment.");
      }
    });
  };
  const requestSubscription = async (event: FormEvent<HTMLFormElement>, plan: SubscriptionPlan) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    await withProgress(`subscription-request-${plan.id}`, async () => {
      try {
        const response = await fetchWithWebsiteSession("/api/subscriptions", {
          method: "POST",
          body: formData,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not request this subscription.");
        setPendingUserSubscription(result.subscription as AccountSubscription);
        setPreviousSubscription(null);
        setSelectedSubscriptionRequest(null);
        setSubscriptionReceiptName("");
        setNotice(isUserTrialActive
          ? "Subscription requested. Your trial continues until it ends; if payment is confirmed before then, your paid plan starts at that time."
          : "Subscription requested. Your plan starts after the admin confirms your payment.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not request this subscription.");
        await loadUserSubscriptions();
      }
    });
  };
  const saveTranslation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await withProgress("translation-save", async () => {
      try {
        const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/translations", {
          method: editingTranslationId ? "PATCH" : "POST",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            ...translationForm,
            ...(editingTranslationId ? { id: editingTranslationId } : {}),
            ...(!editingTranslationId && selectedTranslationPhrase ? { catalogTaskId: selectedTranslationPhrase.taskId } : {}),
          }),
        });
        const result = await response.json();
        if (response.status === 409) {
          await refreshAdminTranslations();
          if (!editingTranslationId && selectedTranslationPhrase) {
            setSelectedTranslationPhrase(null);
            setTranslationForm({ english_phrase: "", swahili_phrase: "" });
          }
          setNotice(result.error ?? "This translation task changed or is being handled by another staff member. The list has been refreshed.");
          return;
        }
        if (!response.ok) throw new Error(result.error ?? "Could not save the translation pair.");
        const savedTranslation = parseTranslationPairs([result.translation])?.[0];
        if (!savedTranslation) throw new Error("The translation was saved, but its returned details were invalid.");
        const normalizedPhrase = normalizeTranslationPhrase(savedTranslation.english_phrase);
        const updatePairs = (current: TranslationPair[]) => [
          ...current.filter((pair) =>
            pair.id !== savedTranslation.id &&
            normalizeTranslationPhrase(pair.english_phrase) !== normalizedPhrase),
          savedTranslation,
        ].sort((left, right) => left.english_phrase.localeCompare(right.english_phrase));
        setAdminTranslationPairs(updatePairs);
        setTranslationPairs(updatePairs);
        setPendingTranslationPhrases((current) =>
          current.filter((phrase) => normalizeTranslationPhrase(phrase.english_phrase) !== normalizedPhrase));
        setTranslationForm({ english_phrase: "", swahili_phrase: "" });
        setEditingTranslationId(null);
        setSelectedTranslationPhrase(null);
        setNotice(editingTranslationId ? "Translation pair updated." : "Translation pair added.");
        void refreshAdminTranslations().catch((error) => {
          setNotice(error instanceof Error
            ? `Translation saved, but the catalog could not be refreshed: ${error.message}`
            : "Translation saved, but the catalog could not be refreshed.");
        });
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save the translation pair.");
      }
    });
  };
  const saveEmailTemplateTranslation = async (event: FormEvent<HTMLFormElement>, templateKey: EmailTemplateKey) => {
    event.preventDefault();
    await withProgress(`email-translation-save-${templateKey}`, async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/email-translations", {
          method: "PUT",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            template_key: templateKey,
            ...emailTranslationForm,
            catalogTaskId: templateKey,
          }),
        });
        const result = await response.json();
        if (response.status === 409) {
          setNotice(result.error ?? "This email template is being handled by another staff member.");
          return;
        }
        if (!response.ok) throw new Error(result.error ?? "Could not save the email translation.");
        await refreshAdminTranslations();
        setEditingEmailTemplateKey(null);
        setEmailTranslationForm({ swahili_subject: "", swahili_body: "" });
        setNotice("Email subject and body translation saved.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save the email translation.");
      }
    });
  };
  const deleteEmailTemplateTranslation = async (templateKey: EmailTemplateKey) => {
    await withProgress(`email-translation-delete-${templateKey}`, async () => {
      try {
        const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
        if (error) throw error;
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/email-translations", {
          method: "DELETE",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ template_key: templateKey }),
        });
        const result = await response.json();
        if (response.status === 409) {
          setNotice(result.error ?? "This email template is being handled by another staff member.");
          return;
        }
        if (!response.ok) throw new Error(result.error ?? "Could not remove the email translation.");
        await refreshAdminTranslations();
        if (editingEmailTemplateKey === templateKey) {
          setEditingEmailTemplateKey(null);
          setEmailTranslationForm({ swahili_subject: "", swahili_body: "" });
        }
        setNotice("Email translation removed; Swahili emails will use English until it is translated again.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not remove the email translation.");
      }
    });
  };
  const deleteTranslation = async (pair: TranslationPair) => {
    await withProgress(`translation-delete-${pair.id}`, async () => {
      try {
        const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
        if (!session) throw new Error("Admin session expired.");
        const response = await fetch("/api/admin/translations", {
          method: "DELETE",
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ id: pair.id }),
        });
        const result = await response.json();
        if (response.status === 409) {
          await refreshAdminTranslations();
          setNotice(result.error ?? "This translation is being handled by another staff member. The list has been refreshed.");
          return;
        }
        if (!response.ok) throw new Error(result.error ?? "Could not delete the translation pair.");
        await refreshAdminTranslations();
        if (editingTranslationId === pair.id) {
          setEditingTranslationId(null);
          setTranslationForm({ english_phrase: "", swahili_phrase: "" });
        }
        setNotice("Translation pair deleted.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not delete the translation pair.");
      }
    });
  };
  const submitCertificate = async (kind: "dealer") => {
    const file = certificateFiles[kind];
    if (!file || role !== "user") return;
    setBusyCertificate(kind);
    try {
      const form = new FormData();
      form.set("kind", kind);
      form.set("file", file);
      const response = await fetchWithWebsiteSession("/api/website-certificates", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not submit the licence.");
      setCertificates((current) => ({ ...current, [kind]: result.certificate as CertificateSubmission }));
      setCertificateFiles((current) => ({ ...current, [kind]: undefined }));
      if (licenceFileInputRef.current) licenceFileInputRef.current.value = "";
      setNotice("Licence received by the admin for verification.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not submit the licence.");
    } finally {
      setBusyCertificate(null);
    }
  };
  const reviewCertificate = async (certificate: AdminCertificate, approved: boolean) => {
    const message = certificateRejectionMessages[certificate.id]?.trim() ?? "";
    if (!approved && !message) { setNotice("Add a rejection reason before rejecting this licence."); return; }
    setBusyCertificate(certificate.id);
    try {
      const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
      if (!session) throw new Error("Admin session expired.");
      const response = await fetch("/api/admin/certificates", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ id: certificate.id, approved, message }),
      });
      const result = await response.json();
      if (response.status === 409) {
        await refreshAdminCertificates();
        setNotice(result.error ?? "This licence review was already completed or claimed by another staff member. The review queue has been refreshed.");
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "Could not save the licence review.");
      setCertificateRejectionMessages((current) => ({ ...current, [certificate.id]: "" }));
      await refreshAdminCertificates();
      setNotice(approved ? "Licence approved. The account can now list produce." : "Licence rejected and returned with your reason.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save the licence review.");
    } finally {
      setBusyCertificate(null);
    }
  };
  const reviewWebsiteAccountTypeChangeRequest = async (request: AdminAccountTypeChangeRequest, approved: boolean) => {
    const message = accountTypeChangeReviewMessages[request.id]?.trim() ?? "";
    if (!approved && !message) {
      setNotice("Add a rejection reason before rejecting this request.");
      return;
    }
    if (approved && !window.confirm("Approve this account type change? Seller permissions will follow the new type, and licence approval remains a separate requirement.")) return;
    try {
      const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
      if (!session) throw new Error("Admin session expired.");
      const response = await fetch("/api/admin/website-account-type-change-requests", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ id: request.id, approved, message }),
      });
      const result = await response.json();
      if (response.status === 409) {
        await refreshAdminAccounts();
        setNotice(result.error ?? "The account type change request needs attention. The account list has been refreshed.");
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "Could not review the account type change request.");
      setAccountTypeChangeReviewMessages((current) => ({ ...current, [request.id]: "" }));
      await refreshAdminAccounts();
      setNotice(approved ? "Account type change approved." : "Account type change request rejected.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not review the account type change request.");
    }
  };
  const updateWebsiteAccount = async (account: WebsiteAccount, isActive: boolean) => {
    const action = isActive ? "activate" : "deactivate";
    if (!window.confirm(`Are you sure you want to ${action} ${account.username}?`)) return;
    setBusyAccountId(account.id);
    try {
      const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
      if (!session) throw new Error("Admin session expired.");
      const response = await fetch("/api/admin/website-accounts", {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ id: account.id, is_active: isActive }),
      });
      const result = await response.json();
      if (response.status === 409) {
        await refreshAdminAccounts();
        setNotice(result.error ?? "This account was already claimed by another staff member. The account list has been refreshed.");
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "Could not update account.");
      await refreshAdminAccounts();
      setNotice(`Account ${account.username} ${isActive ? "activated" : "deactivated"}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not update account.");
    } finally {
      setBusyAccountId(null);
    }
  };
  const updateWebsiteAccountContactEditPermission = async (account: WebsiteAccount, field: "email" | "phone", unlocked: boolean) => {
    const label = field === "email" ? "email address" : "phone number";
    const confirmation = field === "email"
      ? `Allow one email address change for ${account.username}? The new address must be verified.`
      : `Allow one phone number change for ${account.username}? The permission locks after the user saves.`;
    if (unlocked && !window.confirm(confirmation)) return;
    setBusyAccountId(account.id);
    try {
      const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
      if (!session) throw new Error("Admin session expired.");
      const permissionField = field === "email" ? "email_edit_unlocked" : "phone_edit_unlocked";
      const response = await fetch("/api/admin/website-accounts", {
        method: "PATCH",
        headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
        body: JSON.stringify({ id: account.id, [permissionField]: unlocked }),
      });
      const result = await response.json();
      if (response.status === 409) {
        await refreshAdminAccounts();
        setNotice(result.error ?? "This account was already claimed by another staff member. The account list has been refreshed.");
        return;
      }
      if (!response.ok) throw new Error(result.error ?? `Could not update ${label} editing access.`);
      await refreshAdminAccounts();
      setNotice(unlocked
        ? field === "email"
          ? `One-time email edit enabled for ${account.username}.`
          : `One-time phone edit enabled for ${account.username}.`
        : field === "email"
          ? `Email editing disabled for ${account.username}.`
          : `Phone editing disabled for ${account.username}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : `Could not update ${label} editing access.`);
    } finally {
      setBusyAccountId(null);
    }
  };
  const updateWebsiteAccountBankEditPermission = async (account: WebsiteAccount, unlocked: boolean) => {
    if (unlocked && !window.confirm(`Allow ${account.username} to make one payout information update? Access will lock again automatically after the user saves.`)) return;
    setBusyAccountId(account.id);
    try {
      const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
      if (!session) throw new Error("Admin session expired.");
      const response = await fetch("/api/admin/website-accounts", {
        method: "PATCH",
        headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
        body: JSON.stringify({ id: account.id, bank_info_edit_unlocked: unlocked }),
      });
      const result = await response.json();
      if (response.status === 409) {
        await refreshAdminAccounts();
        setNotice(result.error ?? "This account was already claimed by another staff member. The account list has been refreshed.");
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "Could not update payout information access.");
      await refreshAdminAccounts();
      setNotice(unlocked
        ? `One payout information update enabled for ${account.username}.`
        : `Payout information editing disabled for ${account.username}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not update payout information access.");
    } finally {
      setBusyAccountId(null);
    }
  };
  const updateWebsiteAccountTypeChangePermission = async (account: WebsiteAccount, unlocked: boolean) => {
    if (unlocked && !window.confirm(`Allow ${account.username} to submit one account type change request? The permission will lock after submission, and admin review is still required.`)) return;
    setBusyAccountId(account.id);
    try {
      const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
      if (!session) throw new Error("Admin session expired.");
      const response = await fetch("/api/admin/website-accounts", {
        method: "PATCH",
        headers: { Authorization: ["Bearer", session.access_token].join(" "), "Content-Type": "application/json" },
        body: JSON.stringify({ id: account.id, account_type_change_request_unlocked: unlocked }),
      });
      const result = await response.json();
      if (response.status === 409) {
        await refreshAdminAccounts();
        setNotice(result.error ?? "A pending account type change request already exists.");
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "Could not update account type change request access.");
      await refreshAdminAccounts();
      setNotice(unlocked
        ? `One-time account type change request enabled for ${account.username}.`
        : `Account type change request access disabled for ${account.username}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not update account type change request access.");
    } finally {
      setBusyAccountId(null);
    }
  };
  const deleteWebsiteAccount = async (account: WebsiteAccount) => {
    if (!window.confirm(`Permanently delete ${account.username} and all of its submissions and drafts? This cannot be undone.`)) return;
    setBusyAccountId(account.id);
    try {
      const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
      if (!session) throw new Error("Admin session expired.");
      const response = await fetch("/api/admin/website-accounts", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ id: account.id }),
      });
      const result = await response.json();
      if (response.status === 409) {
        await refreshAdminAccounts();
        setNotice(result.error ?? "This account was already claimed by another staff member. The account list has been refreshed.");
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "Could not delete account.");
      setWebsiteAccounts((current) => current.filter((item) => item.id !== account.id));
      setNotice(`Account ${account.username} deleted.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not delete account.");
    } finally {
      setBusyAccountId(null);
    }
  };
  const deleteSubmission = async (kind: "seller" | "buyer", item: { id: number; produce: string }) => {
    const confirmation = kind === "seller"
      ? `Permanently delete this produce listing for ${item.produce}? Only an available listing that is not in a cart or order can be deleted. This cannot be undone.`
      : `Permanently delete this buyer request for ${item.produce}? Only a request with no seller offer or purchase activity can be deleted. This cannot be undone.`;
    if (!window.confirm(language === "sw" ? translateText(confirmation, translationPairs) : confirmation)) return;

    if (isSupabaseConfigured) {
      if (role !== "user") {
        setNotice("Sign in as the account that owns this post to delete it.");
        return;
      }
      try {
        const response = await fetchWithWebsiteSession("/api/website-submissions", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind, id: item.id }),
        });
        const result = await response.json();
        if (!response.ok) { setNotice(result.error ?? "The post could not be deleted."); return; }
        if (kind === "seller") setMyMarketProduce((current) => current.filter((listing) => listing.id !== item.id));
        else setMyWantedProduce((current) => current.filter((request) => request.id !== item.id));
        const warnings = typeof result.warning === "string" && result.warning ? [result.warning] : [];
        try {
          await refreshRemoteListings();
        } catch {
          warnings.push("The post was deleted, but marketplace listings could not be refreshed.");
        }
        await refreshAccountListingCounts();
        setNotice(warnings.length
          ? warnings.map((warning) => language === "sw" ? translateText(warning, translationPairs) : warning).join(" ")
          : "Post permanently deleted.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "The post could not be deleted.");
      }
      return;
    }

    if (kind === "seller") {
      setSellers((current) => current.filter((listing) => listing.id !== item.id));
      setMyMarketProduce((current) => current.filter((listing) => listing.id !== item.id));
    } else {
      setBuyers((current) => current.filter((request) => request.id !== item.id));
      setMyWantedProduce((current) => current.filter((request) => request.id !== item.id));
    }
    await refreshAccountListingCounts();
    setNotice("Post permanently deleted.");
  };
  const saveBuyerRequestDetails = async (event: FormEvent<HTMLFormElement>, item: AccountWantedProduce) => {
    event.preventDefault();
    if (!item.can_manage) {
      setNotice(item.manage_block_reason ?? "This request cannot be changed while it is involved in a purchase.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const produce = String(form.get("produce") ?? "").trim();
    const weight = String(form.get("weight") ?? "").trim();
    const unit = form.get("unit");
    const numericWeight = Number(weight);
    const normalizedWeight = Number.isFinite(numericWeight) && numericWeight > 0 && isWeightUnit(unit)
      ? normalizeWeight(numericWeight, unit)
      : null;
    const savedWeight = normalizedWeight ? String(normalizedWeight.value) : weight;
    const savedUnit = normalizedWeight?.unit ?? (isWeightUnit(unit) ? unit : "kg");
    const color = String(form.get("color") ?? "").trim();
    const shape = String(form.get("shape") ?? "").trim();
    const quality = String(form.get("quality") ?? "").trim() || "Not specified";
    const offer = Number(form.get("offer"));
    const currencyValue = form.get("currency");
    const currency: Currency | null = currencyValue === "TZS" || currencyValue === "USD" ? currencyValue : null;
    const location = String(form.get("location") ?? "").trim();
    if (!produce || produce.length > 120 || !weight || weight.length > 80 || !isWeightUnit(unit) ||
      color.length > 100 || shape.length > 200 || quality.length > 200 || !Number.isFinite(offer) ||
      offer <= 0 || offer > 999999999999.99 || !currency ||
      (currency === "USD" && (!currencySettingsLoaded || (!usdEnabled && item.currency !== "USD"))) ||
      !location || location.length > 200) {
      setNotice(currency === "USD" && (!currencySettingsLoaded || (!usdEnabled && item.currency !== "USD"))
        ? "USD is disabled. Select TSh to update this request."
        : "Enter valid request details, quantity, offer, currency, and location.");
      return;
    }
    if (!isSupabaseConfigured) {
      setMyWantedProduce((current) => current.map((request) => request.id === item.id
        ? { ...request, produce, weight: savedWeight, unit: savedUnit, color, shape, quality, offer: String(offer), currency, location }
        : request));
      setBuyers((current) => current.map((request) => request.id === item.id
        ? { ...request, produce, weight: savedWeight, unit: savedUnit, color, shape, quality, offer: String(offer), currency, location }
        : request));
      setEditingBuyerRequestId(null);
      setNotice("Buyer request updated.");
      return;
    }
    if (role !== "user") {
      setNotice("Sign in as the account that owns this request to edit it.");
      return;
    }

    await withProgress(marketPostActionKey("buyer", item.id, "save"), async () => {
      try {
        const response = await fetchWithWebsiteSession("/api/website-submissions", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "buyer",
            id: item.id,
            action: "update_details",
            produce_name: produce,
            weight: savedWeight,
            unit: savedUnit,
            color,
            shape,
            quality,
            offer,
            currency,
            location,
          }),
        });
        const result = await response.json();
        if (!response.ok) {
          setNotice(result.error ?? "The buyer request could not be updated.");
          return;
        }
        const updatedPost: unknown = result.post;
        if (typeof updatedPost !== "object" || updatedPost === null || Array.isArray(updatedPost)) {
          setNotice("The request was updated, but its details could not be displayed.");
          return;
        }
        const updated = updatedPost as Record<string, unknown>;
        const updatedOffer = Number(updated.offer);
        const updatedUnit = isWeightUnit(updated.unit) ? updated.unit : null;
        const updatedCurrency: Currency | null = updated.currency === "TZS" || updated.currency === "USD" ? updated.currency : null;
        if (Number(updated.id) !== item.id || typeof updated.produce_name !== "string" ||
          typeof updated.weight !== "string" || !updatedUnit ||
          typeof updated.color !== "string" || typeof updated.shape !== "string" ||
          typeof updated.quality !== "string" || !Number.isFinite(updatedOffer) ||
          !updatedCurrency || typeof updated.location !== "string") {
          setNotice("The request was updated, but its details could not be displayed.");
          return;
        }
        const savedRequest = {
          produce: updated.produce_name,
          weight: updated.weight,
          unit: updatedUnit,
          color: updated.color,
          shape: updated.shape,
          quality: updated.quality,
          offer: String(updatedOffer),
          currency: updatedCurrency,
          location: updated.location,
        };
        setMyWantedProduce((current) => current.map((request) => request.id === item.id
          ? { ...request, ...savedRequest }
          : request));
        setBuyers((current) => current.map((request) => request.id === item.id
          ? { ...request, ...savedRequest }
          : request));
        setEditingBuyerRequestId(null);
        let refreshFailed = false;
        try {
          await refreshRemoteListings();
        } catch {
          refreshFailed = true;
        }
        await refreshAccountListingCounts();
        setNotice(refreshFailed
          ? "Buyer request updated, but marketplace listings could not be refreshed."
          : "Buyer request updated.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "The buyer request could not be updated.");
      }
    });
  };
  const editMarketPost = async (
    kind: "seller" | "buyer",
    item: AccountMarketListing | AccountWantedProduce,
  ) => {
    if (!item.can_manage) {
      setNotice(item.manage_block_reason ?? "This post cannot be changed while it is involved in a purchase.");
      return;
    }
    if (kind === "seller") {
      if ("offer" in item) {
        setNotice("The selected post type is invalid.");
        return;
      }
      setEditingMarketPriceUnit(isWeightUnit(item.unit) ? item.unit : "kg");
      setEditingMarketListingUnit(isWeightUnit(item.unit) ? item.unit : "kg");
      openMarketPhotoEditor(item);
      setEditingMarketPost(item);
      setDialog("seller-market-edit");
      return;
    }
    if (!("offer" in item)) {
      setNotice("The selected post type is invalid.");
      return;
    }
    setEditingBuyerRequestId(item.id);
  };
  const saveMarketListing = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const listing = editingMarketPost;
    if (!listing) return;
    if (!listing.can_manage) {
      setNotice(listing.manage_block_reason ?? "This listing cannot be changed while it is involved in a purchase.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const produce = String(form.get("produce_name") ?? "").trim();
    const totalWeightInput = Number(form.get("weight"));
    const minimumPurchaseInput = Number(form.get("minimum_purchase_weight"));
    const unit = form.get("unit");
    const minimumPurchaseUnit = form.get("minimum_purchase_unit");
    const estimatedDeliveryDaysValue = form.get("estimated_delivery_days") || "1";
    if (estimatedDeliveryDaysValue !== "1" && estimatedDeliveryDaysValue !== "2" && estimatedDeliveryDaysValue !== "3") {
      setNotice("Select a dispatch time of 1, 2, or 3 calendar days.");
      return;
    }
    const estimatedDeliveryDays = Number(estimatedDeliveryDaysValue) as EstimatedDeliveryDays;
    const price = Number(form.get("price"));
    const priceUnit = form.get("price_unit");
    const currencyValue = form.get("currency");
    const currency = currencyValue === "TZS" || currencyValue === "USD" ? currencyValue : null;
    const color = String(form.get("color") ?? "").trim();
    const comment = String(form.get("comment") ?? "").trim();
    const otherDetails = String(form.get("other_details") ?? "").trim();
    const country = String(form.get("country") ?? "").trim();
    const region = String(form.get("region") ?? "").trim();
    const district = String(form.get("district") ?? "").trim();
    const street = String(form.get("street") ?? "").trim();
    if (!isWeightUnit(unit) || !isWeightUnit(minimumPurchaseUnit) || !isWeightUnit(priceUnit)) {
      setNotice("Select valid units for the listing, minimum purchase, and price.");
      return;
    }
    if (!currency) {
      setNotice("Select a valid currency for the price.");
      return;
    }
    const selectedCurrency: Currency = currency;
    if (selectedCurrency === "USD" && (!currencySettingsLoaded || !usdEnabled)) {
      if (listing.currency !== "USD" || !currencySettingsLoaded) {
        setNotice("USD is disabled. Select TSh to update this listing.");
        return;
      }
    }
    const normalizedStock = normalizeWeight(totalWeightInput, unit);
    const normalizedMinimumPurchase = normalizeWeight(minimumPurchaseInput, minimumPurchaseUnit);
    const minimumPurchaseInStockUnit = convertWeight(normalizedMinimumPurchase.value, normalizedMinimumPurchase.unit, normalizedStock.unit);
    const normalizedPrice = convertWeightUnitPrice(price, priceUnit, normalizedStock.unit);
    if (!produce || produce.length > 120 || !Number.isFinite(normalizedStock.value) || normalizedStock.value <= 0 ||
      normalizedStock.value > 999999999999.99 || !Number.isFinite(normalizedMinimumPurchase.value) ||
      normalizedMinimumPurchase.value <= 0 || minimumPurchaseInStockUnit > normalizedStock.value ||
      !Number.isFinite(normalizedPrice) || normalizedPrice <= 0 || normalizedPrice > 999999999999.99 ||
      color.length > 60 || comment.length > 100 || /[\r\n]/.test(comment) || otherDetails.length > 500 ||
      !country || country.length > 100 || !region || region.length > 100 ||
      !district || district.length > 100 || !street || street.length > 300) {
      setNotice("Enter valid product details, stock, price, and complete location details.");
      return;
    }
    const draft = marketPhotoDraft;
    if (!draft || draft.listingId !== listing.id) {
      setNotice("The listing photo editor is not ready. Close and reopen the listing editor.");
      return;
    }

    const roundedPrice = Number(normalizedPrice.toFixed(selectedCurrency === "TZS" ? 0 : 2));
    const feeRate = listing.platform_fee_rate ?? 0;
    const platformFeeAmount = Number((roundedPrice * feeRate).toFixed(selectedCurrency === "TZS" ? 0 : 2));
    const marketPrice = roundedPrice + platformFeeAmount;
    if (!isSupabaseConfigured) {
      const retainedGalleryUrls = draft.galleryPaths.map((path) => {
        const index = draft.galleryPaths.indexOf(path);
        return draft.galleryUrls[index] ?? "";
      }).filter(Boolean);
      const updatedListing = {
        produce,
        color,
        comment,
        other_details: otherDetails,
        weight: String(normalizedStock.value),
        available_weight: String(normalizedStock.value),
        minimum_purchase_weight: String(normalizedMinimumPurchase.value),
        minimum_purchase_unit: normalizedMinimumPurchase.unit,
        estimated_delivery_days: estimatedDeliveryDays,
        unit: normalizedStock.unit,
        seller_price: String(roundedPrice),
        platform_fee_amount: String(platformFeeAmount),
        price: String(marketPrice),
        currency: selectedCurrency,
        country,
        region,
        district,
        street,
        location: [district, region, country].join(", "),
        image: draft.primaryImageData || listing.image,
        image_gallery_paths: draft.galleryPaths,
        image_gallery: [...retainedGalleryUrls, ...draft.galleryImageData],
      };
      setMyMarketProduce((current) => current.map((item) => item.id === listing.id ? { ...item, ...updatedListing } : item));
      setSellers((current) => current.map((item) => item.id === listing.id ? { ...item, ...updatedListing } : item));
      setLastUpdated(new Date());
      setEditingMarketPost(null);
      setMarketPhotoDraft(null);
      setDialog(null);
      setNotice("Listing updated.");
      return;
    }
    if (role !== "user") {
      setNotice("Sign in as the account that owns this listing to edit it.");
      return;
    }

    await withProgress(marketPostActionKey("seller", listing.id, "save"), async () => {
      try {
        const response = await fetchWithWebsiteSession("/api/website-submissions", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "seller",
            id: listing.id,
            action: "update_listing",
            produce_name: produce,
            weight: normalizedStock.value,
            minimum_purchase_weight: normalizedMinimumPurchase.value,
            minimum_purchase_unit: normalizedMinimumPurchase.unit,
            estimated_delivery_days: estimatedDeliveryDays,
            unit: normalizedStock.unit,
            color,
            comment,
            other_details: otherDetails,
            price: normalizedPrice,
            currency: selectedCurrency,
            country,
            region,
            district,
            street,
            primaryImageData: draft.primaryImageData || null,
            retainedGalleryPaths: draft.galleryPaths,
            galleryImageData: draft.galleryImageData,
          }),
        });
        const result = await readApiObject(response, "Listing update");
        if (!response.ok || result.updated !== true) {
          setNotice(getApiError(result, "The listing could not be updated."));
          return;
        }
        setEditingMarketPost(null);
        setMarketPhotoDraft(null);
        setDialog(null);
        let refreshFailed = false;
        try {
          await Promise.all([
            refreshRemoteListings(),
            openAccountMarket("my-market-produce", true),
          ]);
        } catch {
          refreshFailed = true;
        }
        await refreshAccountListingCounts();
        setNotice([
          typeof result.warning === "string" ? result.warning : "",
          refreshFailed ? "The listing was updated, but marketplace listings could not be refreshed." : "",
        ].filter(Boolean).join(" ") || "Listing updated.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "The listing could not be updated.");
      }
    });
  };
  const openMarketPhotoEditor = (item: AccountMarketListing) => {
    if (!item.can_manage) {
      setNotice(item.manage_block_reason ?? "This listing cannot be changed while it is involved in a purchase.");
      return;
    }
    setMarketPhotoDraft({
      listingId: item.id,
      primaryImageData: "",
      galleryPaths: [...(item.image_gallery_paths ?? [])],
      galleryUrls: [...(item.image_gallery ?? [])],
      galleryImageData: [],
    });
  };
  const chooseMarketPrimaryPhoto = async (item: AccountMarketListing, file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setNotice("Choose a primary photo under 5 MB.");
      return;
    }
    await withProgress(`market-photo-process-${item.id}`, async () => {
      try {
        const imageData = await storeProducePhoto(file);
        setMarketPhotoDraft((current) => current?.listingId === item.id
          ? { ...current, primaryImageData: imageData }
          : current);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "The primary photo could not be processed.");
      }
    });
  };
  const addMarketGalleryPhotos = async (item: AccountMarketListing, files: File[]) => {
    if (!files.length) return;
    const remaining = 2 - (marketPhotoDraft?.listingId === item.id
      ? marketPhotoDraft.galleryPaths.length + marketPhotoDraft.galleryImageData.length
      : 0);
    if (files.length > remaining) {
      setNotice(`Choose no more than ${Math.max(remaining, 0)} additional photo${remaining === 1 ? "" : "s"}.`);
      return;
    }
    if (files.some((file) => file.size > 5 * 1024 * 1024)) {
      setNotice("Choose additional photos under 5 MB each.");
      return;
    }
    await withProgress(`market-photo-process-${item.id}`, async () => {
      try {
        const imageData = await Promise.all(files.map(storeProducePhoto));
        setMarketPhotoDraft((current) => current?.listingId === item.id
          ? { ...current, galleryImageData: [...current.galleryImageData, ...imageData] }
          : current);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "An additional photo could not be processed.");
      }
    });
  };
  const renderMarketListingPhotoEditor = (item: AccountMarketListing) => {
    const draft = marketPhotoDraft;
    if (!draft || draft.listingId !== item.id) return null;
    return <div className="account-market-photo-editor">
      <strong>Primary photo</strong>
      <div className="account-market-photo-primary">
        <div className="account-market-image">
          {(draft.primaryImageData || item.image)
            ? <Image src={draft.primaryImageData || item.image} alt={`${item.produce} primary photo preview`} fill sizes="88px" unoptimized />
            : <span>Photo unavailable</span>}
        </div>
        <label className="button button-outline account-market-photo-upload">Replace primary photo
          <input type="file" accept="image/png,image/jpeg" onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            void chooseMarketPrimaryPhoto(item, file);
          }} />
        </label>
      </div>
      <strong>Additional photos ({draft.galleryPaths.length + draft.galleryImageData.length}/2)</strong>
      <div className="seller-gallery-thumbnails account-market-photo-thumbnails">
        {draft.galleryPaths.map((path, index) => <div className="seller-gallery-thumbnail" key={path}>
          {draft.galleryUrls[index] && <Image src={draft.galleryUrls[index]} alt={`${item.produce}, additional photo ${index + 1}`} fill sizes="70px" unoptimized />}
          <button type="button" aria-label={`Remove additional photo ${index + 1}`} onClick={() => setMarketPhotoDraft((current) => current?.listingId === item.id
            ? { ...current, galleryPaths: current.galleryPaths.filter((_, currentIndex) => currentIndex !== index), galleryUrls: current.galleryUrls.filter((_, currentIndex) => currentIndex !== index) }
            : current)}><X size={13} /></button>
        </div>)}
        {draft.galleryImageData.map((imageData, index) => <div className="seller-gallery-thumbnail" key={`new-${index}`}>
          <Image src={imageData} alt={`${item.produce}, new additional photo ${index + 1}`} fill sizes="70px" unoptimized />
          <button type="button" aria-label={`Remove new additional photo ${index + 1}`} onClick={() => setMarketPhotoDraft((current) => current?.listingId === item.id
            ? { ...current, galleryImageData: current.galleryImageData.filter((_, currentIndex) => currentIndex !== index) }
            : current)}><X size={13} /></button>
        </div>)}
      </div>
      {draft.galleryPaths.length + draft.galleryImageData.length < 2 && <label className="button button-outline account-market-photo-upload">Add additional photos
        <input type="file" accept="image/png,image/jpeg" multiple onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          void addMarketGalleryPhotos(item, files);
        }} />
      </label>}
      <small>Photo changes save together with the rest of the listing.</small>
    </div>;
  };
  const editSubmission = async (kind: "seller" | "buyer", item: Seller | Buyer) => {
    await withProgress(`submission-edit-${kind}-${item.id}`, async () => {
      let currentItem = item;
      if (isSupabaseConfigured && role === "user") {
        try {
          const listings = await refreshRemoteListings(true);
          const latestItem = (kind === "seller" ? listings.sellers : listings.buyers).find((submission) => submission.id === item.id);
          if (!latestItem || latestItem.status === "approved") {
            setNotice("This submission is no longer available to edit.");
            return;
          }
          if (latestItem.status === "pending") {
            setNotice("This submission is still waiting for review and cannot be edited yet.");
            return;
          }
          currentItem = latestItem;
        } catch {
          setNotice("Could not load the latest submission. Please try again.");
          return;
        }
      }
      setSellerImageFileName("");
      setSellerImagePreview(null);
      setSellerGalleryPreviewUrls([]);
      if (kind === "seller") {
        const stockUnit = (currentItem as Seller).unit;
        setSellerStockUnit(isWeightUnit(stockUnit) ? stockUnit : "kg");
        setSellerPriceUnit(isWeightUnit(stockUnit) ? stockUnit : "kg");
      }
      setSellerGalleryPaths(kind === "seller" ? (currentItem as Seller).image_gallery_paths ?? [] : []);
      setSellerGalleryUrls(kind === "seller" ? (currentItem as Seller).image_gallery ?? [] : []);
      if (kind === "buyer") {
        setBuyerContactSource("manual");
        buyerManualContact.current = null;
      }
      setEditingSubmission(kind === "seller" ? { kind, item: currentItem as Seller } : { kind, item: currentItem as Buyer });
      setDialog(kind === "seller" ? "sell" : "buy");
    });
  };
  const mySellers = sellers.filter((item) => item.user_id === userId && item.status !== "approved");
  const myBuyers = buyers.filter((item) => item.user_id === userId && item.status !== "approved");
  const userAccountPageSize = 10;
  const accountSubmissionEntries = [
    ...mySellers.map((item) => ({ kind: "seller" as const, item })),
    ...myBuyers.map((item) => ({ kind: "buyer" as const, item })),
  ];
  const filteredAccountSubmissions = accountSubmissionEntries.filter(({ kind, item }) => {
    const matchesStatus = userAccountListFilter === "all" || item.status === userAccountListFilter;
    const matchesSearch = !userAccountListSearch.trim() ||
      `${item.produce} ${kind} ${item.status}`.toLocaleLowerCase().includes(userAccountListSearch.trim().toLocaleLowerCase());
    return matchesStatus && matchesSearch;
  });
  const filteredMarketProduce = myMarketProduce.filter((item) =>
    !userAccountListSearch.trim() || `${item.produce} ${item.location}`.toLocaleLowerCase().includes(userAccountListSearch.trim().toLocaleLowerCase()));
  const filteredWantedProduce = myWantedProduce.filter((item) =>
    !userAccountListSearch.trim() || `${item.produce} ${item.location} ${item.color} ${item.shape} ${item.quality}`.toLocaleLowerCase().includes(userAccountListSearch.trim().toLocaleLowerCase()));
  const activeUserAccountList = dialog === "submissions" ? filteredAccountSubmissions
    : dialog === "my-market-produce" ? filteredMarketProduce
      : dialog === "my-wanted-produce" ? filteredWantedProduce : [];
  const userAccountPageCount = Math.max(1, Math.ceil(activeUserAccountList.length / userAccountPageSize));
  const activeUserAccountPage = Math.min(userAccountListPage, userAccountPageCount);
  const userAccountListStart = (activeUserAccountPage - 1) * userAccountPageSize;
  const visibleAccountSubmissions = filteredAccountSubmissions.slice(userAccountListStart, userAccountListStart + userAccountPageSize);
  const visibleMarketProduce = filteredMarketProduce.slice(userAccountListStart, userAccountListStart + userAccountPageSize);
  const visibleWantedProduce = filteredWantedProduce.slice(userAccountListStart, userAccountListStart + userAccountPageSize);
  useLayoutEffect(() => {
    if (dialog === "submissions" && submissionsListRef.current) {
      submissionsListRef.current.scrollTop = accountListScroll.current.submissions;
    }
  }, [dialog, mySellers, myBuyers, userAccountListPage]);
  useLayoutEffect(() => {
    if (dialog === "my-market-produce" && marketListRef.current) {
      marketListRef.current.scrollTop = accountListScroll.current.market;
    }
  }, [dialog, myMarketProduce, userAccountListPage]);
  useLayoutEffect(() => {
    if (dialog === "my-wanted-produce" && wantedListRef.current) {
      wantedListRef.current.scrollTop = accountListScroll.current.wanted;
    }
  }, [dialog, myWantedProduce, userAccountListPage]);
  const pendingSellers = role === "admin" || staffPermissions.includes("seller_submission_reviews")
    ? sellers.filter((item) => item.status === "pending")
    : [];
  const pendingBuyers = role === "admin" || staffPermissions.includes("buyer_submission_reviews")
    ? buyers.filter((item) => item.status === "pending")
    : [];

  const openAccountCreation = () => {
    if (accountCreationDisabled) {
      setNotice("Account creation is suspended for now. Please try again later.");
      return;
    }
    setTermsAccepted(false);
    setPrivacySecurityAccepted(false);
    setRegistrationAccountType(null);
    setDialog("create");
  };

  const createAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (accountCreationDisabled) {
      setNotice("Account creation is suspended for now. Please try again later.");
      return;
    }
    const formElement = event.currentTarget;
    const accountType = registrationAccountType;
    if (!accountType) {
      setNotice("Choose an account type before continuing.");
      return;
    }
    if (!termsAccepted || !privacySecurityAccepted) {
      setNotice("Accept the Terms and Conditions and Privacy and Security Policy before creating an account.");
      return;
    }
    await withProgress("account-create", async () => {
      const form = new FormData(formElement);
      if (isSupabaseConfigured) {
        const accountDetails = accountType === "company"
          ? {
            companyName: form.get("companyName"),
            companyRegistrationNumber: form.get("companyRegistrationNumber"),
            companyRepresentativeName: form.get("companyRepresentativeName"),
          }
          : {
            firstName: form.get("firstName"), surname: form.get("surname"),
            middleName: form.get("middleName"), sex: form.get("sex"),
            nin: form.get("nin"),
          };
        const response = await fetch("/api/auth/website-account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountType, ...accountDetails,
            email: form.get("email"), phone: form.get("phone"), password: form.get("password"),
            preferredLanguage: language,
            country: form.get("deliveryCountry"), region: form.get("deliveryRegion"),
            district: form.get("deliveryDistrict"), address: form.get("deliveryAddress"),
            termsAccepted: form.get("acceptTerms") === "on",
            privacySecurityAccepted: form.get("acceptPrivacySecurity") === "on",
          }),
        });
        const result = await response.json();
        if (!response.ok) {
          setNotice(result.error ?? "Account creation failed.");
          return;
        }
        formElement.reset();
        setTermsAccepted(false);
        setPrivacySecurityAccepted(false);
        setDialog("signin");
        setNotice(`Account created. Your username has been sent to ${result.email}. Sign in to continue.`);
        return;
      }
      setNotice("Account creation is unavailable until the account service is connected.");
    });
  };
  const completeWebsiteAccountDetails = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const nin = String(form.get("nin") ?? "").trim();
    if (websiteNinRequired && !isTanzaniaNinFormat(nin)) {
      setNotice("Enter your 20-digit Tanzania NIDA NIN.");
      return;
    }
    await withProgress("website-account-details-save", async () => {
      try {
        const response = await fetchWithWebsiteSession("/api/auth/website-account/profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            middleName: form.get("middleName"),
            sex: form.get("sex"),
            ...(websiteNinRequired ? { nin } : {}),
          }),
        });
        const result = await response.json();
        if (!response.ok || result.saved !== true) {
          throw new Error(result.error ?? "Could not save your account details.");
        }
        setWebsiteAccountDetailsRequired(false);
        setWebsitePersonalDetailsRequired(false);
        setWebsiteNinRequired(false);
        setRole("user");
        setNotice("Your account details are saved. Your account is ready.");
        const shouldOpenOrders = returnToOrdersAfterSignIn.current;
        returnToOrdersAfterSignIn.current = false;
        setDialog(shouldOpenOrders ? "commerce" : null);
        try {
          await Promise.all([refreshCertificates(), refreshRemoteListings(true)]);
        } catch (error) {
          setNotice(error instanceof Error ? `Account details were saved, but account data could not be refreshed: ${error.message}` : "Account details were saved, but account data could not be refreshed.");
        }
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save your account details.");
      }
    });
  };
  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    await withProgress("account-signin", async () => {
      const form = new FormData(formElement);
      const username = String(form.get("username") ?? "").trim();
      const password = String(form.get("password") ?? "");
      if (username.includes("@")) {
        setNotice("Sign in with your username. Email addresses cannot be used to sign in.");
        return;
      }
      let signedInRole: "user" | "admin" | "staff" = "user";
      if (isSupabaseConfigured) {
        try {
          let websiteAccount: { id: string; username: string; displayName: string; accountType: WebsiteAccountType; accessToken: string; ninRequired: boolean; personalDetailsRequired: boolean; accountDetailsRequired: boolean } | null = null;
          if (normalizeWebsiteAccountUsername(username)) {
            const websiteResponse = await fetch("/api/auth/website-login", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ username, password }),
            });
            if (websiteResponse.ok) {
              const websiteResult = await readApiObject(websiteResponse, "Website sign-in");
              const accountType = parseWebsiteAccountType(websiteResult.accountType);
              if (typeof websiteResult.id !== "string" || typeof websiteResult.username !== "string"
                || typeof websiteResult.displayName !== "string" || typeof websiteResult.accessToken !== "string"
                || typeof websiteResult.ninRequired !== "boolean" || typeof websiteResult.personalDetailsRequired !== "boolean"
                || typeof websiteResult.accountDetailsRequired !== "boolean" || !accountType) {
                throw new Error("Website sign-in returned an invalid response.");
              }
              websiteAccount = {
                id: websiteResult.id,
                username: websiteResult.username,
                displayName: websiteResult.displayName,
                accountType,
                accessToken: websiteResult.accessToken,
                ninRequired: websiteResult.ninRequired,
                personalDetailsRequired: websiteResult.personalDetailsRequired,
                accountDetailsRequired: websiteResult.accountDetailsRequired,
              };
            }
          }
          if (websiteAccount) {
            staffAccessCache.current = null;
            setWebsiteSessionToken(websiteAccount.accessToken);
            setUser(websiteAccount.username);
            setDisplayName(websiteAccount.displayName);
            setUserId(websiteAccount.id);
            setWebsiteAccountType(parseWebsiteAccountType(websiteAccount.accountType));
            setWebsiteAccountDetailsRequired(websiteAccount.accountDetailsRequired);
            setWebsitePersonalDetailsRequired(websiteAccount.personalDetailsRequired);
            setWebsiteNinRequired(websiteAccount.ninRequired);
            setRole(websiteAccount.accountDetailsRequired ? null : "user");
            setStaffAccessStatus("idle");
            setStaffPermissions([]);
            setStaffRoles([]);
            formElement.reset();
            if (websiteAccount.accountDetailsRequired) {
              setDialog("account-details-required");
              setNotice("Complete your account details to continue.");
              return;
            }
            setNotice("Signed in successfully.");
            const shouldOpenOrders = returnToOrdersAfterSignIn.current;
            returnToOrdersAfterSignIn.current = false;
            setDialog(shouldOpenOrders ? "commerce" : null);
            const signedInToken = websiteAccount.accessToken;
            void Promise.allSettled([
              refreshCertificates(signedInToken),
              refreshRemoteListings(true, false, signedInToken),
            ]).then((results) => {
              if (getWebsiteSessionToken() !== signedInToken) return;
              const errors = results.flatMap((result) => result.status === "rejected"
                ? [result.reason instanceof Error ? result.reason.message : "Account data could not be refreshed."]
                : []);
              if (errors.length) setNotice(`Signed in, but some account data could not be loaded: ${errors.join(" ")}`);
            });
            return;
          }
          const response = await fetch("/api/auth/username-login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password }),
          });
          const result = await readApiObject(response, "Username sign-in");
          if (!response.ok) throw new Error(getApiError(result, "Username or password is incorrect."));
          if (typeof result.accessToken !== "string" || typeof result.refreshToken !== "string") {
            throw new Error("Username sign-in returned an invalid response.");
          }
          const supabase = getSupabaseBrowserClient();
          const { data, error } = await supabase.auth.setSession({ access_token: result.accessToken, refresh_token: result.refreshToken });
          if (error || !data.session) throw error ?? new Error("Sign-in failed.");
          const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("id, username, display_name, role")
            .eq("id", data.session.user.id)
            .single();
          if (profileError) throw profileError;
          setUser(profile.username);
          setDisplayName(profile.display_name ?? profile.username);
          setUserId(profile.id);
          if (profile.role !== "admin" && profile.role !== "staff") throw new Error("Username or password is incorrect.");
          signedInRole = profile.role;
          setRole(signedInRole);
          if (signedInRole === "admin") {
            setStaffAccessStatus("idle");
            setStaffPermissions([]);
            setStaffRoles([]);
            await refreshRemoteListings();
          } else {
            setStaffAccessStatus("loading");
            const accessResponse = await fetch("/api/staff/access", {
              headers: { Authorization: `Bearer ${result.accessToken}` },
              cache: "no-store",
            });
            const access = await readApiObject(accessResponse, "Staff access");
            if (!accessResponse.ok) throw new Error(getApiError(access, "Could not load staff access."));
            const assignedPermissions = access.permissions as StaffPermission[];
            const assignedRoles = parseStaffRoleDetails(access.roleDetails);
            const fullName = typeof access.fullName === "string" && access.fullName ? access.fullName : null;
            staffAccessCache.current = { userId: profile.id, permissions: assignedPermissions, roles: assignedRoles, fullName };
            setStaffPermissions(assignedPermissions);
            setStaffRoles(assignedRoles);
            if (fullName) setDisplayName(fullName);
            setActiveAdminPanel((current) => current ?? defaultStaffPanel(assignedPermissions));
            setStaffAccessStatus("loaded");
          }
        } catch (error) {
          if (signedInRole === "staff") setStaffAccessStatus("error");
          setNotice(error instanceof Error ? error.message : "Sign-in failed.");
          return;
        }
        setNotice(signedInRole === "admin" ? "Signed in to the admin account." : signedInRole === "staff" ? "Signed in to the staff account." : `Signed in as ${username}.`);
      } else {
        setUser(username);
        setDisplayName(username);
        setUserId(username);
        setRole("user");
        setStaffAccessStatus("idle");
        setStaffPermissions([]);
        setStaffRoles([]);
        setNotice(`Local demo session started as ${username}.`);
      }
      formElement.reset();
      const shouldOpenOrders = signedInRole === "user" && returnToOrdersAfterSignIn.current;
      returnToOrdersAfterSignIn.current = false;
      setDialog(shouldOpenOrders ? "commerce" : null);
    });
  };
  const requestPasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    await withProgress("password-reset-request", async () => {
      try {
        const form = new FormData(formElement);
        const response = await fetch("/api/auth/website-password-reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: form.get("username"), email: form.get("email") }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not request a password reset.");
        formElement.reset();
        setDialog("signin");
        setNotice(result.message);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not request a password reset.");
      }
    });
  };
  const signOut = async () => {
    if (isSupabaseConfigured) {
      if (role === "admin" || role === "staff") await getSupabaseBrowserClient().auth.signOut({ scope: "local" });
    }
    clearWebsiteSessionToken();
    setUser("");
    setDisplayName("");
    setUserId("");
    setWebsiteAccountType(null);
    setRole(null);
    setWebsiteAccountDetailsRequired(false);
    setWebsitePersonalDetailsRequired(false);
    setWebsiteNinRequired(false);
    setStaffChatUnreadCount(0);
    staffAccessCache.current = null;
    setStaffAccessStatus("idle");
    setStaffPermissions([]);
    setStaffRoles([]);
    setSellerOpenOrdersCount(0);
    setBuyerOpenOrdersCount(0);
    setPrivateOffersCount(0);
    setSellingCount(0);
    setBuyingCount(0);
    setWebsiteAccountProfile(null);
    setMyProfileNin(null);
    setBuyerContactSource("manual");
    buyerManualContact.current = null;
    setCertificates({});
    setCertificateFiles({});
    setMarketPhotoDraft(null);
    setMyMarketProduce([]);
    setMyWantedProduce([]);
    setAccountMarketLoaded({ accountId: "", selling: false, buying: false });
    setAccountMarketError("");
    setDialog(null);
  };
  const addSeller = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    await withProgress("seller-submit", async () => {
    const form = new FormData(formElement);
    if (isSupabaseConfigured && role === "user" && !autoPublishSettingsLoaded) {
      setNotice(autoPublishSettingsError || "Posting settings are unavailable. Please try again later.");
      return;
    }
    const existing = editingSubmission?.kind === "seller" ? editingSubmission.item : null;
    let accountProfile = websiteAccountProfile?.id === userId ? websiteAccountProfile : null;
    if (isSupabaseConfigured && role === "user" && !accountProfile) {
      try {
        accountProfile = await loadWebsiteAccountProfile();
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not load your account details.");
        return;
      }
    }
    const file = form.get("image");
    const estimatedDeliveryDaysValue = form.get("estimated_delivery_days") || "1";
    if (estimatedDeliveryDaysValue !== "1" && estimatedDeliveryDaysValue !== "2" && estimatedDeliveryDaysValue !== "3") {
      setNotice("Select a dispatch time of 1, 2, or 3 calendar days.");
      return;
    }
    const estimatedDeliveryDays = Number(estimatedDeliveryDaysValue) as EstimatedDeliveryDays;
    const unitValue = form.get("unit");
    if (!isWeightUnit(unitValue)) {
      setNotice("Select kilograms (kg) or tons (t) for the product weight.");
      return;
    }
    const minimumPurchaseUnit = form.get("minimum_purchase_unit");
    const priceUnit = form.get("price_unit");
    if (!isWeightUnit(minimumPurchaseUnit) || !isWeightUnit(priceUnit)) {
      setNotice("Select valid units for the minimum purchase and price.");
      return;
    }
    const stockWeightInput = Number(form.get("weight"));
    const minimumPurchaseInput = Number(form.get("minimum_purchase_weight"));
    const normalizedStock = normalizeWeight(stockWeightInput, unitValue);
    const normalizedMinimumPurchase = normalizeWeight(minimumPurchaseInput, minimumPurchaseUnit);
    const minimumPurchaseInStockUnit = convertWeight(normalizedMinimumPurchase.value, normalizedMinimumPurchase.unit, normalizedStock.unit);
    if (!Number.isFinite(normalizedStock.value) || normalizedStock.value <= 0 ||
      !Number.isFinite(minimumPurchaseInput) || minimumPurchaseInput <= 0 ||
      !Number.isFinite(normalizedMinimumPurchase.value) || normalizedMinimumPurchase.value <= 0 ||
      minimumPurchaseInStockUnit > normalizedStock.value) {
      setNotice("Enter a minimum purchase greater than zero and no larger than the available stock.");
      return;
    }
    const priceInput = Number(form.get("price"));
    const sellerPrice = convertWeightUnitPrice(priceInput, priceUnit, normalizedStock.unit);
    const currency = form.get("currency") as Currency;
    if (!Number.isFinite(priceInput) || priceInput <= 0 || !Number.isFinite(sellerPrice) || sellerPrice <= 0 ||
      !["TZS", "USD"].includes(currency) || (currency === "USD" && (!currencySettingsLoaded || !usdEnabled))) {
      if (currency === "USD" && (!currencySettingsLoaded || !usdEnabled)) {
        setNotice("USD is disabled. Select TSh to submit this listing.");
        return;
      }
      setNotice("Enter a valid seller price and currency.");
      return;
    }
    let image = existing?.image ?? "";
    let imagePath = existing?.image_path ?? null;
    let imageData = "";
    const galleryFiles = form.getAll("galleryImages").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    const replaceSavedGallery = galleryFiles.length > 0 && sellerGallerySavedCount > 0;
    const retainedGalleryPaths = replaceSavedGallery ? [] : sellerGalleryPaths;
    if (retainedGalleryPaths.length + galleryFiles.length > 2) {
      setNotice("A listing can have no more than two additional photos.");
      return;
    }
    let galleryImageData: string[];
    try {
      galleryImageData = await Promise.all(galleryFiles.map(storeProducePhoto));
    } catch {
      setNotice("An additional photo could not be processed. Please choose another PNG or JPG.");
      return;
    }
    if (file instanceof File && file.size) {
      try {
        image = await storeProducePhoto(file);
        imageData = image;
      } catch {
        setNotice("That image could not be processed. Please try another PNG or JPG.");
        return;
      }
    }
    if (isSupabaseConfigured && !existing && !listingFeeSettingsLoaded) {
      setNotice("The current produce listing fee is still loading. Please try again.");
      return;
    }
    const feeRate = existing?.platform_fee_rate ?? listingFeePercent / 100;
    const pricing = calculateListingPrice(sellerPrice, currency, feeRate);
    const sellerName = accountProfile
      ? accountProfile.account_type === "company" ? accountProfile.company_name ?? accountProfile.display_name : accountProfile.display_name
      : existing?.seller ?? displayName ?? user;
    const country = accountProfile?.delivery_country ?? existing?.country ?? "";
    const region = accountProfile?.delivery_region ?? existing?.region ?? "";
    const district = accountProfile?.delivery_district ?? existing?.district ?? "";
    const street = accountProfile?.delivery_address ?? existing?.street ?? "";
    const email = accountProfile?.email ?? existing?.email ?? "";
    const phone = accountProfile?.phone ?? existing?.phone ?? "";
    const listing: Seller = {
      id: existing?.id ?? Date.now(), produce: String(form.get("produce")), color: String(form.get("color") ?? "").trim(),
      comment: String(form.get("comment") ?? "").trim(), other_details: String(form.get("other_details") ?? "").trim(),
      weight: String(normalizedStock.value), available_weight: String(normalizedStock.value),
      minimum_purchase_weight: String(normalizedMinimumPurchase.value), minimum_purchase_unit: normalizedMinimumPurchase.unit, unit: normalizedStock.unit,
      estimated_delivery_days: estimatedDeliveryDays,
      seller_price: String(pricing.sellerPrice), platform_fee_rate: pricing.platformFeeRate,
      platform_fee_amount: String(pricing.platformFeeAmount), price: String(pricing.marketPrice),
      currency, seller: sellerName,
      location: [street, district, region, country].filter(Boolean).join(", "),
      country, region, district, street, email, phone, image, image_path: null,
      image_gallery_paths: retainedGalleryPaths,
      image_gallery: [...(replaceSavedGallery ? [] : sellerGalleryUrls), ...galleryImageData],
      accent: "#448363",
      user_id: userId, status: "pending", review_message: null,
    };
    if (isSupabaseConfigured && role === "user") {
      if (!userId) { setNotice("Sign in again before submitting this listing."); return; }
      const submission = new FormData();
      submission.set("kind", "seller");
      if (existing?.id) submission.set("id", String(existing.id));
      submission.set("imageData", imageData);
      submission.set("imageGalleryData", JSON.stringify(galleryImageData));
      submission.set("values", JSON.stringify({
        produce_name: listing.produce, color: listing.color, comment: listing.comment, other_details: listing.other_details,
        weight: listing.weight, available_weight: listing.weight,
        minimum_purchase_weight: listing.minimum_purchase_weight,
        minimum_purchase_unit: listing.minimum_purchase_unit,
        estimated_delivery_days: listing.estimated_delivery_days,
        unit: listing.unit, price: listing.seller_price,
        currency: listing.currency,
        image_gallery_paths: retainedGalleryPaths,
      }));
      const response = await fetchWithWebsiteSession("/api/website-submissions", {
        method: "POST",
        body: submission,
      });
      const result = await response.json();
      if (!response.ok) { setNotice(result.error ?? "The listing could not be saved."); return; }
      setWebsiteDrafts((current) => ({ ...current, seller: null }));
      void refreshRemoteListings().catch(() => setNotice("Submitted, but the listings could not be refreshed."));
      if (autoPublishSubmissions) {
        const requirements = Array.isArray(result.pendingRequirements)
          ? result.pendingRequirements.filter((requirement: unknown): requirement is string => typeof requirement === "string")
          : [];
        setNotice(result.status === "approved"
          ? "Seller listing published. It will be visible during marketplace hours."
          : `Listing saved. It will publish automatically once ${requirements.length ? `these requirements are met: ${requirements.join(", ")}` : "all account requirements are met"}.`);
      } else {
        setNotice(existing ? "Listing updated and resubmitted for admin approval." : "Seller listing submitted for admin approval.");
      }
    } else if (isSupabaseConfigured) {
      if (!userId) { setNotice("Sign in again before submitting this listing."); return; }
      const supabase = getSupabaseBrowserClient();
      const uploadedGalleryPaths: string[] = [];
      if (file instanceof File && file.size) {
        const path = `${userId}/${crypto.randomUUID()}.jpg`;
        const imageBlob = await (await fetch(image)).blob();
        const { error: uploadError } = await supabase.storage.from("produce-images").upload(path, imageBlob, { contentType: "image/jpeg" });
        if (uploadError) { setNotice(uploadError.message); return; }
        imagePath = path;
      }
      for (const galleryImage of galleryImageData) {
        const path = `${userId}/${crypto.randomUUID()}.jpg`;
        const imageBlob = await (await fetch(galleryImage)).blob();
        const { error: uploadError } = await supabase.storage.from("produce-images").upload(path, imageBlob, { contentType: "image/jpeg" });
        if (uploadError) {
          if (uploadedGalleryPaths.length) await supabase.storage.from("produce-images").remove(uploadedGalleryPaths);
          setNotice(uploadError.message);
          return;
        }
        uploadedGalleryPaths.push(path);
      }
      const imageGalleryPaths = [...retainedGalleryPaths, ...uploadedGalleryPaths];
      const values = {
        user_id: userId, produce_name: listing.produce, color: listing.color || null, comment: listing.comment || null,
        other_details: listing.other_details || null,
        listing_type: "single",
        weight: listing.weight, available_weight: listing.weight,
        minimum_purchase_weight: listing.minimum_purchase_weight,
        minimum_purchase_unit: listing.minimum_purchase_unit,
        estimated_delivery_days: listing.estimated_delivery_days,
        unit: listing.unit, smallest_package_weight: null,
        largest_package_weight: null, package_weight_unit: null,
        seller_price: listing.seller_price, platform_fee_rate: listing.platform_fee_rate,
        platform_fee_amount: listing.platform_fee_amount, price: listing.price,
        currency: listing.currency, seller_name: listing.seller,
        country: listing.country, region: listing.region, district: listing.district, street: listing.street,
        email: listing.email, phone: listing.phone, image_path: imagePath,
        image_gallery_paths: imageGalleryPaths,
        status: "pending", review_message: null, reviewed_by: null, reviewed_at: null,
      };
      const result = existing
        ? await supabase.from("listings").update(values).eq("id", existing.id).select("id").maybeSingle()
        : await supabase.from("listings").insert(values).select("id").single();
      const error = result.error;
      if (error) {
        if (uploadedGalleryPaths.length) await supabase.storage.from("produce-images").remove(uploadedGalleryPaths);
        setNotice(error.message);
        return;
      }
      if (!result.data) {
        setNotice("The listing could not be saved. Refresh your submissions and try again.");
        return;
      }
      const { data: savedListing, error: savedListingError } = await supabase.from("listings")
        .select("status")
        .eq("id", existing?.id ?? result.data.id)
        .single();
      if (savedListingError) {
        setNotice("The listing was saved, but its publishing status could not be confirmed. Refresh your submissions before trying again.");
        return;
      }
      if (existing?.image_path && existing.image_path !== imagePath) {
        await supabase.storage.from("produce-images").remove([existing.image_path]);
      }
      const removedGalleryPaths = (existing?.image_gallery_paths ?? []).filter((path) => !imageGalleryPaths.includes(path));
      if (removedGalleryPaths.length) await supabase.storage.from("produce-images").remove(removedGalleryPaths);
      listing.image_gallery_paths = imageGalleryPaths;
      void refreshRemoteListings().catch(() => setNotice("Submitted, but the listings could not be refreshed."));
      setNotice(autoPublishSubmissions
        ? savedListing.status === "approved"
          ? "Seller listing published. It will be visible during marketplace hours."
          : "Listing saved. It will publish automatically once all account requirements are met."
        : existing ? "Listing updated and resubmitted for admin approval." : "Seller listing submitted for admin approval.");
    } else {
      setSellers((current) => existing ? current.map((item) => item.id === existing.id ? listing : item) : [...current, listing]);
      setLastUpdated(new Date());
      setNotice(existing ? "Listing updated in this browser." : "Saved in this browser as pending. Connect Supabase to enable real admin review.");
    }
    invalidateAccountMarketCache("selling");
    formElement.reset();
    setSellerImageFileName("");
    setSellerImagePreview(null);
    setSellerGalleryPaths([]);
    setSellerGalleryUrls([]);
    setSellerGalleryPreviewUrls([]);
    setEditingSubmission(null);
    setDialog(null);
    });
  };
  const addBuyer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (websiteAccountType === "farmer_producer") {
      setNotice("Farmer/Producer accounts can view buyer requests and send private offers, but cannot post buying requests.");
      return;
    }
    const formElement = event.currentTarget;
    await withProgress("buyer-submit", async () => {
    const form = new FormData(formElement);
    if (isSupabaseConfigured && role === "user" && !autoPublishSettingsLoaded) {
      setNotice(autoPublishSettingsError || "Posting settings are unavailable. Please try again later.");
      return;
    }
    const existing = editingSubmission?.kind === "buyer" ? editingSubmission.item : null;
    const unitValue = form.get("unit");
    if (!isWeightUnit(unitValue)) {
      setNotice("Select kilograms (kg) or tons (t) for the request weight.");
      return;
    }
    const currency = form.get("currency") as Currency;
    if (!["TZS", "USD"].includes(currency) || (currency === "USD" && (!currencySettingsLoaded || !usdEnabled))) {
      setNotice(currency === "USD" ? "USD is disabled. Select TSh to submit this request." : "Select a valid currency before submitting this request.");
      return;
    }
    const weightInput = String(form.get("weight") ?? "").trim();
    const numericWeight = Number(weightInput);
    const normalizedWeight = Number.isFinite(numericWeight) && numericWeight > 0
      ? normalizeWeight(numericWeight, unitValue)
      : null;
    const listing: Buyer = {
      id: existing?.id ?? Date.now(), produce: String(form.get("produce")),
      weight: normalizedWeight ? String(normalizedWeight.value) : weightInput,
      unit: normalizedWeight?.unit ?? unitValue,
      color: String(form.get("color") ?? "").trim(), shape: String(form.get("shape") ?? "").trim(),
      quality: String(form.get("quality") ?? "").trim() || "Not specified",
      offer: String(form.get("offer")), currency, buyer: String(form.get("buyer")),
      location: String(form.get("location")), email: String(form.get("email")), phone: String(form.get("phone")),
      user_id: userId, status: "pending", review_message: null,
    };
    if (isSupabaseConfigured && role === "user") {
      if (!userId) { setNotice("Sign in again before submitting this request."); return; }
      const response = await fetchWithWebsiteSession("/api/website-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "buyer", id: existing?.id,
          values: {
            produce_name: listing.produce, weight: listing.weight, unit: listing.unit, color: listing.color,
            shape: listing.shape, quality: listing.quality, offer: listing.offer, currency: listing.currency,
            buyer_name: listing.buyer, location: listing.location, email: listing.email, phone: listing.phone,
          },
        }),
      });
      const result = await response.json();
      if (!response.ok) { setNotice(result.error ?? "The request could not be saved."); return; }
      setWebsiteDrafts((current) => ({ ...current, buyer: null }));
      void refreshRemoteListings().catch(() => setNotice("Submitted, but the listings could not be refreshed."));
      if (autoPublishSubmissions) {
        const requirements = Array.isArray(result.pendingRequirements)
          ? result.pendingRequirements.filter((requirement: unknown): requirement is string => typeof requirement === "string")
          : [];
        setNotice(result.status === "approved"
          ? "Buying request published. It will be visible during marketplace hours."
          : `Request saved. It will publish automatically once ${requirements.length ? `these requirements are met: ${requirements.join(", ")}` : "all account requirements are met"}.`);
      } else {
        setNotice(existing ? "Request updated and resubmitted for admin approval." : "Buying request submitted for admin approval.");
      }
    } else if (isSupabaseConfigured) {
      if (!userId) { setNotice("Sign in again before submitting this request."); return; }
      const supabase = getSupabaseBrowserClient();
      const values = {
        user_id: userId, produce_name: listing.produce, weight: listing.weight, unit: listing.unit,
        color: listing.color, shape: listing.shape, quality: listing.quality, offer: listing.offer,
        currency: listing.currency, buyer_name: listing.buyer, location: listing.location,
        email: listing.email, phone: listing.phone, status: "pending",
        review_message: null, reviewed_by: null, reviewed_at: null,
      };
      const result = existing
        ? await supabase.from("buy_requests").update(values).eq("id", existing.id).select("id").maybeSingle()
        : await supabase.from("buy_requests").insert(values).select("id").single();
      const error = result.error;
      if (error) { setNotice(error.message); return; }
      if (!result.data) {
        setNotice("The request could not be saved. Refresh your submissions and try again.");
        return;
      }
      const { data: savedRequest, error: savedRequestError } = await supabase.from("buy_requests")
        .select("status")
        .eq("id", existing?.id ?? result.data.id)
        .single();
      if (savedRequestError) {
        setNotice("The request was saved, but its publishing status could not be confirmed. Refresh your submissions before trying again.");
        return;
      }
      void refreshRemoteListings().catch(() => setNotice("Submitted, but the listings could not be refreshed."));
      setNotice(autoPublishSubmissions
        ? savedRequest.status === "approved"
          ? "Buying request published. It will be visible during marketplace hours."
          : "Request saved. It will publish automatically once all account requirements are met."
        : existing ? "Request updated and resubmitted for admin approval." : "Buying request submitted for admin approval.");
    } else {
      setBuyers((current) => existing ? current.map((item) => item.id === existing.id ? listing : item) : [listing, ...current]);
      setLastUpdated(new Date());
      setNotice("Saved in this browser as pending. Connect Supabase to enable real admin review.");
    }
    invalidateAccountMarketCache("buying");
    void refreshAccountListingCounts();
    formElement.reset();
    setEditingSubmission(null);
    setDialog(null);
    });
  };
  const editingSeller = editingSubmission?.kind === "seller" ? editingSubmission.item : null;
  const editingBuyer = editingSubmission?.kind === "buyer" ? editingSubmission.item : null;
  const buyerProfile = role === "user" && websiteAccountProfile?.id === userId ? websiteAccountProfile : null;
  const buyerProfileContact = buyerProfile ? getBuyerContactDetails(buyerProfile) : null;
  const canUseBuyerAccountDetails = Boolean(isSupabaseConfigured && role === "user" && buyerProfileContact);
  const buyerContactReadOnly = canUseBuyerAccountDetails && buyerContactSource === "account";
  const buyerContactDefaults = buyerContactSource === "account" && !editingBuyer ? buyerProfileContact : null;
  const updateBuyerContactFields = (form: HTMLFormElement, details: BuyerContactDetails) => {
    for (const [name, value] of Object.entries(details)) {
      const field = form.elements.namedItem(name);
      if (!(field instanceof HTMLInputElement)) continue;
      field.value = value;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }
  };
  const changeBuyerContactSource = (form: HTMLFormElement | null, source: "account" | "manual") => {
    if (!form) return;
    if (source === "account") {
      if (!buyerProfileContact) {
        setNotice("Your account details are unavailable. Enter your contact details manually.");
        setBuyerContactSource("manual");
        return;
      }
      if (buyerContactSource === "manual") {
        const getFieldValue = (name: keyof BuyerContactDetails) => {
          const field = form.elements.namedItem(name);
          return field instanceof HTMLInputElement ? field.value : "";
        };
        buyerManualContact.current = {
          buyer: getFieldValue("buyer"),
          location: getFieldValue("location"),
          email: getFieldValue("email"),
          phone: getFieldValue("phone"),
        };
      }
      updateBuyerContactFields(form, buyerProfileContact);
      setBuyerContactSource("account");
      return;
    }
    updateBuyerContactFields(form, buyerManualContact.current ?? { buyer: "", location: "", email: "", phone: "" });
    setBuyerContactSource("manual");
  };
  const sellerMeasureUnitOptions: [string, string][] = sellerStockUnit === "kg"
    ? [["kg", "kg"]]
    : [["kg", "kg"], ["tons", "t"]];
  const sellerMinimumUnitOptions: [string, string][] = [["kg", "Kilograms (kg)"], ["tons", "Tons (t)"]];
  const sellerImagePreviewUrl = sellerImagePreview ?? editingSeller?.image ?? websiteDrafts.seller?.image_url ?? "";
  const sellerHasPrimaryPhoto = Boolean(
    sellerImagePreviewUrl || editingSeller?.image_path || websiteDrafts.seller?.image_path,
  );
  const removeSellerGalleryImage = (index: number) => {
    const remainingPaths = sellerGalleryPaths.filter((_, currentIndex) => currentIndex !== index);
    setSellerGalleryPaths(remainingPaths);
    setSellerGalleryUrls((current) => current.filter((_, currentIndex) => currentIndex !== index));
    window.requestAnimationFrame(() => {
      const form = document.querySelector<HTMLFormElement>(".dialog-panel form.form-scroll");
      if (form?.dataset.submissionKind === "seller") void persistWebsiteDraft("seller", form, false);
    });
  };
  const showSellerGallery = (seller: Pick<Seller, "image" | "image_gallery" | "produce">, index = 0) => {
    const images = [seller.image, ...(seller.image_gallery ?? [])].filter(Boolean);
    if (images.length) setGalleryViewer({ images, produce: seller.produce, index: Math.min(Math.max(index, 0), images.length - 1) });
  };
  const selectedProduceDistribution = produceStatsView === "buyerRequests"
    ? produceStats?.buyerRequests
    : produceStats?.sellerListings;
  const produceChartSegments = selectedProduceDistribution
    ? getProduceChartSegments(selectedProduceDistribution)
    : [];
  const produceChartGradient = getProduceChartGradient(produceChartSegments);
  const isBuyerProduceStats = produceStatsView === "buyerRequests";
  const produceStatsTitle = isBuyerProduceStats ? "Most requested produce" : "Most listed produce on the market";
  const produceStatsOverlay = produceStatsView && typeof document !== "undefined"
    ? createPortal(
      <div className="produce-stats-backdrop" role="presentation" onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeProduceStats();
      }}>
        <section className="produce-stats-modal" role="dialog" aria-modal="true" aria-labelledby="produce-stats-title">
          <button ref={produceStatsCloseButton} className="produce-stats-close" type="button" aria-label="Close produce chart" onClick={closeProduceStats}><X size={20} /></button>
          <div className="dialog-kicker">{isBuyerProduceStats ? "BUYER DEMAND" : "MARKET SUPPLY"}</div>
          <h2 id="produce-stats-title">{produceStatsTitle}</h2>
          {produceStatsLoading && <p className="produce-stats-message" role="status">Loading current market data…</p>}
          {!produceStatsLoading && produceStatsError && <p className="produce-stats-message is-error" role="alert">{produceStatsError}</p>}
          {!produceStatsLoading && !produceStatsError && selectedProduceDistribution?.total === 0 && (
            <p className="produce-stats-message">There are no active {isBuyerProduceStats ? "buyer requests" : "produce listings"} right now.</p>
          )}
          {!produceStatsLoading && !produceStatsError && selectedProduceDistribution && selectedProduceDistribution.total > 0 && (
            <div className="produce-stats-chart-grid">
              <section className="produce-stats-chart-card" aria-labelledby="produce-stats-pie-title">
                <h3 id="produce-stats-pie-title">Share by produce</h3>
                <div className="produce-stats-pie-layout">
                  <div className="produce-stats-pie" style={{ background: produceChartGradient }} aria-hidden="true">
                    <div className="produce-stats-pie-center">
                      <strong>{selectedProduceDistribution.total}</strong>
                      <span>{isBuyerProduceStats ? "requests" : "listings"}</span>
                    </div>
                  </div>
                  <ul className="produce-stats-legend">
                    {produceChartSegments.map((segment) => (
                      <li key={segment.name}>
                        <span className="produce-stats-key" style={{ backgroundColor: segment.color }} aria-hidden="true" />
                        {segment.name === "Other"
                          ? <span className="produce-stats-name">Other</span>
                          : <span className="produce-stats-name" data-no-translate>{segment.name}</span>}
                        <strong>{formatProduceShare(segment.share)}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
              <section className="produce-stats-chart-card" aria-labelledby="produce-stats-bar-title">
                <h3 id="produce-stats-bar-title">{isBuyerProduceStats ? "Requests by produce" : "Listings by produce"}</h3>
                <ol className="produce-stats-bars">
                  {produceChartSegments.map((segment) => (
                    <li key={segment.name}>
                      <div className="produce-stats-bar-label">
                        {segment.name === "Other"
                          ? <span>Other</span>
                          : <span data-no-translate>{segment.name}</span>}
                        <strong>{formatProduceShare(segment.share)}</strong>
                      </div>
                      <div className="produce-stats-bar-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(segment.share.toFixed(1))} aria-valuetext={`${segment.name}: ${formatProduceShare(segment.share)}`}>
                        <span style={{ width: `${segment.share}%`, backgroundColor: segment.color }} />
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          )}
          {!produceStatsLoading && !produceStatsError && selectedProduceDistribution?.total ? (
            <p className="produce-stats-footnote">Produce below 10% is grouped as Other.</p>
          ) : null}
        </section>
      </div>,
      document.body,
    )
    : null;
  const galleryViewerOverlay = galleryViewer && typeof document !== "undefined"
    ? createPortal(
      <div className="gallery-viewer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setGalleryViewer(null); }}>
        <section className="gallery-viewer" role="dialog" aria-modal="true" aria-label={`${galleryViewer.produce} photo gallery`}>
          <button className="gallery-viewer-close" type="button" aria-label="Close photo gallery" onClick={() => setGalleryViewer(null)}><X size={22} /></button>
          <div className="gallery-viewer-title" data-no-translate>{galleryViewer.produce}</div>
          <div className="gallery-viewer-stage" onTouchStart={(event) => { galleryTouchStartX.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={(event) => {
            const startX = galleryTouchStartX.current;
            const endX = event.changedTouches[0]?.clientX;
            galleryTouchStartX.current = null;
            if (startX === null || endX === undefined || Math.abs(endX - startX) < 40) return;
            setGalleryViewer((current) => current && ({ ...current, index: (current.index + (endX < startX ? 1 : current.images.length - 1)) % current.images.length }));
          }}>{galleryViewer.images[galleryViewer.index] && <Image src={galleryViewer.images[galleryViewer.index]} fill sizes="(max-width: 700px) 94vw, 1100px" unoptimized alt={`${galleryViewer.produce}, photo ${galleryViewer.index + 1} of ${galleryViewer.images.length}`} />}</div>
          <div className="gallery-viewer-controls">
            <button type="button" aria-label="Previous photo" onClick={() => setGalleryViewer((current) => current && ({ ...current, index: (current.index + current.images.length - 1) % current.images.length }))}><ArrowLeft size={20} /></button>
            <span>{galleryViewer.index + 1} of {galleryViewer.images.length}</span>
            <button type="button" aria-label="Next photo" onClick={() => setGalleryViewer((current) => current && ({ ...current, index: (current.index + 1) % current.images.length }))}><ArrowRight size={20} /></button>
          </div>
        </section>
      </div>,
      document.body,
    )
    : null;

  if (role === "staff" && staffAccessStatus === "loading") {
    return <main className="staff-activation-shell"><section className="dialog-card staff-activation-card" role="status" aria-live="polite">
      <div className="dialog-kicker">MAZAOMARKET STAFF</div><h1>Loading your staff access</h1>
      <p className="dialog-copy">Please wait while we load your assigned roles and workspace.</p>
    </section></main>;
  }

  if (role === "staff" && staffAccessStatus === "error") {
    return <main className="staff-activation-shell"><section className="dialog-card staff-activation-card">
      <div className="dialog-kicker">MAZAOMARKET STAFF</div><h1>Could not load staff access</h1>
      <p className="dialog-copy">Your assigned roles could not be verified right now. Please try signing in again or contact the owner administrator if this continues.</p>
      <button className="button button-dark" type="button" onClick={() => void signOut()}>Sign out</button>
    </section></main>;
  }

  if (role === "staff" && staffAccessStatus === "loaded" && staffPermissions.length === 0) {
    return <main className="staff-activation-shell staff-no-role-shell">
      <section className="dialog-card staff-activation-card staff-no-role-card">
        <div className="dialog-kicker">MAZAOMARKET STAFF</div>
        <div className="admin-account"><strong>{displayName || user}</strong></div>
        <h1>No roles assigned</h1>
        <p className="dialog-copy">Your account is active, but no work permissions are assigned yet. Contact the owner administrator.</p>
        <button className="button button-dark" type="button" onClick={() => void signOut()}>Sign out</button>
      </section>
      <section className="staff-no-role-chat" aria-labelledby="staff-no-role-chat-heading">
        <div className="admin-page-heading"><div><div className="dialog-kicker">STAFF COMMUNICATION</div><h2 id="staff-no-role-chat-heading">Chat with admin</h2><p>Message the administrator if you need help with your account or assigned roles.</p></div></div>
        <StaffAdminChat admin={false} onNotice={setNotice} onUnreadCount={setStaffChatUnreadCount} />
      </section>
    </main>;
  }

  if (isAdminRole(role) || role === "staff") {
    const staffCan = (permission: StaffPermission) => role === "admin" || staffPermissions.includes(permission);
    const staffCanSellerReview = staffCan("seller_submission_reviews");
    const staffCanBuyerReview = staffCan("buyer_submission_reviews");
    const staffCanOrders = staffCan("marketplace_orders");
    const staffCanDisputes = staffCan("order_disputes");
    const staffCanRefunds = staffCan("buyer_refunds");
    const staffOpenDisputeCount = staffMarketplaceQueueCounts?.userId === userId ? staffMarketplaceQueueCounts.disputes : 0;
    const staffBuyerRefundCount = staffMarketplaceQueueCounts?.userId === userId ? staffMarketplaceQueueCounts.refunds : 0;
    const staffDeliveryConfirmationCount = staffMarketplaceQueueCounts?.userId === userId ? staffMarketplaceQueueCounts.deliveries : 0;
    const staffCanAccountStatus = staffCan("account_status_management");
    const staffCanAccountDeletion = staffCan("account_deletion");
    const canOpenReviewPanel = role === "admin"
      ? activeAdminPanel === "review"
      : (activeAdminPanel === "seller-reviews" && staffCanSellerReview)
        || (activeAdminPanel === "buyer-reviews" && staffCanBuyerReview);
    const showSellerReviewQueue = role === "admin" || (staffCanSellerReview && activeAdminPanel === "seller-reviews");
    const showBuyerReviewQueue = role === "admin" || (staffCanBuyerReview && activeAdminPanel === "buyer-reviews");
    const pendingTotal = (showSellerReviewQueue ? pendingSellers.length : 0)
      + (showBuyerReviewQueue ? pendingBuyers.length : 0);
    const formatLedgerMoney = (amount: number, currency: Currency) => money(
      new Intl.NumberFormat("en-US", {
        minimumFractionDigits: currency === "USD" ? 2 : 0,
        maximumFractionDigits: currency === "USD" ? 2 : 0,
      }).format(amount),
      currency,
    );
    const salesPeriods = [
      { key: "today", label: "Daily total" },
      { key: "thisWeek", label: "Weekly total" },
      { key: "thisMonth", label: "Monthly total" },
      { key: "thisYear", label: "Yearly total" },
    ] as const;
    return <main className="admin-shell">
      {appUpdateAvailable && <div className="app-update-banner" role="status">
        <span>A new version of Mazaomarket is available.</span>
        <button type="button" onClick={() => window.location.reload()}>Reload to update</button>
      </div>}
      <header className={`admin-header${role === "staff" ? " admin-header-staff" : ""}`}>
        <a className="admin-brand" href="#admin-home"><Wheat size={36} aria-hidden="true" /> <span className="admin-brand-name">MAZAOMARKET</span><span className={role === "staff" ? "staff-role-badge" : undefined} title={role === "staff" ? staffRoles.map((staffRole) => staffRole.name).join(" · ") : undefined} data-no-translate>{role === "staff" ? staffRoles.map((staffRole) => staffRole.name).join(" · ") : "ADMIN"}</span></a>
        <div className="admin-menu-wrap">
          <button className="admin-menu-trigger" type="button" aria-label={adminMenuOpen ? "Close admin menu" : "Open admin menu"} aria-expanded={adminMenuOpen} aria-controls="admin-panel-menu" onClick={() => setAdminMenuOpen((open) => !open)}>
            {adminMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
          {adminMenuOpen && <>
            <button className="admin-menu-dismiss" type="button" aria-label="Close admin menu" onClick={() => setAdminMenuOpen(false)} />
            <nav className="admin-menu-popover" id="admin-panel-menu" aria-label="Admin panels">
              <span className="admin-menu-heading">{role === "staff" ? "STAFF MENU" : "ADMIN PANELS"}</span>
              {role === "admin" ? <>
                <button className={activeAdminPanel === "accounts" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("accounts"); setAdminMenuOpen(false); }}>Accounts<span>{pendingLicenceAccountCount}</span></button>
                <button className={activeAdminPanel === "payment-instructions" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("payment-instructions"); setAdminMenuOpen(false); }}>Buyer payment instructions</button>
                <button className={activeAdminPanel === "translations" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("translations"); setAdminMenuOpen(false); }}>English–Swahili translations</button>
                <button className={activeAdminPanel === "homepage" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("homepage"); setAdminMenuOpen(false); }}>Homepage display</button>
                <details className="admin-menu-settings" open={["market-hours", "marketplace-cards", "marketplace-mode", "order-time-limits", "footer-contact", "about", "user-guide", "faq", "terms", "privacy-security"].includes(activeAdminPanel ?? "")}>
                  <summary>Settings</summary>
                  <div className="admin-menu-settings-content">
                    <button className={activeAdminPanel === "market-hours" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("market-hours"); setAdminMenuOpen(false); }}>Market hours</button>
                    <button className={activeAdminPanel === "marketplace-cards" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("marketplace-cards"); setAdminMenuOpen(false); }}>Marketplace cards</button>
                    <button className={activeAdminPanel === "marketplace-mode" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("marketplace-mode"); setAdminMenuOpen(false); }}>Marketplace trading mode</button>
                    <button className={activeAdminPanel === "order-time-limits" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("order-time-limits"); setAdminMenuOpen(false); }}>Order time limits</button>
                    <button className={activeAdminPanel === "footer-contact" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("footer-contact"); setAdminMenuOpen(false); }}>Footer contact</button>
                    <button className={activeAdminPanel === "about" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("about"); setAdminMenuOpen(false); }}>About Mazaomarket</button>
                    <button className={activeAdminPanel === "user-guide" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("user-guide"); setAdminMenuOpen(false); }}>User Guide</button>
                    <button className={activeAdminPanel === "faq" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("faq"); setAdminMenuOpen(false); }}>FAQ editor</button>
                    <button className={activeAdminPanel === "terms" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("terms"); setAdminMenuOpen(false); }}>Terms and Conditions</button>
                    <button className={activeAdminPanel === "privacy-security" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("privacy-security"); setAdminMenuOpen(false); }}>Privacy and Security</button>
                    <div className="admin-menu-currency">
                      <div><strong>US dollar currency</strong><span>{!currencySettingsLoaded ? "Loading currency settings…" : usdEnabled ? "USD and TSh are available." : "Only TSh is available."}</span></div>
                      <button className={`admin-currency-switch${usdEnabled ? " is-on" : ""}`} type="button" role="switch" aria-checked={usdEnabled} aria-label="Allow US dollar currency" disabled={!currencySettingsLoaded || busyActions.has("currency-setting")} onClick={() => void updateUsdAvailability(!usdEnabled)}>
                        <span />
                      </button>
                    </div>
                  </div>
                </details>
                <button className={activeAdminPanel === "orders" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("orders"); setAdminMenuOpen(false); }}>Marketplace orders<span aria-label={`${marketplaceOrdersNeedingAction} orders needing admin action`}>{marketplaceOrdersNeedingAction}</span></button>
                <button className={activeAdminPanel === "listing-fee" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("listing-fee"); setAdminMenuOpen(false); }}>New produce listing fee</button>
                <button className={activeAdminPanel === "review" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("review"); setAdminMenuOpen(false); }}>Review submissions<span>{pendingSellers.length + pendingBuyers.length}</span></button>
                <button className={activeAdminPanel === "subscriptions" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("subscriptions"); setAdminMenuOpen(false); void withProgress("subscription-refresh", async () => { try { await refreshAdminSubscriptions(); } catch (error) { setNotice(error instanceof Error ? error.message : "Could not load subscriptions."); } }); }}>Seller/buyer subscription<span>{pendingSubscriptions.length}</span></button>
                <button className={activeAdminPanel === "ledger" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("ledger"); setAdminMenuOpen(false); }}>Seller price ledger</button>
                <button className={activeAdminPanel === "staff" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("staff"); setAdminMenuOpen(false); }}>Staff Management</button>
                <button className={activeAdminPanel === "staff-chat" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("staff-chat"); setAdminMenuOpen(false); }}>Staff messages{staffChatUnreadCount > 0 && <span className="staff-chat-unread-badge" aria-label={`${staffChatUnreadCount} unread staff messages`}>{staffChatUnreadCount}</span>}</button>
                <button className={activeAdminPanel === "support" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("support"); setAdminMenuOpen(false); }}>Support inbox{supportUnreadCount > 0 && <span className="staff-chat-unread-badge" aria-label={`${supportUnreadCount} unread support messages`}>{supportUnreadCount}</span>}</button>
              </> : <>
                <button className={activeAdminPanel === "staff-chat" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("staff-chat"); setAdminMenuOpen(false); }}>Chat with admin{staffChatUnreadCount > 0 && <span className="staff-chat-unread-badge" aria-label={`${staffChatUnreadCount} unread admin messages`}>{staffChatUnreadCount}</span>}</button>
                <details className="admin-menu-role-details">
                  <summary>My assigned roles ({staffRoles.length})</summary>
                  <div className="admin-menu-role-list">
                    {staffRoles.map((staffRole) => <section key={staffRole.name}>
                      <strong>{staffRole.name}</strong>
                      <ul>{staffRole.permissions.map((permission) => (
                        <li key={permission}>{STAFF_PERMISSION_OPTIONS.find((option) => option.id === permission)?.label ?? permission}</li>
                      ))}</ul>
                    </section>)}
                  </div>
                </details>
                {staffCanSellerReview && <button className={activeAdminPanel === "seller-reviews" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("seller-reviews"); setAdminMenuOpen(false); }}>Seller Submission Reviews<span>{pendingSellers.length}</span></button>}
                {staffCanBuyerReview && <button className={activeAdminPanel === "buyer-reviews" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("buyer-reviews"); setAdminMenuOpen(false); }}>Buyer Submission Reviews<span>{pendingBuyers.length}</span></button>}
                {staffCan("accounts") && <button className={activeAdminPanel === "accounts" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("accounts"); setAdminMenuOpen(false); }}>Accounts<span>{pendingLicenceAccountCount}</span></button>}
                {staffCan("customer_support") && <button className={activeAdminPanel === "support" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("support"); setAdminMenuOpen(false); }}>Support inbox{supportUnreadCount > 0 && <span className="staff-chat-unread-badge" aria-label={`${supportUnreadCount} unread support messages`}>{supportUnreadCount}</span>}</button>}
                {staffCan("translations") && <button className={activeAdminPanel === "translations" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("translations"); setAdminMenuOpen(false); }}>English–Swahili translations</button>}
                {staffCan("homepage_headlines") && <button className={activeAdminPanel === "homepage" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("homepage"); setAdminMenuOpen(false); }}>Homepage display</button>}
                {staffCan("subscription_payment_confirmations") && <button className={activeAdminPanel === "subscriptions" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("subscriptions"); setAdminMenuOpen(false); void withProgress("subscription-refresh", async () => { try { await refreshAdminSubscriptions(); } catch (error) { setNotice(error instanceof Error ? error.message : "Could not load subscription payments."); } }); }}>Subscription Payment Confirmations<span>{pendingSubscriptions.length}</span></button>}
                {staffCanOrders && <button className={activeAdminPanel === "orders" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("orders"); setAdminMenuOpen(false); }}>Marketplace orders<span aria-label={`${marketplaceOrdersNeedingAction} orders needing admin action`}>{marketplaceOrdersNeedingAction}</span></button>}
                {staffCanDisputes && <button className={activeAdminPanel === "order-disputes" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("order-disputes"); setAdminMenuOpen(false); }}>Order Disputes<span aria-label={`${staffOpenDisputeCount} open disputes`}>{staffOpenDisputeCount}</span></button>}
                {staffCanRefunds && <button className={activeAdminPanel === "buyer-refunds" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("buyer-refunds"); setAdminMenuOpen(false); }}>Buyer Refunds<span aria-label={`${staffBuyerRefundCount} buyer refunds due`}>{staffBuyerRefundCount}</span></button>}
                {staffCan("delivery_confirmation") && <button className={activeAdminPanel === "delivery" ? "is-active" : ""} type="button" onClick={() => { setActiveAdminPanel("delivery"); setAdminMenuOpen(false); }}>Delivery confirmation<span aria-label={`${staffDeliveryConfirmationCount} shipments awaiting carrier delivery confirmation`}>{staffDeliveryConfirmationCount}</span></button>}
              </>}
              <div className="admin-menu-signout">
                <button className="button account-access-submit" type="button" onClick={() => { setAdminMenuOpen(false); setDialog("signout"); }}>
                  Sign out <span className="menu-action-thumb" aria-hidden="true"><ArrowUpRight size={13} /></span>
                </button>
              </div>
            </nav>
          </>}
        </div>
        <div className="admin-header-actions"><span className="admin-account"><strong>{role === "staff" ? displayName : user}</strong>{role === "admin" && <small className="admin-mobile-role">ADMIN</small>}{role === "staff" && staffRoles.length > 0 && <small className="staff-mobile-role">{staffRoles.map((staffRole) => staffRole.name).join(" · ")}</small>}</span></div>
      </header>
      <div className="admin-content" id="admin-home">
        {activeAdminPanel === "support" && (role === "admin" || staffCan("customer_support")) && <section className="admin-support-panel" aria-labelledby="admin-support-heading"><div className="admin-page-heading"><div><div className="dialog-kicker">USER COMMUNICATION</div><h1 id="admin-support-heading">Support inbox{supportUnreadCount > 0 && <span className="staff-chat-heading-count">{supportUnreadCount} unread</span>}</h1><p>Review complaints, reply to users, and manage internal follow-up.</p></div></div><SupportInbox admin staffClaims={role === "staff"} language={language} translationPairs={translationPairs} onNotice={setNotice} onUnreadCount={setSupportUnreadCount} /></section>}
        {activeAdminPanel === "staff-chat" && (role === "admin" || role === "staff") && <section className="admin-support-panel" aria-labelledby="staff-chat-heading"><div className="admin-page-heading"><div><div className="dialog-kicker">STAFF COMMUNICATION</div><h1 id="staff-chat-heading">{role === "admin" ? "Staff messages" : "Chat with admin"}{staffChatUnreadCount > 0 && <span className="staff-chat-heading-count">{staffChatUnreadCount} unread</span>}</h1><p>{role === "admin" ? "Private direct conversations with staff accounts." : "Send a private message directly to the administrator."}</p></div></div><StaffAdminChat admin={role === "admin"} onNotice={setNotice} onUnreadCount={setStaffChatUnreadCount} /></section>}
        {activeAdminPanel === "listing-fee" && role === "admin" && <section className="admin-listing-fee-panel" aria-labelledby="admin-listing-fee-heading">
          <div className="admin-page-heading">
            <div><div className="dialog-kicker">MARKETPLACE SETTINGS</div><h1 id="admin-listing-fee-heading">New produce listing fee</h1><p>Set the fee that will be applied to new produce listings. Existing listings keep their saved fee and price.</p></div>
          </div>
          <div className="admin-listing-fee-editor">
            <label className="field-label" htmlFor="admin-listing-fee">Listing fee percentage</label>
            <div className="admin-listing-fee-input">
              <input className="text-input" id="admin-listing-fee" type="number" min="0" max="100" step="0.01" value={listingFeePercentInput}
                disabled={!listingFeeSettingsLoaded || busyActions.has("listing-fee-setting")}
                onChange={(event) => {
                  setListingFeePercentInput(event.target.value);
                  listingFeeDraftDirty.current = event.target.value.trim() === "" || Number(event.target.value) !== listingFeePercent;
                }} />
              <span>%</span>
            </div>
            <p>Enter a value from 0.00% to 100.00%, with up to two decimal places.</p>
            <div className="admin-listing-fee-actions">
              <button className="button button-dark" type="button"
                disabled={!listingFeeSettingsLoaded || busyActions.has("listing-fee-setting") ||
                  (listingFeePercentInput.trim() !== "" && Number(listingFeePercentInput) === listingFeePercent)}
                onClick={() => void updateListingFee()}>
                {busyActions.has("listing-fee-setting") ? "Saving…" : "Save"}
              </button>
              <button className="button button-outline" type="button"
                disabled={!listingFeeSettingsLoaded || busyActions.has("listing-fee-setting") ||
                  (listingFeePercentInput.trim() !== "" && Number(listingFeePercentInput) === listingFeePercent)}
                onClick={cancelListingFeeEdit}>
                Cancel
              </button>
            </div>
          </div>
          <div className="admin-listing-fee-current" aria-live="polite">
            <div className="admin-listing-fee-current-heading">
              <div><span>SAVED SETTING</span><h2>Current fee</h2></div>
              <span className="admin-listing-fee-status">Current</span>
            </div>
            {listingFeeSettingsLoaded
              ? <><strong className="admin-listing-fee-current-value">{formatFeePercent(listingFeePercent)}%</strong>
                <small>{listingFeeUpdatedAt
                  ? `Updated on ${new Date(listingFeeUpdatedAt).toLocaleString()}`
                  : "Update date and time unavailable"}</small></>
              : <small>Loading saved fee…</small>}
          </div>
        </section>}
        {activeAdminPanel === "market-hours" && role === "admin" && <section className="admin-listing-fee-panel admin-market-hours-panel" aria-labelledby="admin-market-hours-heading">
          <div className="admin-page-heading">
            <div><div className="dialog-kicker">MARKETPLACE SETTINGS</div><h1 id="admin-market-hours-heading">Market hours</h1><p>Set a recurring weekly schedule. Produce listings and buyer requests are visible only while the market is open.</p></div>
          </div>
          <div className="admin-market-hours-status" aria-live="polite">
            <div><span>MARKET STATUS</span><strong className={marketHoursLoaded && !marketHoursError && marketIsOpen ? "is-open" : "is-closed"}>
              {!marketHoursLoaded ? "Checking schedule…" : marketHoursError ? "Unavailable" : marketIsOpen ? "Open" : "Closed"}
            </strong></div>
            <small>{marketHoursLoaded && !marketHoursError && marketHours.manuallyClosed
              ? "Closed manually; turning this off restores the saved schedule"
              : marketHoursLoaded && !marketHoursError && !marketIsOpen && nextMarketOpenAt
                ? `Opens ${formatMarketOpening(nextMarketOpenAt)} Tanzania time`
                : marketHoursError || "Schedule time zone: Africa/Dar_es_Salaam"}</small>
          </div>
          <div className="admin-market-manual-control">
            <div><strong>Close market manually</strong><span>{marketHours.manuallyClosed ? "The market is closed now, regardless of saved hours." : "When off, the market follows the saved weekly schedule."}</span></div>
            <button className={`admin-currency-switch${marketHours.manuallyClosed ? " is-on" : ""}`} type="button" role="switch" aria-checked={marketHours.manuallyClosed} aria-label="Close market manually" disabled={!marketHoursLoaded || Boolean(marketHoursError) || busyActions.has("market-hours-setting")} onClick={() => void updateManualMarketClosure(!marketHours.manuallyClosed)}><span /></button>
          </div>
          <div className="admin-listing-fee-editor admin-market-hours-editor">
            <fieldset className="admin-market-days">
              <legend>Days open</legend>
              <div>{marketWeekdays.map(({ day, label }) => <label key={day}>
                <input type="checkbox" checked={marketHoursDraft.openDays.includes(day)} disabled={!marketHoursLoaded || Boolean(marketHoursError) || busyActions.has("market-hours-setting")}
                  onChange={(event) => setMarketHoursDraft((current) => {
                    const openDays = event.target.checked
                      ? [...current.openDays, day].sort((a, b) => a - b)
                      : current.openDays.filter((value) => value !== day);
                    marketHoursDraftDirty.current = openDays.length !== marketHours.openDays.length ||
                      openDays.some((value) => !marketHours.openDays.includes(value)) ||
                      current.openTime !== marketHours.openTime ||
                      current.closeTime !== marketHours.closeTime;
                    return { ...current, openDays };
                  })} />
                <span>{label}</span>
              </label>)}</div>
            </fieldset>
            <div className="admin-market-time-fields">
              {([
                { field: "openTime", id: "market-open-time", label: "Opening time", value: marketHoursDraft.openTime },
                { field: "closeTime", id: "market-close-time", label: "Closing time", value: marketHoursDraft.closeTime },
              ] as const).map(({ field, id, label, value }) => {
                const [hour, minute] = value.split(":");
                const disabled = !marketHoursLoaded || Boolean(marketHoursError) || busyActions.has("market-hours-setting");
                return <fieldset className="admin-market-time-control" key={field} disabled={disabled}>
                  <legend>{label} (Tanzania)</legend>
                  <div className="admin-market-time-selects">
                      <label htmlFor={`${id}-hour`}>Hour (00–23)
                        <select id={`${id}-hour`} aria-label={`${label} hour (24-hour clock)`} value={hour}
                          onChange={(event) => updateMarketHoursDraftTime(field, `${event.target.value}:${minute}`)}>
                          {Array.from({ length: 24 }, (_, value) => String(value).padStart(2, "0")).map((value) =>
                            <option key={value} value={value}>{value}</option>)}
                      </select>
                      </label>
                      <label htmlFor={`${id}-minute`}>Minute
                        <select id={`${id}-minute`} aria-label={`${label} minute`} value={minute}
                          onChange={(event) => updateMarketHoursDraftTime(field, `${hour}:${event.target.value}`)}>
                          {Array.from({ length: 60 }, (_, value) => String(value).padStart(2, "0")).map((value) =>
                            <option key={value} value={value}>{value}</option>)}
                        </select>
                      </label>
                  </div>
                  <small className="admin-market-time-preview">{value} Tanzania time (24-hour clock)</small>
                </fieldset>;
              })}
            </div>
            <p>Enter times using the 24-hour clock (00:00–23:59) in East Africa Time (Africa/Dar_es_Salaam). If opening and closing times are the same, the market stays open all day on selected days. A closing time earlier than opening time means the market closes the following day.</p>
            <div className="admin-listing-fee-actions">
              <button className="button button-dark" type="button" disabled={!marketHoursLoaded || Boolean(marketHoursError) || busyActions.has("market-hours-setting") || !marketHoursChanged}
                onClick={() => void updateMarketHours()}>
                {busyActions.has("market-hours-setting") ? "Saving…" : "Save"}
              </button>
              <button className="button button-outline" type="button" disabled={!marketHoursLoaded || Boolean(marketHoursError) || busyActions.has("market-hours-setting") || !marketHoursChanged}
                onClick={cancelMarketHoursEdit}>Cancel</button>
            </div>
          </div>
          <div className="admin-listing-fee-current admin-market-hours-current" aria-live="polite">
            <div className="admin-listing-fee-current-heading">
              <div><span>SAVED SETTING</span><h2>Weekly schedule</h2></div>
              <span className={`admin-listing-fee-status${marketHoursLoaded && !marketHoursIsStale && marketIsOpen ? "" : " is-closed"}`}>
                {!marketHoursLoaded ? "Checking" : marketHoursIsStale ? "Unavailable" : marketIsOpen ? "Open now" : "Closed now"}
              </span>
            </div>
            {marketHoursHasSnapshot ? <>
              <strong className="admin-market-hours-summary">{marketWeekdays.filter(({ day }) => marketHours.openDays.includes(day)).map(({ label }) => label).join(", ")}</strong>
              <small>{marketHours.openTime}–{marketHours.closeTime} Tanzania time (24-hour clock)</small>
              <small>{marketHours.updatedAt
                ? `Updated on ${new Date(marketHours.updatedAt).toLocaleString()}`
                : "Update date and time unavailable"}</small>
              {marketHoursError && !marketHoursIsStale && <small>{marketHoursError}</small>}
            </> : <small>{marketHoursError || "Loading saved schedule…"}</small>}
          </div>
        </section>}
        {canOpenReviewPanel && <>
        <section className="admin-overview">
          <div className="admin-page-heading"><div><div className="dialog-kicker">ADMIN WORKSPACE</div><h1>{activeAdminPanel === "seller-reviews" ? "Seller Submission Reviews" : activeAdminPanel === "buyer-reviews" ? "Buyer Submission Reviews" : "Review submissions"}</h1><p>{autoPublishSubmissions ? "Eligible listings and requests publish automatically; required account checks still apply." : activeAdminPanel === "seller-reviews" ? "Review submitted seller produce listings." : activeAdminPanel === "buyer-reviews" ? "Review submitted buyer requests." : "Approve licences, listings, and buyer requests before they appear in the market."}</p></div>{role === "admin" && <button className="button button-outline" type="button" disabled={busyActions.has("admin-refresh")} onClick={() => void withProgress("admin-refresh", async () => { try { await Promise.all([refreshRemoteListings(), refreshAdminAccounts(), refreshAdminCertificates(), refreshAdminTranslations(), refreshAdminSiteContent(), refreshAdminSubscriptions()]); } catch { setNotice("Could not refresh admin data."); } })}>{busyActions.has("admin-refresh") ? "Refreshing…" : <><RefreshCw size={15} /> Refresh</>}</button>}</div>
          {role === "admin" && <section className="admin-review-setting" aria-labelledby="admin-auto-publish-heading">
            <div>
              <span className="dialog-kicker">LISTINGS AND REQUESTS</span>
              <h2 id="admin-auto-publish-heading">Administrative review</h2>
              <p>{!autoPublishSettingsLoaded
                ? "Checking the saved review setting."
                : autoPublishSubmissions
                ? "Administrative review is off. Eligible submissions publish automatically. Individual Trader and Company sellers need an approved licence; Farmer/Producer accounts are exempt. All accounts need an active subscription."
                : "Administrative review is on. New listings and requests wait for administrator or authorized staff approval."}</p>
              {autoPublishSettingsError && <p role="alert">{autoPublishSettingsError}</p>}
              {!autoPublishSettingsLoaded && !autoPublishSettingsError && <p>Loading saved setting…</p>}
            </div>
            <button
              className={`admin-currency-switch${autoPublishSubmissions ? " is-on" : ""}`}
              type="button"
              role="switch"
              aria-checked={autoPublishSubmissions}
              aria-label="Administrative review for listings and requests"
              disabled={!autoPublishSettingsLoaded || autoPublishSettingsBusy}
              onClick={() => void updateAutoPublishSubmissions(!autoPublishSubmissions)}
            ><span /></button>
          </section>}
          <div className="admin-summary">
            {showSellerReviewQueue && <div><span>SELLER LISTINGS</span><strong>{pendingSellers.length}</strong><small>{!autoPublishSettingsLoaded ? "Checking review mode" : autoPublishSubmissions ? "Waiting for eligibility" : "Awaiting review"}</small></div>}
            {showBuyerReviewQueue && <div><span>BUYER REQUESTS</span><strong>{pendingBuyers.length}</strong><small>{!autoPublishSettingsLoaded ? "Checking review mode" : autoPublishSubmissions ? "Waiting for eligibility" : "Awaiting review"}</small></div>}
            {role === "admin" && <div><span>TOTAL PENDING</span><strong>{pendingTotal}</strong><small>Across both queues</small></div>}
          </div>
        </section>
        <div className="admin-queues">
          {showSellerReviewQueue && <section className="admin-queue" aria-labelledby="admin-sellers-heading">
            <div className="admin-queue-heading"><div><span>SELLERS</span><h2 id="admin-sellers-heading">Produce listings</h2></div><strong>{pendingSellers.length}</strong></div>
            {pendingSellers.length ? <div className="admin-queue-list">{pendingSellers.map((item) => <details className="admin-review-item admin-submission-disclosure" key={`admin-seller-${item.id}`}>
              <summary className="admin-review-title admin-submission-toggle"><div><span>SELLER LISTING</span><h3>{item.produce}</h3><small>{item.seller} · {item.weight} {formatWeightUnit(item.unit)} · {item.location}</small></div><strong>{money(item.price, item.currency)}</strong><ChevronDown className="admin-submission-chevron" size={17} /></summary>
              <div className={`admin-submission-details${item.image ? "" : " admin-submission-no-photo"}`}>
                <div className="admin-review-copy">
                  <p>{item.weight} {formatWeightUnit(item.unit)} · {item.seller}</p>
                  {item.platform_fee_rate ? <p>{sellerPriceDetails(item)} ({(item.platform_fee_rate * 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}% fee)</p> : null}
                  {role === "admin" && <p>{item.location} · {item.phone} · {item.email}</p>}
                  {!item.image && <p className="admin-image-missing">No product photo attached.</p>}
                </div>
                {item.image && <div className="admin-review-photo-group"><div className="admin-produce-image"><Image src={item.image} alt={`${item.produce} produce submitted by ${item.seller}`} fill sizes="(max-width: 720px) 100vw, 420px" unoptimized /></div>{item.image_gallery?.some(Boolean) && <button className="admin-review-gallery-button" type="button" onClick={() => showSellerGallery(item)}>View all photos</button>}</div>}
                {!autoPublishSubmissions && <StaffTaskClaim type="listing_review" taskId={String(item.id)} enabled={role === "staff"} onNotice={setNotice}>{({ canAct }) => <>
                  <textarea className="review-message" aria-label={`Rejection message for ${item.produce}`} placeholder="Message to seller (required to reject)" value={rejectionMessages[`seller-${item.id}`] ?? ""} disabled={!canAct} onChange={(event) => updateReviewMessage(`seller-${item.id}`, event.target.value)} />
                  <div className="submission-actions"><button className="button button-dark" type="button" disabled={!canAct || busyActions.has(`review-seller-${item.id}-approve`) || busyActions.has(`review-seller-${item.id}-reject`)} onClick={() => void withProgress(`review-seller-${item.id}-approve`, () => reviewSubmission("seller", item.id, true))}>{busyActions.has(`review-seller-${item.id}-approve`) ? "Approving…" : "Approve"}</button><button className="button button-outline" type="button" disabled={!canAct || busyActions.has(`review-seller-${item.id}-approve`) || busyActions.has(`review-seller-${item.id}-reject`)} onClick={() => void withProgress(`review-seller-${item.id}-reject`, () => reviewSubmission("seller", item.id, false))}>{busyActions.has(`review-seller-${item.id}-reject`) ? "Rejecting…" : "Reject"}</button></div>
                </>}</StaffTaskClaim>}
                {autoPublishSubmissions && <p>Waiting for applicable account and licence requirements. Publication will happen automatically when they are satisfied.</p>}
              </div>
            </details>)}</div> : <p className="admin-empty">No seller listings are waiting for review.</p>}
          </section>}
          {showBuyerReviewQueue && <section className="admin-queue" aria-labelledby="admin-buyers-heading">
            <div className="admin-queue-heading"><div><span>BUYERS</span><h2 id="admin-buyers-heading">Buying requests</h2></div><strong>{pendingBuyers.length}</strong></div>
            {pendingBuyers.length ? <div className="admin-queue-list">{pendingBuyers.map((item) => <details className="admin-review-item admin-submission-disclosure" key={`admin-buyer-${item.id}`}>
              <summary className="admin-review-title admin-submission-toggle"><div><span>BUYER REQUEST</span><h3>{item.produce}</h3><small>{item.buyer} · {item.weight} {formatWeightUnit(item.unit)} · {item.location}</small></div><strong>{money(item.offer, item.currency)}</strong><ChevronDown className="admin-submission-chevron" size={17} /></summary>
              <div className="admin-submission-details admin-buyer-submission-details">
                <p>{item.weight} {formatWeightUnit(item.unit)}{item.color ? ` · Variety: ${item.color}` : ""}{item.quality && item.quality !== "Not specified" ? ` · Grade: ${item.quality}` : ""}</p>{role === "admin" && <p>{item.location} · {item.buyer} · {item.phone} · {item.email}</p>}
                {!autoPublishSubmissions && <StaffTaskClaim type="buyer_request_review" taskId={String(item.id)} enabled={role === "staff"} onNotice={setNotice}>{({ canAct }) => <>
                  <textarea className="review-message" aria-label={`Rejection message for ${item.produce}`} placeholder="Message to buyer (required to reject)" value={rejectionMessages[`buyer-${item.id}`] ?? ""} disabled={!canAct} onChange={(event) => updateReviewMessage(`buyer-${item.id}`, event.target.value)} />
                  <div className="submission-actions"><button className="button button-dark" type="button" disabled={!canAct || busyActions.has(`review-buyer-${item.id}-approve`) || busyActions.has(`review-buyer-${item.id}-reject`)} onClick={() => void withProgress(`review-buyer-${item.id}-approve`, () => reviewSubmission("buyer", item.id, true))}>{busyActions.has(`review-buyer-${item.id}-approve`) ? "Approving…" : "Approve"}</button><button className="button button-outline" type="button" disabled={!canAct || busyActions.has(`review-buyer-${item.id}-approve`) || busyActions.has(`review-buyer-${item.id}-reject`)} onClick={() => void withProgress(`review-buyer-${item.id}-reject`, () => reviewSubmission("buyer", item.id, false))}>{busyActions.has(`review-buyer-${item.id}-reject`) ? "Rejecting…" : "Reject"}</button></div>
                </>}</StaffTaskClaim>}
                {autoPublishSubmissions && <p>Waiting for applicable account requirements. Publication will happen automatically when they are satisfied.</p>}
              </div>
            </details>)}</div> : <p className="admin-empty">No buyer requests are waiting for review.</p>}
          </section>}
        </div>
        </>}
        {activeAdminPanel === "ledger" && role === "admin" && <section className="admin-ledger" aria-labelledby="admin-ledger-heading">
          <div className="admin-queue-heading admin-ledger-heading">
            <div><span>MARKETPLACE SALES</span><h2 id="admin-ledger-heading">Seller price ledger</h2></div>
            <div className="admin-ledger-live"><span className="admin-ledger-live-dot" /> Live · refreshes every 60 seconds</div>
          </div>
          <MarketplaceTradingDataReset placement="ledger" onReset={async () => {
            const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
            if (error) throw error;
            if (!session) throw new Error("Your admin session has expired. Sign in again to refresh the sales ledger.");
            const salesLedger = await loadAdminSalesLedger(session.access_token);
            setAdminSalesLedger(salesLedger);
            setAdminSalesLedgerError("");
          }} />
          <section className="admin-sales-ledger" aria-labelledby="admin-sales-ledger-heading">
            <div className="admin-queue-heading">
              <div><span>VERIFIED MARKETPLACE ORDERS</span><h2 id="admin-sales-ledger-heading">Verified payments</h2></div>
              <strong>{filteredSalesLedgerTransactions.length}</strong>
            </div>
            {adminSalesLedgerError && <p className="admin-ledger-error" role="alert">{adminSalesLedgerError}</p>}
            {adminSalesLedger
              ? <>
                <div className="admin-sales-period-grid">
                  {salesPeriods.map(({ key, label }) => <article className="admin-sales-period" key={key}>
                    <h3>{label}</h3>
                    {(["TZS", "USD"] as const).map((currency) => {
                      const totals = adminSalesLedger.periods[key][currency];
                      return <div className="admin-sales-currency" key={currency}>
                        <div className="admin-sales-currency-heading"><strong>{currency}</strong><span>{totals.transactions} item{totals.transactions === 1 ? "" : "s"}</span></div>
                        <dl>
                          <div><dt>Gross sales</dt><dd>{formatLedgerMoney(totals.grossSales, currency)}</dd></div>
                          <div><dt>Seller amount</dt><dd>{formatLedgerMoney(totals.sellerAmount, currency)}</dd></div>
                          <div><dt>Mazaomarket fee</dt><dd>{formatLedgerMoney(totals.marketplaceFee, currency)}</dd></div>
                          <div><dt>Seller/buyer subscriptions</dt><dd>{formatLedgerMoney(totals.subscriptionRevenue, currency)}</dd></div>
                        </dl>
                      </div>;
                    })}
                  </article>)}
                </div>
                <div className="admin-sales-view-picker">
                  <label className="field-label">View ledger records
                    <select className="text-input" value={salesLedgerView} onChange={(event) => {
                      setSalesLedgerView(event.target.value as "payments" | "subscriptions");
                      setSubscriptionLedgerPage(1);
                    }}>
                      <option value="payments">Verified marketplace payments</option>
                      <option value="subscriptions">Seller/buyer subscriptions</option>
                    </select>
                  </label>
                </div>
                {salesLedgerView === "payments" ? <>
                <div className="admin-sales-tools">
                  <form className="admin-sales-search" onSubmit={(event) => {
                    event.preventDefault();
                    setSalesLedgerPage(1);
                    setSalesLedgerSearch(salesLedgerSearchInput.trim());
                  }}>
                    <label className="field-label">Search sales
                      <input className="text-input" value={salesLedgerSearchInput} maxLength={80} placeholder="Order number or product" onChange={(event) => setSalesLedgerSearchInput(event.target.value)} />
                    </label>
                    <button className="button button-dark" type="submit">Search</button>
                    {salesLedgerSearch && <button className="button button-outline" type="button" onClick={() => {
                      setSalesLedgerSearch("");
                      setSalesLedgerSearchInput("");
                      setSalesLedgerPage(1);
                    }}>Clear</button>}
                  </form>
                  <div className="admin-sales-filters">
                    <label className="field-label">Period
                      <select className="text-input" value={salesLedgerPeriod} onChange={(event) => {
                        setSalesLedgerPeriod(event.target.value as SalesLedgerPeriodFilter);
                        setSalesLedgerPage(1);
                      }}>
                        <option value="all">All time</option>
                        <option value="today">Today</option>
                        <option value="thisWeek">This week</option>
                        <option value="thisMonth">This month</option>
                        <option value="thisYear">This year</option>
                      </select>
                    </label>
                    <label className="field-label">Currency
                      <select className="text-input" value={salesLedgerCurrency} onChange={(event) => {
                        setSalesLedgerCurrency(event.target.value as "all" | Currency);
                        setSalesLedgerPage(1);
                      }}>
                        <option value="all">All currencies</option>
                        <option value="TZS">TZS</option>
                        <option value="USD">USD</option>
                      </select>
                    </label>
                    <label className="field-label">Status
                      <select className="text-input" value={salesLedgerStatus} onChange={(event) => {
                        setSalesLedgerStatus(event.target.value);
                        setSalesLedgerPage(1);
                      }}>
                        <option value="all">All statuses</option>
                        {Array.from(new Set([...adminSalesLedger.transactions.map((transaction) => transaction.status), "completed"])).sort().map((status) =>
                          <option value={status} key={status}>{status.replaceAll("_", " ")}</option>,
                        )}
                      </select>
                    </label>
                  </div>
                </div>
                {visibleSalesLedgerTransactions.length ? <div className="admin-sales-transaction-list">
                  {visibleSalesLedgerTransactions.map((transaction) => <details className="admin-sales-transaction" key={transaction.itemId}>
                    <summary className="admin-sales-transaction-summary">
                      <strong>{transaction.controlNumber}</strong>
                      <span>{transaction.produceName}</span>
                      <span>{new Date(transaction.verifiedAt).toLocaleString("en-GB", { timeZone: adminSalesLedger.timeZone })}</span>
                      <span className="admin-ledger-status is-approved">{transaction.status.replaceAll("_", " ")}</span>
                      <strong>{formatLedgerMoney(transaction.grossSales, transaction.currency)}</strong>
                    </summary>
                    <div className="admin-sales-transaction-details">
                      <span>Order item · {transaction.produceName}</span>
                      <span>Seller amount <strong>{formatLedgerMoney(transaction.sellerAmount, transaction.currency)}</strong></span>
                      <span>Mazaomarket fee <strong>{formatLedgerMoney(transaction.marketplaceFee, transaction.currency)} ({(transaction.feeRate * 100).toFixed(0)}%)</strong></span>
                      <span>Gross sale <strong>{formatLedgerMoney(transaction.grossSales, transaction.currency)}</strong></span>
                    </div>
                  </details>)}
                </div> : <p className="admin-ledger-empty">{adminSalesLedger.transactions.length ? "No sales match these filters." : "No verified marketplace sales yet."}</p>}
                <div className="admin-sales-pagination">
                  <span>{filteredSalesLedgerTransactions.length ? `Showing ${(activeSalesLedgerPage - 1) * SALES_LEDGER_PAGE_SIZE + 1}–${Math.min(activeSalesLedgerPage * SALES_LEDGER_PAGE_SIZE, filteredSalesLedgerTransactions.length)} of ${filteredSalesLedgerTransactions.length} sales` : "No matching sales"}</span>
                  <div>
                    <button className="button button-outline" type="button" disabled={activeSalesLedgerPage <= 1} onClick={() => setSalesLedgerPage((current) => Math.max(1, current - 1))}>Previous</button>
                    <span>Page {activeSalesLedgerPage} of {salesLedgerPageCount}</span>
                    <button className="button button-outline" type="button" disabled={activeSalesLedgerPage >= salesLedgerPageCount} onClick={() => setSalesLedgerPage((current) => Math.min(salesLedgerPageCount, current + 1))}>Next</button>
                  </div>
                </div>
                </> : <>
                  <div className="admin-queue-heading admin-subscription-ledger-heading">
                    <div><span>PAID SUBSCRIPTION HISTORY</span><h3 id="admin-subscription-ledger-heading">Seller and buyer subscriptions</h3></div>
                    <strong>{subscriptionLedgerEntries.length}</strong>
                  </div>
                  {visibleSubscriptionLedgerEntries.length ? <div className="admin-ledger-table-wrap">
                    <table className="admin-ledger-table admin-subscription-ledger-table" aria-labelledby="admin-subscription-ledger-heading">
                      <thead><tr><th>User</th><th>Period</th><th>Amount</th><th>Start date</th><th>End date</th><th>Paid on</th></tr></thead>
                      <tbody>{visibleSubscriptionLedgerEntries.map((subscription) => <tr key={subscription.id}>
                        <td>{subscription.displayName || subscription.username || "Unknown user"}{subscription.username && subscription.displayName && <small>@{subscription.username}</small>}</td>
                        <td>{subscription.months} month{subscription.months === 1 ? "" : "s"}</td>
                        <td>{formatLedgerMoney(subscription.amount, subscription.currency)}</td>
                        <td>{subscription.startsAt ? new Date(subscription.startsAt).toLocaleDateString("en-GB", { timeZone: adminSalesLedger.timeZone }) : "Not recorded"}</td>
                        <td>{subscription.expiresAt ? new Date(subscription.expiresAt).toLocaleDateString("en-GB", { timeZone: adminSalesLedger.timeZone }) : "Not recorded"}</td>
                        <td>{new Date(subscription.paidAt).toLocaleDateString("en-GB", { timeZone: adminSalesLedger.timeZone })}</td>
                      </tr>)}</tbody>
                    </table>
                  </div> : <p className="admin-ledger-empty">No paid subscriptions have been recorded yet.</p>}
                  <div className="admin-sales-pagination">
                    <span>{subscriptionLedgerEntries.length ? `Showing ${(activeSubscriptionLedgerPage - 1) * SALES_LEDGER_PAGE_SIZE + 1}–${Math.min(activeSubscriptionLedgerPage * SALES_LEDGER_PAGE_SIZE, subscriptionLedgerEntries.length)} of ${subscriptionLedgerEntries.length} subscriptions` : "No paid subscriptions"}</span>
                    <div>
                      <button className="button button-outline" type="button" disabled={activeSubscriptionLedgerPage <= 1} onClick={() => setSubscriptionLedgerPage((current) => Math.max(1, current - 1))}>Previous</button>
                      <span>Page {activeSubscriptionLedgerPage} of {subscriptionLedgerPageCount}</span>
                      <button className="button button-outline" type="button" disabled={activeSubscriptionLedgerPage >= subscriptionLedgerPageCount} onClick={() => setSubscriptionLedgerPage((current) => Math.min(subscriptionLedgerPageCount, current + 1))}>Next</button>
                    </div>
                  </div>
                </>}
                <section className="admin-sales-chart" aria-labelledby="admin-sales-chart-heading">
                  <div className="admin-sales-chart-heading">
                    <div><span>VERIFIED PAYMENTS & SUBSCRIPTIONS</span><h3 id="admin-sales-chart-heading">Payment trends</h3></div>
                    <div className="admin-sales-chart-actions">
                      <span>Live with ledger updates</span>
                      <div>
                        <button
                          className="button button-outline"
                          type="button"
                          disabled={!salesLedgerChartRangeValid || !salesLedgerChartBuckets.length || salesLedgerExportBusy !== null}
                          onClick={() => void exportSalesLedgerChart("excel")}
                        >
                          {salesLedgerExportBusy === "excel" ? "Preparing Excel…" : "Download Excel"}
                        </button>
                        <button
                          className="button button-outline"
                          type="button"
                          disabled={!salesLedgerChartRangeValid || !salesLedgerChartBuckets.length || salesLedgerExportBusy !== null}
                          onClick={() => void exportSalesLedgerChart("pdf")}
                        >
                          {salesLedgerExportBusy === "pdf" ? "Preparing PDF…" : "Download PDF"}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="admin-sales-chart-filters">
                    <label className="field-label">Group by
                      <select className="text-input" value={salesLedgerChartGranularity} onChange={(event) =>
                        setSalesLedgerChartGranularity(event.target.value as SalesLedgerChartGranularity)
                      }>
                        <option value="day">Daily</option>
                        <option value="week">Weekly</option>
                        <option value="month">Monthly</option>
                        <option value="year">Yearly</option>
                      </select>
                    </label>
                    <label className="field-label">From
                      <input className="text-input" type="date" value={salesLedgerChartStartDate} onChange={(event) =>
                        setSalesLedgerChartStartDate(event.target.value)
                      } />
                    </label>
                    <label className="field-label">To
                      <input className="text-input" type="date" value={salesLedgerChartEndDate} onChange={(event) =>
                        setSalesLedgerChartEndDate(event.target.value)
                      } />
                    </label>
                    <label className="field-label">Currency
                      <select className="text-input" value={salesLedgerChartCurrency} onChange={(event) =>
                        setSalesLedgerChartCurrency(event.target.value as Currency)
                      }>
                        <option value="TZS">TZS</option>
                        <option value="USD">USD</option>
                      </select>
                    </label>
                  </div>
                  {salesLedgerExportError && <p className="admin-ledger-error" role="alert">{salesLedgerExportError}</p>}
                  <div className="admin-sales-chart-legend" aria-label="Chart series">
                    {salesLedgerChartMetrics.map((metric) => <span className={`admin-sales-chart-legend-item is-${metric.key}`} key={metric.key}>
                      <span aria-hidden="true" />{metric.label}
                    </span>)}
                  </div>
                  {!salesLedgerChartStartDate || !salesLedgerChartEndDate
                    ? <p className="admin-sales-chart-empty" role="alert">Choose both a start and end date.</p>
                    : salesLedgerChartStartDate > salesLedgerChartEndDate
                      ? <p className="admin-sales-chart-empty" role="alert">Choose a start date on or before the end date.</p>
                      : salesLedgerChartBuckets.length ? <>
                        <div className="admin-sales-chart-axis-label">Amount ({salesLedgerChartCurrency})</div>
                        <div className="admin-sales-chart-graph" role="group" aria-label={`Grouped verified payments by ${salesLedgerChartGranularity}, ${salesLedgerChartCurrency}`}>
                          <div className="admin-sales-chart-y-axis" aria-hidden="true">
                            {[1, 0.75, 0.5, 0.25, 0].map((ratio) =>
                              <span key={ratio}>{formatLedgerMoney(salesLedgerChartMax * ratio, salesLedgerChartCurrency)}</span>,
                            )}
                          </div>
                          <div className="admin-sales-chart-scroll">
                            <div
                              className="admin-sales-chart-groups"
                              style={{
                                gridTemplateColumns: `repeat(${salesLedgerChartBuckets.length}, minmax(64px, 1fr))`,
                                minWidth: Math.max(560, salesLedgerChartBuckets.length * 72),
                              }}
                            >
                              {salesLedgerChartBuckets.map((bucket) => <div className="admin-sales-chart-group" key={bucket.key}>
                                <div className="admin-sales-chart-bars">
                                  {salesLedgerChartMetrics.map((metric) => {
                                    const value = bucket.values[metric.key];
                                    const selected = selectedSalesLedgerChartPoint?.bucketKey === bucket.key &&
                                      selectedSalesLedgerChartPoint.metric === metric.key;
                                    return <button
                                      className={`admin-sales-chart-bar is-${metric.key}${selected ? " is-selected" : ""}`}
                                      type="button"
                                      key={metric.key}
                                      aria-label={`${metric.label}, ${bucket.label}: ${formatLedgerMoney(value, salesLedgerChartCurrency)}`}
                                      aria-pressed={selected}
                                      title={`${metric.label}: ${formatLedgerMoney(value, salesLedgerChartCurrency)}`}
                                      onClick={() => setSelectedSalesLedgerChartPoint({ bucketKey: bucket.key, metric: metric.key })}
                                    >
                                      <span style={{
                                        height: `${salesLedgerChartMax > 0 ? value / salesLedgerChartMax * 100 : 0}%`,
                                      }} />
                                    </button>;
                                  })}
                                </div>
                                <span className="admin-sales-chart-bucket-label" title={bucket.label}>{bucket.label}</span>
                              </div>)}
                            </div>
                          </div>
                        </div>
                        <p className="admin-sales-chart-selection" aria-live="polite">
                          {selectedSalesLedgerChartBucket && selectedSalesLedgerChartMetric
                            ? <><strong>{selectedSalesLedgerChartBucket.label}</strong> · {selectedSalesLedgerChartMetric.label}: <strong>{formatLedgerMoney(selectedSalesLedgerChartBucket.values[selectedSalesLedgerChartMetric.key], salesLedgerChartCurrency)}</strong></>
                            : "Select a bar to see its exact amount."}
                        </p>
                      </> : <p className="admin-sales-chart-empty">No periods fall within the selected dates.</p>}
                </section>
              </>
              : !adminSalesLedgerError && <p className="admin-ledger-updated">Loading verified sales…</p>}
          </section>
        </section>}
        {activeAdminPanel === "translations" && (role === "admin" || staffCan("translations")) && <section className="admin-translations" aria-labelledby="admin-translations-heading">
          <div className="admin-queue-heading"><div><span>LANGUAGE SETTINGS</span><h2 id="admin-translations-heading">English–Swahili translations</h2></div><strong aria-label={`${pendingTranslationPhrases.length + Object.keys(emailTemplateCatalog).length - emailTemplateTranslations.length} phrases and emails awaiting translation`}>{pendingTranslationPhrases.length + Object.keys(emailTemplateCatalog).length - emailTemplateTranslations.length}</strong></div>
          {role === "admin" && <div className="admin-site-setting">
            <div><strong>Allow visitors to switch to Swahili</strong><span>{siteContentLoaded ? swahiliEnabled ? "The language switch is visible in the visitor menu." : "The language switch is hidden; visitors use English." : "Loading language settings…"}</span></div>
            <button className={`admin-currency-switch${swahiliEnabled ? " is-on" : ""}`} type="button" role="switch" aria-checked={swahiliEnabled} aria-label="Allow visitors to switch to Swahili" disabled={!siteContentLoaded || busyActions.has("swahili-setting")} onClick={() => void updateSwahiliAvailability(!swahiliEnabled)}><span /></button>
          </div>}
          <p className="admin-translation-help">Fixed phrases across the customer interface and customer-facing messages are collected during build. Current homepage headlines and editable welcome-hero text—including slide headlines and descriptions, button labels, and links—are detected from saved settings and appear below until translated. Complete outgoing email subjects and bodies are listed separately below; search for “email” to show every template. When editable text changes, translations for phrases no longer in use are removed. Error messages and accessibility labels are included; user-submitted names and descriptions are not collected. Keep any {"{{valueN}}"} placeholders unchanged in phrase translations and preserve email placeholders exactly.</p>
          <label className="field-label">Search phrases and email templates
            <input className="text-input" type="search" value={translationSearch} onChange={(event) => { setTranslationSearch(event.target.value); setTranslationPendingPage(1); }} />
          </label>
          <div className="admin-translation-pending">
            <div className="admin-queue-heading"><div><span>WAITING FOR SWAHILI</span><h3>English phrases awaiting translation</h3></div><strong>{pendingTranslationPhrases.length}</strong></div>
            {pendingTranslationPhrases.length ? <>
              <div className="admin-translation-list">
                {visiblePendingTranslationPhrases.length ? visiblePendingTranslationPhrases.map((phrase) => (
                  <StaffTaskClaim type="translation_pair" taskId={phrase.taskId} enabled={role === "staff"} controlInChildren onNotice={setNotice} key={phrase.taskId}>
                    {({ canAct, control }) => {
                      const isSelected = selectedTranslationPhrase?.taskId === phrase.taskId;
                      return <article className={`admin-translation-row admin-translation-pending-row${isSelected ? " is-selected" : ""}`}>
                        <div><strong>{phrase.english_phrase}</strong></div>
                        <div className="admin-translation-claim">{control}</div>
                        <button className="button button-dark" type="button" disabled={!canAct || isSelected} onClick={() => {
                          setEditingTranslationId(null);
                          setSelectedTranslationPhrase(phrase);
                          setTranslationForm({ english_phrase: phrase.english_phrase, swahili_phrase: "" });
                        }}>{isSelected ? <><Check size={14} /> Selected</> : "Translate"}</button>
                        {isSelected && <form className="admin-translation-inline-form" onSubmit={(event) => void saveTranslation(event)}>
                          <div className="admin-translation-inline-heading"><strong>Swahili translation for this phrase</strong><span>{phrase.english_phrase}</span></div>
                          <label className="field-label">Swahili translation
                            <textarea className="text-input" rows={2} maxLength={1000} required value={translationForm.swahili_phrase} onChange={(event) => setTranslationForm((current) => ({ ...current, swahili_phrase: event.target.value }))} />
                          </label>
                          <div className="admin-translation-form-actions">
                            <button className="button button-dark" type="submit" disabled={!canAct || busyActions.has("translation-save")}>{busyActions.has("translation-save") ? "Saving…" : "Save translation"}</button>
                            <button className="button button-outline" type="button" onClick={() => { setSelectedTranslationPhrase(null); setTranslationForm({ english_phrase: "", swahili_phrase: "" }); }}>Cancel</button>
                          </div>
                        </form>}
                      </article>;
                    }}
                  </StaffTaskClaim>
                )) : <p className="admin-empty">No pending phrases match your search.</p>}
                {visiblePendingTranslationPhrases.length < filteredPendingTranslationPhrases.length && <button className="button button-outline admin-translation-load-more" type="button" onClick={() => setTranslationPendingPage((current) => current + 1)}>Load more phrases</button>}
              </div>
            </> : <p className="admin-empty">All collected interface phrases have Swahili translations.</p>}
          </div>
          {!selectedTranslationPhrase && (role !== "staff" || editingTranslationId) && <form className="admin-translation-form" onSubmit={(event) => void saveTranslation(event)}>
            <label className="field-label">Complete English interface phrase<input className="text-input" value={translationForm.english_phrase} maxLength={1000} required onChange={(event) => setTranslationForm((current) => ({ ...current, english_phrase: event.target.value }))} /></label>
            <label className="field-label">Swahili translation<input className="text-input" value={translationForm.swahili_phrase} maxLength={1000} required onChange={(event) => setTranslationForm((current) => ({ ...current, swahili_phrase: event.target.value }))} /></label>
            <div className="admin-translation-form-actions"><button className="button button-dark" type="submit" disabled={busyActions.has("translation-save")}>{busyActions.has("translation-save") ? "Saving…" : editingTranslationId ? "Update pair" : "Add pair"}</button>{editingTranslationId && <button className="button button-outline" type="button" onClick={() => { setEditingTranslationId(null); setSelectedTranslationPhrase(null); setTranslationForm({ english_phrase: "", swahili_phrase: "" }); }}>Cancel</button>}</div>
          </form>}
          <div className="admin-translation-pairs">
            <div className="admin-queue-heading"><div><span>ALREADY TRANSLATED</span><h3>English–Swahili pairs</h3></div><strong>{adminTranslationPairs.length}</strong></div>
            {filteredTranslationPairs.length ? <div className="admin-translation-list">{filteredTranslationPairs.map((pair) => <StaffTaskClaim type="translation_pair" taskId={pair.id} enabled={role === "staff"} onNotice={setNotice} key={pair.id}>{({ canAct }) => <article className="admin-translation-row"><div><strong>{pair.english_phrase}</strong><span>{pair.swahili_phrase}</span></div><button className="button button-outline" type="button" disabled={!canAct} onClick={() => { setSelectedTranslationPhrase(null); setEditingTranslationId(pair.id); setTranslationForm({ english_phrase: pair.english_phrase, swahili_phrase: pair.swahili_phrase }); }}>Edit</button><button className="button button-danger" type="button" disabled={!canAct || busyActions.has(`translation-delete-${pair.id}`)} onClick={() => void deleteTranslation(pair)}>{busyActions.has(`translation-delete-${pair.id}`) ? "Deleting…" : "Delete"}</button></article>}</StaffTaskClaim>)}</div>
              : <p className="admin-empty">{adminTranslationPairs.length ? "No translated phrases match this search." : "No translation pairs have been added."}</p>}
          </div>
          <div className="admin-translation-pairs admin-email-translations">
            <div className="admin-queue-heading"><div><span>OUTGOING EMAILS</span><h3>Complete email templates</h3></div><strong>{emailTemplateTranslations.length}/{Object.keys(emailTemplateCatalog).length}</strong></div>
            <p className="admin-translation-help">Each entry includes the complete subject and body. Preserve every {"{{placeholder}}"} exactly in both Swahili fields. Emails to recipients without a saved account preference use English.</p>
            {filteredEmailTemplates.length
              ? <div className="admin-translation-list">{filteredEmailTemplates.map((template) => (
                <StaffTaskClaim type="email_template" taskId={template.key} enabled={role === "staff"} controlInChildren onNotice={setNotice} key={template.key}>
                  {({ canAct, control }) => {
                    const isEditing = editingEmailTemplateKey === template.key;
                    const startEditing = () => {
                      setEditingEmailTemplateKey(template.key);
                      setEmailTranslationForm({
                        swahili_subject: template.translation?.swahili_subject ?? "",
                        swahili_body: template.translation?.swahili_body ?? "",
                      });
                    };
                    return <article className="admin-translation-row admin-email-translation-row">
                      <div className="admin-email-template-copy">
                        <strong>{template.label}</strong>
                        <details open={translationSearch.trim().toLocaleLowerCase() === "email"}>
                          <summary>English subject and complete body</summary>
                          <p><strong>Subject:</strong> {template.subject}</p>
                          <pre className="admin-email-template-body">{template.body}</pre>
                        </details>
                        {template.translation && <details>
                          <summary>Saved Swahili subject and complete body</summary>
                          <p><strong>Subject:</strong> {template.translation.swahili_subject}</p>
                          <pre className="admin-email-template-body">{template.translation.swahili_body}</pre>
                        </details>}
                      </div>
                      <div className="admin-translation-claim">{control}</div>
                      <button className="button button-dark" type="button" disabled={!canAct} onClick={startEditing}>
                        {isEditing ? "Editing" : template.translation ? "Edit translation" : "Translate email"}
                      </button>
                      {template.translation && <button className="button button-danger" type="button" disabled={!canAct || busyActions.has(`email-translation-delete-${template.key}`)} onClick={() => void deleteEmailTemplateTranslation(template.key)}>
                        {busyActions.has(`email-translation-delete-${template.key}`) ? "Deleting…" : "Delete translation"}
                      </button>}
                      {isEditing && <form className="admin-translation-inline-form" onSubmit={(event) => void saveEmailTemplateTranslation(event, template.key)}>
                        <div className="admin-translation-inline-heading"><strong>Swahili email translation</strong><span>{template.label}</span></div>
                        <label className="field-label">Swahili subject
                          <input className="text-input" maxLength={2000} required value={emailTranslationForm.swahili_subject} onChange={(event) => setEmailTranslationForm((current) => ({ ...current, swahili_subject: event.target.value }))} />
                        </label>
                        <label className="field-label">Complete Swahili email body
                          <textarea className="text-input" rows={12} maxLength={30000} required value={emailTranslationForm.swahili_body} onChange={(event) => setEmailTranslationForm((current) => ({ ...current, swahili_body: event.target.value }))} />
                        </label>
                        <div className="admin-translation-form-actions">
                          <button className="button button-dark" type="submit" disabled={!canAct || busyActions.has(`email-translation-save-${template.key}`)}>{busyActions.has(`email-translation-save-${template.key}`) ? "Saving…" : "Save email translation"}</button>
                          <button className="button button-outline" type="button" onClick={() => { setEditingEmailTemplateKey(null); setEmailTranslationForm({ swahili_subject: "", swahili_body: "" }); }}>Cancel</button>
                        </div>
                      </form>}
                    </article>;
                  }}
                </StaffTaskClaim>
              ))}</div>
              : <p className="admin-empty">No email templates match this search.</p>}
          </div>
        </section>}
        {activeAdminPanel === "homepage" && (role === "admin" || staffCan("homepage_headlines")) && <section className="admin-homepage-panel" aria-labelledby="admin-homepage-headlines-heading">
          <div className="admin-queue-heading"><div><span>HOMEPAGE DISPLAY</span><h2 id="admin-homepage-headlines-heading">Rotating headline phrases</h2></div><strong>{homepageHeadlines.length}</strong></div>
          <StaffTaskClaim type="homepage_setting" taskId="homepage" enabled={role === "staff"} onNotice={setNotice}>{({ canAct }) => <div>
          <p className="admin-translation-help">Add the regular and highlighted parts separately. The highlighted part uses the homepage’s green accent. Saved phrases scroll continuously across the homepage; if all are deleted, the homepage shows no headline.</p>
          <form className="admin-homepage-font-size" onSubmit={(event) => void saveHomepageHeadlineFontSize(event)}>
            <label className="field-label" htmlFor="admin-homepage-headline-font-size">Headline font size (pixels)
              <input className="text-input" id="admin-homepage-headline-font-size" type="number" min={24} max={72} step={1} required value={homepageHeadlineFontSizeInput} onChange={(event) => setHomepageHeadlineFontSizeInput(event.target.value)} />
            </label>
            <button className="button button-dark" type="submit" disabled={!canAct || !siteContentLoaded || busyActions.has("homepage-headline-font-size") || Number(homepageHeadlineFontSizeInput) === homepageHeadlineFontSize}>{busyActions.has("homepage-headline-font-size") ? "Saving…" : "Save font size"}</button>
            <span>Choose from 24–72 px. On narrow screens, the headline scales down to fit.</span>
          </form>
          <form className="admin-homepage-font-size admin-homepage-headline-speed" onSubmit={(event) => void saveHomepageHeadlineSpeed(event)}>
            <label className="field-label" htmlFor="admin-homepage-headline-speed">Phrase scroll duration (seconds)
              <input className="text-input" id="admin-homepage-headline-speed" type="number" min={10} max={120} step={1} required value={homepageHeadlineSpeedSecondsInput} onChange={(event) => setHomepageHeadlineSpeedSecondsInput(event.target.value)} />
            </label>
            <button className="button button-dark" type="submit" disabled={!canAct || !siteContentLoaded || busyActions.has("homepage-headline-speed") || Number(homepageHeadlineSpeedSecondsInput) === homepageHeadlineSpeedSeconds}>{busyActions.has("homepage-headline-speed") ? "Saving…" : "Save scroll duration"}</button>
            <span>One full loop takes this many seconds. Higher values move more slowly.</span>
          </form>
          {role === "admin" && (siteContentLoaded && welcomeHeroSettings
            ? <AdminWelcomeHeroEditor
                savedSettings={welcomeHeroSettings}
                homepageAnnouncement={homepageAnnouncement}
                hidden={welcomeHeroHidden}
                visibilityDisabled={!siteContentLoaded || busyActions.has("welcome-hero-visibility")}
                onToggleVisibility={(hidden) => void updateWelcomeHeroVisibility(hidden)}
                onSaved={(settings) => {
                  setWelcomeHeroSettings(settings);
                  setNotice("Welcome hero saved.");
                  void refreshAdminTranslations().catch((error) => {
                    setNotice(error instanceof Error
                      ? `Welcome hero saved, but translation phrases could not be refreshed: ${error.message}`
                      : "Welcome hero saved, but translation phrases could not be refreshed.");
                  });
                }}
              />
            : <p className="admin-translation-help">{siteContentLoaded ? "Welcome hero settings are unavailable." : "Loading welcome hero settings…"}</p>)}
          <details className="admin-homepage-announcement-disclosure">
            <summary className="admin-homepage-announcement-toggle">
              <div><strong>Homepage announcement</strong><span>{!siteContentLoaded ? "Loading announcement settings…" : homepageAnnouncement ? "Message is currently displayed" : "No message is displayed"}</span></div>
              <ChevronDown className="admin-homepage-announcement-chevron" size={17} aria-hidden="true" />
            </summary>
            <form className="admin-homepage-announcement-form" onSubmit={(event) => void saveHomepageAnnouncement(event)}>
              <label className="field-label" htmlFor="admin-homepage-announcement">Message</label>
              <textarea className="text-input" id="admin-homepage-announcement" rows={3} maxLength={500} value={homepageAnnouncementDraft} placeholder="The website is under development…" disabled={!canAct} onChange={(event) => { homepageAnnouncementDirty.current = true; setHomepageAnnouncementDraft(event.target.value); }} />
              <div className="admin-homepage-announcement-actions"><span>{homepageAnnouncement ? "Currently displayed on the homepage" : "No homepage announcement is displayed"}</span><button className="button button-outline" type="button" disabled={!canAct || (!homepageAnnouncementDraft && !homepageAnnouncement) || busyActions.has("homepage-announcement-save")} onClick={() => void clearHomepageAnnouncement()}>Clear</button><button className="button button-dark" type="submit" disabled={!canAct || !siteContentLoaded || busyActions.has("homepage-announcement-save") || homepageAnnouncementDraft.trim() === homepageAnnouncement}>Save message</button></div>
            </form>
          </details>
          <form className="admin-homepage-headline-form" onSubmit={(event) => void saveHomepageHeadline(event)}>
            <label className="field-label">Regular phrase<input className="text-input" value={homepageHeadlineForm.mainPhrase} maxLength={120} placeholder="Find your next" onChange={(event) => setHomepageHeadlineForm((current) => ({ ...current, mainPhrase: event.target.value }))} /></label>
            <label className="field-label">Highlighted phrase<input className="text-input" value={homepageHeadlineForm.accentPhrase} maxLength={120} placeholder="good grains." onChange={(event) => setHomepageHeadlineForm((current) => ({ ...current, accentPhrase: event.target.value }))} /></label>
            <button className="button button-dark" type="submit" disabled={!canAct || busyActions.has("homepage-headline-save") || (!homepageHeadlineForm.mainPhrase.trim() && !homepageHeadlineForm.accentPhrase.trim())}>{busyActions.has("homepage-headline-save") ? "Saving…" : "Save phrase"}</button>
          </form>
          {homepageHeadlines.length ? <div className="admin-homepage-headline-list">{homepageHeadlines.map((headline) => <article className="admin-homepage-headline-row" key={headline.id}><div><span>{headline.main_phrase}</span>{headline.main_phrase && headline.accent_phrase ? " " : ""}<em>{headline.accent_phrase}</em></div><button className="button button-danger" type="button" disabled={!canAct || busyActions.has(`homepage-headline-delete-${headline.id}`)} onClick={() => void deleteHomepageHeadline(headline)}>{busyActions.has(`homepage-headline-delete-${headline.id}`) ? "Deleting…" : "Delete"}</button></article>)}</div> : <p className="admin-empty">No homepage phrases have been saved.</p>}
          </div>}</StaffTaskClaim>
        </section>}
        {activeAdminPanel === "marketplace-mode" && role === "admin" && <section className="admin-marketplace-cards-panel" aria-labelledby="admin-marketplace-mode-heading">
          <div className="admin-queue-heading"><div><span>MARKETPLACE OPERATIONS</span><h2 id="admin-marketplace-mode-heading">Marketplace trading mode</h2></div></div>
          <p className="admin-translation-help">Pause new platform transactions to let buyers and sellers arrange trades directly. Existing carts and orders remain accessible for cleanup and completion. My Submissions and post management stay available.</p>
          <div className="admin-account-controls">
            <div className="admin-account-control-row">
              <div><strong>Disable platform transactions</strong><span>{!siteContentLoaded ? "Loading marketplace settings…" : marketplaceTransactionsDisabled ? "Add to cart, checkout, and new private offers are paused." : "Marketplace checkout and private offers are enabled."}</span></div>
              <button className={`admin-currency-switch${marketplaceTransactionsDisabled ? " is-on" : ""}`} type="button" role="switch" aria-checked={marketplaceTransactionsDisabled} aria-label="Disable platform transactions" disabled={!siteContentLoaded || busyActions.has("marketplace-transactions-setting")} onClick={() => void updateMarketplaceMode("marketplaceTransactionsDisabled", !marketplaceTransactionsDisabled)}><span /></button>
            </div>
            <div className="admin-account-control-row">
              <div><strong>Show contact details to subscribed users</strong><span>{!siteContentLoaded ? "Loading contact-sharing settings…" : marketplaceContactDetailsEnabled ? "Effective only when platform transactions are disabled; active subscribers can see contacts." : "Seller and buyer contact details remain hidden."}</span></div>
              <button className={`admin-currency-switch${marketplaceContactDetailsEnabled ? " is-on" : ""}`} type="button" role="switch" aria-checked={marketplaceContactDetailsEnabled} aria-label="Show marketplace contact details to subscribers" disabled={!siteContentLoaded || busyActions.has("marketplace-contact-setting")} onClick={() => void updateMarketplaceMode("marketplaceContactDetailsEnabled", !marketplaceContactDetailsEnabled)}><span /></button>
            </div>
          </div>
          <p className="admin-translation-help">Contact details are returned only to signed-in users with an active subscription when both switches enable direct-contact mode. Existing orders are never hidden by this setting.</p>
        </section>}
        {activeAdminPanel === "marketplace-cards" && role === "admin" && <section className="admin-marketplace-cards-panel" aria-labelledby="admin-marketplace-cards-heading">
          <div className="admin-queue-heading"><div><span>MARKETPLACE DESIGN</span><h2 id="admin-marketplace-cards-heading">Seller and buyer cards</h2></div></div>
          {siteContentLoaded
            ? <>
              <div className="admin-card-columns-settings">
                <div className="admin-queue-heading"><div><span>MARKETPLACE LAYOUT</span><h3>Cards per row or column</h3></div></div>
                <p className="admin-translation-help">Seller listings fill down each column, then continue in the next column to the right. Buyer requests continue down each column. Set each layout independently; the minimum is one card.</p>
                <div className="admin-card-columns-forms">
                  <form className="admin-card-columns-form" onSubmit={(event) => void saveCardsPerColumn("seller", event)}>
                    <label className="field-label" htmlFor="admin-seller-cards-per-column">Seller cards per column
                      <input className="text-input" id="admin-seller-cards-per-column" type="number" min={1} step={1} required value={sellerCardsPerColumnInput} onChange={(event) => setSellerCardsPerColumnInput(event.target.value)} />
                    </label>
                    <button className="button button-dark" type="submit" disabled={!siteContentLoaded || busyActions.has("seller-cards-per-column") || Number(sellerCardsPerColumnInput) === sellerCardsPerColumn}>{busyActions.has("seller-cards-per-column") ? "Saving…" : "Save seller layout"}</button>
                  </form>
                  <form className="admin-card-columns-form" onSubmit={(event) => void saveCardsPerColumn("buyer", event)}>
                    <label className="field-label" htmlFor="admin-buyer-cards-per-column">Buyer cards per column
                      <input className="text-input" id="admin-buyer-cards-per-column" type="number" min={1} step={1} required value={buyerCardsPerColumnInput} onChange={(event) => setBuyerCardsPerColumnInput(event.target.value)} />
                    </label>
                    <button className="button button-dark" type="submit" disabled={!siteContentLoaded || busyActions.has("buyer-cards-per-column") || Number(buyerCardsPerColumnInput) === buyerCardsPerColumn}>{busyActions.has("buyer-cards-per-column") ? "Saving…" : "Save buyer layout"}</button>
                  </form>
                </div>
              </div>
              <AdminMarketplaceCardSettingsEditor
                savedSettings={marketplaceCardAppearance}
                saving={busyActions.has("marketplace-card-appearance")}
                directContactMode={marketplaceTransactionsDisabled && marketplaceContactDetailsEnabled}
                onSave={saveMarketplaceCardAppearance}
              />
            </>
            : <p className="admin-translation-help">Loading marketplace card settings…</p>}
        </section>}
        {activeAdminPanel === "accounts" && (role === "admin" || staffCan("accounts")) && <section className="admin-accounts" aria-labelledby="admin-accounts-heading">
          <div className="admin-queue-heading"><div><span>WEBSITE USERS</span><h2 id="admin-accounts-heading">Accounts</h2></div><strong>{pendingLicenceAccountCount}</strong></div>
          <div className="admin-account-controls">
            {role === "admin" && <>
            <div className="admin-account-control-row">
              <div><strong>Account creation</strong><span>{!siteContentLoaded ? "Loading account settings…" : accountCreationDisabled ? "New account creation is suspended." : "New account creation is enabled."}</span></div>
              <button className={`admin-currency-switch${accountCreationDisabled ? " is-on" : ""}`} type="button" role="switch" aria-checked={accountCreationDisabled} aria-label="Suspend new account creation" disabled={!siteContentLoaded || busyActions.has("account-creation-setting")} onClick={() => void updateAccountCreationAvailability(!accountCreationDisabled)}><span /></button>
            </div>
            <div className="admin-account-control-row">
              <div><strong>User sign-in</strong><span>{!siteContentLoaded ? "Loading sign-in settings…" : nonAdminSignInDisabled ? "Non-administrator sign-in is suspended." : "User sign-in is enabled."}</span></div>
              <button className={`admin-currency-switch${nonAdminSignInDisabled ? " is-on" : ""}`} type="button" role="switch" aria-checked={nonAdminSignInDisabled} aria-label="Suspend non-administrator sign-in" disabled={!siteContentLoaded || busyActions.has("non-admin-signin-setting")} onClick={() => void updateNonAdminSignInAvailability(!nonAdminSignInDisabled)}><span /></button>
            </div>
            <div className="admin-account-control-row">
              <div><strong>Sign out all users</strong><span>{signOutAllUsersAction ? "Ending all user sessions…" : "Ends every normal user session; admin stays signed in."}</span></div>
              <button className={`admin-currency-switch${signOutAllUsersAction ? " is-on" : ""}`} type="button" role="switch" aria-checked={signOutAllUsersAction} aria-label="Sign out all users" disabled={!siteContentLoaded || busyActions.has("sign-out-all-users")} onClick={() => void signOutAllUsers()}><span /></button>
            </div>
            </>}
          </div>
          <label className="admin-account-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label={role === "admin" ? "Search accounts by name, username, email, or ID" : "Search accounts by name, username, or ID"} placeholder={role === "admin" ? "Search name, username, email, or ID" : "Search name, username, or ID"} value={accountSearch} onChange={(event) => { setAccountSearch(event.target.value); if (accountListRef.current) accountListRef.current.scrollTop = 0; }} /></label>
          <div className="admin-account-filters" aria-label="Filter accounts">
            {([
              ["all", "All"],
              ["individual_trader", "Individual traders"],
              ["farmer_producer", "Farmers/producers"],
              ["company", "Companies"],
              ["active", "Active"],
              ["deactivated", "Deactivated"],
              ["approvedLicence", "Approved licence"],
              ["subscribed", "Subscribed"],
              ["notSubscribed", "Not subscribed"],
              ["noApprovedLicence", "No approved licence"],
              ["licencePending", "Licence pending"],
            ] as const).map(([value, label]) => <button className={accountFilter === value ? "is-selected" : ""} type="button" key={value} aria-pressed={accountFilter === value} onClick={() => { setAccountFilter(value); setAccountPage(1); if (accountListRef.current) accountListRef.current.scrollTop = 0; }}>{label}</button>)}
            {role === "admin" && <button className={accountFilter === "accountTypeChangePending" ? "is-selected" : ""} type="button" aria-pressed={accountFilter === "accountTypeChangePending"} onClick={() => { setAccountFilter("accountTypeChangePending"); setAccountPage(1); if (accountListRef.current) accountListRef.current.scrollTop = 0; }}>
              Type change pending ({pendingAccountTypeChangeCount})
            </button>}
          </div>
          {accountPageStatus === "loading" ? <p className="admin-empty">Loading accounts…</p>
            : accountPageStatus === "error" && !websiteAccounts.length ? <p className="admin-empty">Could not load website accounts.</p>
            : websiteAccountsTotalCount > 0 ? <>
            <div className="admin-account-list-scroll" ref={accountListRef}><div className="admin-account-list">{visibleWebsiteAccounts.map((account) => {
            const totalPosts = account.listings.total + account.buying_requests.total;
            const accountCertificates = adminCertificates.filter((certificate) => certificate.website_user_id === account.id);
            const pendingAccountCertificates = accountCertificates.filter((certificate) => certificate.status === "pending");
            const approvedAccountCertificates = accountCertificates.filter((certificate) => certificate.status === "approved");
            const displayedApprovedCertificate = approvedAccountCertificates.find((certificate) => certificate.kind === "dealer") ?? approvedAccountCertificates[0];
            const busy = busyAccountId === account.id;
            const typeChangeRequest = account.account_type_change_request;
            const typeChangeReviewKey = typeChangeRequest ? `account-type-change-${typeChangeRequest.id}` : "";
            return <details className="admin-account-disclosure" key={account.id}>
              <summary className="admin-account-summary">
              <span className="admin-account-summary-identity"><strong>{account.account_type === "company" ? account.company_name || account.display_name : account.display_name}</strong><span className="admin-account-identity-line"><small>{account.username}</small><small className={`admin-account-type-badge${account.account_type === "company" ? " is-company" : ""}`}>{account.account_type === "company" ? "Company" : account.account_type === "farmer_producer" ? "Farmer/Producer" : "Individual Trader"}</small></span></span>
                <span className="admin-account-summary-statuses">
                  <span className={`admin-account-status ${account.is_active ? "is-active" : "is-inactive"}`}>{account.is_active ? "Active" : "Deactivated"}</span>
                  <span className={`admin-account-status ${account.subscription ? "is-subscribed" : "is-not-subscribed"}`}>{account.subscription ? "Subscribed" : "Not subscribed"}</span>
                  <span className={`admin-account-status ${approvedAccountCertificates.length || account.account_type === "farmer_producer" ? "is-license-approved" : "is-license-unavailable"}`}>{approvedAccountCertificates.length ? "Approved licence" : account.account_type === "farmer_producer" ? "Licence exempt" : "No approved licence"}</span>
                  {pendingAccountCertificates.length > 0 && <span className="admin-account-status is-license-pending">Licence pending</span>}
                  {account.account_type_change_request?.status === "pending" && <span className="admin-account-status is-account-type-change-pending">Type change pending</span>}
                </span>
                <ChevronDown className="admin-account-disclosure-chevron" size={16} aria-hidden="true" />
              </summary>
              <StaffTaskClaim type="website_account" taskId={account.id} enabled={role === "staff"} onNotice={setNotice}>{({ canAct }) => <article className="admin-account-row">
              {role === "admin" && account.account_type === "company" && <div className="admin-account-company-details">
                <strong>Company information</strong>
                <small><strong>Company Name:</strong> {account.company_name || account.display_name}</small>
                <small><strong>Representative Name:</strong> {account.company_representative_name || "Not recorded"}</small>
                <small><strong>Registration Number:</strong> {account.company_registration_number || "Not recorded"}</small>
                <small><strong>Company Location:</strong> {[account.delivery_country, account.delivery_region, account.delivery_district, account.delivery_address].filter(Boolean).join(", ") || "Not recorded"}</small>
              </div>}
              {role === "admin" && <div className="admin-account-contact-details">
                <small><strong>Phone:</strong> {account.phone || "No phone number"}</small>
                <small><strong>Email:</strong> {account.email || "Not recorded"}</small>
                {account.account_type !== "company" && <>
                  <small><strong>Middle name:</strong> {account.middle_name || "Not recorded"}</small>
                  <small><strong>Sex:</strong> {account.sex === "prefer_not_to_say" ? "Prefer not to say" : account.sex ? account.sex === "male" ? "Male" : "Female" : "Not recorded"}</small>
                  <small><strong>NIDA NIN:</strong> {account.nin || "Not recorded"}</small>
                  <small><strong>Address:</strong> {
                    [account.delivery_address, account.delivery_district, account.delivery_region, account.delivery_country]
                      .map((part) => part?.trim())
                      .filter((part): part is string => Boolean(part))
                      .join(", ") || "Not recorded"
                  }</small>
                </>}
              </div>}
              {role === "admin" && typeChangeRequest && <section className="admin-account-type-change-request">
                <div className="admin-account-type-change-heading">
                  <strong>Account type change request</strong>
                  <span className={`admin-account-type-change-status is-${typeChangeRequest.status}`}>{typeChangeRequest.status === "pending" ? "Pending review" : typeChangeRequest.status === "approved" ? "Approved" : typeChangeRequest.status === "rejected" ? "Rejected" : "Cancelled"}</span>
                </div>
                <div className="admin-account-type-change-details">
                  {typeChangeRequest.status === "approved" ? <>
                    <span>Previous account type: {getWebsiteAccountTypeLabel(typeChangeRequest.current_account_type)}</span>
                    <span>Current account type: {getWebsiteAccountTypeLabel(typeChangeRequest.requested_account_type)}</span>
                    <span>Approved on: {typeChangeRequest.reviewed_at
                      ? `${formatTanzaniaDateTime(typeChangeRequest.reviewed_at)} Tanzania time`
                      : "Approval date unavailable."}</span>
                  </> : <>
                    <span>Current account type: {getWebsiteAccountTypeLabel(typeChangeRequest.current_account_type)}</span>
                    <span>Requested account type: {getWebsiteAccountTypeLabel(typeChangeRequest.requested_account_type)}</span>
                    {typeChangeRequest.status === "rejected" && <span>Rejected on: {typeChangeRequest.reviewed_at
                      ? `${formatTanzaniaDateTime(typeChangeRequest.reviewed_at)} Tanzania time`
                      : "Decision date unavailable."}</span>}
                    {typeChangeRequest.status === "cancelled" && <span>Cancelled on: {typeChangeRequest.cancelled_at
                      ? `${formatTanzaniaDateTime(typeChangeRequest.cancelled_at)} Tanzania time`
                      : "Decision date unavailable."}</span>}
                  </>}
                  <span>Reason for change: {typeChangeRequest.reason}</span>
                  {typeChangeRequest.requested_account_type === "company"
                    ? <div><strong>Requested company details</strong>
                      <span>Company name: {typeChangeRequest.requested_company_name}</span>
                      <span>Registration number: {typeChangeRequest.requested_company_registration_number}</span>
                      <span>Representative: {typeChangeRequest.requested_company_representative_name}</span>
                    </div>
                    : typeChangeRequest.requested_display_name && <div><strong>Requested personal details</strong>
                      <span>Account name: {typeChangeRequest.requested_display_name}</span>
                      {typeChangeRequest.requested_sex && <span>Sex: {typeChangeRequest.requested_sex === "prefer_not_to_say" ? "Prefer not to say" : typeChangeRequest.requested_sex === "male" ? "Male" : "Female"}</span>}
                      <span>NIN: {typeChangeRequest.requested_nin}</span>
                    </div>}
                </div>
                {typeChangeRequest.status === "pending"
                  ? <div className="admin-account-type-change-review">
                    <label className="field-label">Rejection reason (required)
                      <textarea className="text-input" rows={2} maxLength={1000} value={accountTypeChangeReviewMessages[typeChangeRequest.id] ?? ""} onChange={(event) => setAccountTypeChangeReviewMessages((current) => ({ ...current, [typeChangeRequest.id]: event.target.value }))} />
                    </label>
                    <div className="admin-account-actions">
                      <button className="button button-dark" type="button" disabled={busyActions.has(typeChangeReviewKey)} onClick={() => void withProgress(typeChangeReviewKey, () => reviewWebsiteAccountTypeChangeRequest(typeChangeRequest, true))}>
                        {busyActions.has(typeChangeReviewKey) ? "Approving…" : "Approve account type change"}
                      </button>
                      <button className="button button-outline" type="button" disabled={busyActions.has(typeChangeReviewKey) || !(accountTypeChangeReviewMessages[typeChangeRequest.id] ?? "").trim()} onClick={() => void withProgress(typeChangeReviewKey, () => reviewWebsiteAccountTypeChangeRequest(typeChangeRequest, false))}>
                        {busyActions.has(typeChangeReviewKey) ? "Rejecting…" : "Reject request"}
                      </button>
                    </div>
                  </div>
                  : typeChangeRequest.review_message && <small>Admin response: {typeChangeRequest.review_message}</small>}
              </section>}
              <div className="admin-account-counts">
                <span><strong>{totalPosts}</strong> total posted</span>
                <span>Selling: <strong>{account.listings.total}</strong> ({account.listings.pending} pending · {account.listings.approved} approved · {account.listings.rejected} rejected)</span>
                <span>Buying: <strong>{account.buying_requests.total}</strong> ({account.buying_requests.pending} pending · {account.buying_requests.approved} approved · {account.buying_requests.rejected} rejected)</span>
                <div className="admin-account-bank-details">
                  <strong>Payout information</strong>
                  {account.primary_payout_method ? <>
                    <span>Primary method: {account.primary_payout_method.method_type === "bank" ? "Bank Account" : account.primary_payout_method.method_type === "mobile_money" ? "Mobile Money" : "Lipa Number"}</span>
                    <span>Provider: {account.primary_payout_method.provider}</span>
                    <span>Account Name: {account.primary_payout_method.account_name}</span>
                    <span>Account / Phone Number: {account.primary_payout_method.account_number}</span>
                    {account.primary_payout_method.reference_number && <span>Payment Reference Number: {account.primary_payout_method.reference_number}</span>}
                    {account.bank_info_added_at && <span>Date Added: {new Date(account.bank_info_added_at).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })} Tanzania time</span>}
                  </> : account.bank_info_added_at ? <>
                    <span>Bank Name: {account.bank_name}</span>
                    <span>Account Number: {account.bank_account_number}</span>
                    <span>Account Holder Name: {account.bank_account_holder_name}</span>
                    <span>Date Added: {new Date(account.bank_info_added_at).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" })} Tanzania time</span>
                  </> : <span>No payout method saved.</span>}
                  <div className="admin-account-edit-permissions">
                    <div className="admin-account-edit-permission">
                      <div><strong>One-time payout edit</strong><span>{account.bank_info_edit_unlocked ? "Enabled; automatically locks after the user saves." : "Disabled; the six-month lock applies."}</span></div>
                      <button className={`admin-currency-switch${account.bank_info_edit_unlocked ? " is-on" : ""}`} type="button" role="switch" aria-checked={account.bank_info_edit_unlocked} aria-label={`Allow one payout information update for ${account.username}`} disabled={!canAct || busy || busyActions.has(`account-${account.id}-bank-edit`)} onClick={() => void withProgress(`account-${account.id}-bank-edit`, () => updateWebsiteAccountBankEditPermission(account, !account.bank_info_edit_unlocked))}><span /></button>
                    </div>
                    <div className="admin-account-edit-permission">
                      <div><strong>One-time email edit</strong><span>{account.email_edit_unlocked ? "Enabled; locks after the new email is verified." : "Disabled; an admin must enable it."}</span></div>
                      <button className={`admin-currency-switch${account.email_edit_unlocked ? " is-on" : ""}`} type="button" role="switch" aria-checked={account.email_edit_unlocked} aria-label={`Allow one email address update for ${account.username}`} disabled={!canAct || busy || busyActions.has(`account-${account.id}-email-edit`)} onClick={() => void withProgress(`account-${account.id}-email-edit`, () => updateWebsiteAccountContactEditPermission(account, "email", !account.email_edit_unlocked))}><span /></button>
                    </div>
                    <div className="admin-account-edit-permission">
                      <div><strong>One-time phone edit</strong><span>{account.phone_edit_unlocked ? "Enabled; automatically locks after the user saves." : "Disabled; an admin must enable it."}</span></div>
                      <button className={`admin-currency-switch${account.phone_edit_unlocked ? " is-on" : ""}`} type="button" role="switch" aria-checked={account.phone_edit_unlocked} aria-label={`Allow one phone number update for ${account.username}`} disabled={!canAct || busy || busyActions.has(`account-${account.id}-phone-edit`)} onClick={() => void withProgress(`account-${account.id}-phone-edit`, () => updateWebsiteAccountContactEditPermission(account, "phone", !account.phone_edit_unlocked))}><span /></button>
                    </div>
                    {role === "admin" && <div className="admin-account-edit-permission">
                      <div><strong>One-time account type change request</strong><span>{account.account_type_change_request_unlocked ? "Enabled; automatically locks after the user submits a request." : "Disabled; an admin must enable it."}</span></div>
                      <button className={`admin-currency-switch${account.account_type_change_request_unlocked ? " is-on" : ""}`} type="button" role="switch" aria-checked={account.account_type_change_request_unlocked ?? false} aria-label={`Allow one account type change request for ${account.username}`} disabled={!canAct || busy || account.account_type_change_request?.status === "pending" || busyActions.has(`account-${account.id}-type-change-permission`)} onClick={() => void withProgress(`account-${account.id}-type-change-permission`, () => updateWebsiteAccountTypeChangePermission(account, !account.account_type_change_request_unlocked))}><span /></button>
                    </div>}
                  </div>
                </div>
                {account.subscription && <span className="admin-account-subscription-details">
                  <strong>Subscription:</strong> {account.subscription.months} month{account.subscription.months === 1 ? "" : "s"} · Starts {formatTanzaniaDateTime(account.subscription.starts_at)} Tanzania time · Ends {formatTanzaniaDateTime(account.subscription.expires_at)} Tanzania time
                </span>}
              </div>
              <div className="admin-account-status-group">
                {pendingAccountCertificates.length > 0 && <button className="admin-account-status is-license-pending" type="button" aria-label={`Open pending licences for ${account.display_name}`} onClick={() => {
                  const panel = document.getElementById(`account-certificates-${account.id}`);
                  if (panel instanceof HTMLDetailsElement) {
                    panel.open = true;
                    panel.scrollIntoView({ behavior: "smooth", block: "center" });
                  }
                }}>Licence pending</button>}
                {displayedApprovedCertificate ? <a className="admin-account-status is-license-approved" href={displayedApprovedCertificate.signed_url} target="_blank" rel="noreferrer" aria-label={`Open approved ${getAccountLicenceLabel(account.account_type).toLowerCase()} for ${account.display_name}`} title={`Approved ${getAccountLicenceLabel(account.account_type).toLowerCase()}`}>Approved licence</a> : <span className={`admin-account-status ${account.account_type === "farmer_producer" ? "is-license-approved" : "is-license-unavailable"}`}>{account.account_type === "farmer_producer" ? "Licence exempt" : "No approved licence"}</span>}
                <span className={`admin-account-status ${account.is_active ? "is-active" : "is-inactive"}`}>{account.is_active ? "Active" : "Inactive"}</span>
                <span className={`admin-account-status ${account.subscription ? "is-subscribed" : "is-not-subscribed"}`}>{account.subscription ? "Subscribed" : "Not subscribed"}</span>
              </div>
              <div className="admin-account-actions">
                <button className="button button-outline" type="button" disabled={!canAct || !staffCanAccountStatus || busy || account.is_active} title={!staffCanAccountStatus ? "This staff role does not have account status permission." : undefined} onClick={() => void withProgress(`account-${account.id}-activate`, () => updateWebsiteAccount(account, true))}>{busyActions.has(`account-${account.id}-activate`) ? "Activating…" : "Activate"}</button>
                <button className="button button-outline" type="button" disabled={!canAct || !staffCanAccountStatus || busy || !account.is_active} title={!staffCanAccountStatus ? "This staff role does not have account status permission." : undefined} onClick={() => void withProgress(`account-${account.id}-deactivate`, () => updateWebsiteAccount(account, false))}>{busyActions.has(`account-${account.id}-deactivate`) ? "Deactivating…" : "Deactivate"}</button>
                <button className="button button-danger" type="button" disabled={!canAct || !staffCanAccountDeletion || busy} title={!staffCanAccountDeletion ? "This staff role does not have account deletion permission." : undefined} onClick={() => void withProgress(`account-${account.id}-delete`, () => deleteWebsiteAccount(account))}>{busyActions.has(`account-${account.id}-delete`) ? "Deleting…" : "Delete"}</button>
              </div>
              {role === "staff" && (!staffCanAccountStatus || !staffCanAccountDeletion) && <small className="admin-account-permission-note">
                {!staffCanAccountStatus && "Activation/deactivation is disabled for this staff role. "}
                {!staffCanAccountDeletion && "Account deletion is disabled for this staff role."}
              </small>}
              {pendingAccountCertificates.length > 0 && <details className="admin-account-certificates" id={`account-certificates-${account.id}`}>
                <summary className="admin-account-certificates-toggle"><span>Pending licences</span><strong>{pendingAccountCertificates.length}</strong><ChevronDown className="admin-submission-chevron" size={16} /></summary>
                <div className="admin-account-certificate-list">{pendingAccountCertificates.map((certificate) => <StaffTaskClaim type="certificate_review" taskId={certificate.id} enabled={role === "staff"} onNotice={setNotice} key={certificate.id}>{({ canAct }) => <article className="admin-account-certificate">
                  <div className="admin-review-title"><div><span>{getAccountLicenceLabel(certificate.account?.account_type ?? account.account_type).toUpperCase()}</span><h3>{certificate.account?.display_name ?? account.display_name}</h3></div><span className="submission-status status-pending">Pending</span></div>
                  <a className="certificate-file-link" href={certificate.signed_url} target="_blank" rel="noreferrer">Review {certificate.file_name}</a>
                  <textarea className="review-message" aria-label={`Rejection reason for ${certificate.file_name}`} placeholder="Reason for rejection (required to reject)" value={certificateRejectionMessages[certificate.id] ?? ""} disabled={!canAct} onChange={(event) => setCertificateRejectionMessages((current) => ({ ...current, [certificate.id]: event.target.value }))} />
                  <div className="submission-actions"><button className="button button-dark" type="button" disabled={!canAct || busyCertificate === certificate.id} onClick={() => void withProgress(`certificate-${certificate.id}-verify`, () => reviewCertificate(certificate, true))}>{busyActions.has(`certificate-${certificate.id}-verify`) ? "Verifying…" : "Verify"}</button><button className="button button-outline" type="button" disabled={!canAct || busyCertificate === certificate.id || !certificateRejectionMessages[certificate.id]?.trim()} onClick={() => void withProgress(`certificate-${certificate.id}-reject`, () => reviewCertificate(certificate, false))}>{busyActions.has(`certificate-${certificate.id}-reject`) ? "Rejecting…" : "Reject"}</button></div>
                </article>}</StaffTaskClaim>)}</div>
              </details>}
              </article>}</StaffTaskClaim>
            </details>;
          })}</div></div>
            <div className="admin-account-pagination">
              <span>{`Showing ${(activeAccountPage - 1) * accountPageSize + 1}–${Math.min(activeAccountPage * accountPageSize, websiteAccountsTotalCount)} of ${websiteAccountsTotalCount} accounts`}</span>
              <div><button className="button button-outline" type="button" disabled={activeAccountPage <= 1} onClick={() => { setAccountPage((current) => Math.max(1, current - 1)); if (accountListRef.current) accountListRef.current.scrollTop = 0; }}>Previous</button><span>Page {activeAccountPage} of {accountPageCount}</span><button className="button button-outline" type="button" disabled={activeAccountPage >= accountPageCount} onClick={() => { setAccountPage((current) => Math.min(accountPageCount, current + 1)); if (accountListRef.current) accountListRef.current.scrollTop = 0; }}>Next</button></div>
            </div>
          </> : accountFilter !== "all" || accountSearchQuery ? <p className="admin-empty">No accounts match the selected filters{accountSearchQuery ? ` and “${accountSearchQuery}”` : ""}.</p> : <p className="admin-empty">No website accounts have been created.</p>}
        </section>}
        {activeAdminPanel === "orders" && staffCanOrders && <AdminMarketplaceOrders key="orders" initialFilter={role === "staff" ? "processing" : "needs_action"} onNotice={setNotice} marketplaceOrdersNeedingAction={marketplaceOrdersNeedingAction} staffPermissions={role === "staff" ? staffPermissions : undefined} staffScope={role === "staff" ? "processing" : undefined} />}
        {activeAdminPanel === "order-disputes" && role === "staff" && staffCanDisputes && <AdminMarketplaceOrders key="order-disputes" onNotice={setNotice} marketplaceOrdersNeedingAction={marketplaceOrdersNeedingAction} staffPermissions={staffPermissions} staffScope="disputes" initialFilter="disputes" />}
        {activeAdminPanel === "buyer-refunds" && role === "staff" && staffCanRefunds && <AdminMarketplaceOrders key="buyer-refunds" onNotice={setNotice} marketplaceOrdersNeedingAction={marketplaceOrdersNeedingAction} staffPermissions={staffPermissions} staffScope="refunds" initialFilter="refund_due" />}
        {activeAdminPanel === "delivery" && role === "staff" && staffCan("delivery_confirmation") && <StaffOrderQueue onNotice={setNotice} />}
        {activeAdminPanel === "staff" && role === "admin" && <AdminStaffManagement onNotice={setNotice} />}
        {activeAdminPanel === "order-time-limits" && role === "admin" && <AdminOrderTimeLimits onNotice={setNotice} />}
        {activeAdminPanel === "footer-contact" && role === "admin" && <AdminFooterContact onNotice={setNotice} onSaved={(contact) => { setFooterContact(contact); setFooterContactError(""); }} />}
        {activeAdminPanel === "about" && role === "admin" && <AdminAboutPage onNotice={setNotice} />}
        {activeAdminPanel === "payment-instructions" && role === "admin" && <AdminPaymentInstructions onNotice={setNotice} />}
        {activeAdminPanel === "user-guide" && role === "admin" && <AdminUserGuide section="guide" onNotice={setNotice} />}
        {activeAdminPanel === "faq" && role === "admin" && <AdminUserGuide section="faq" onNotice={setNotice} />}
        {activeAdminPanel === "terms" && role === "admin" && <AdminLegalDocuments section="terms" onNotice={setNotice} />}
        {activeAdminPanel === "privacy-security" && role === "admin" && <AdminLegalDocuments section="privacySecurity" onNotice={setNotice} />}
        {activeAdminPanel === "subscriptions" && (role === "admin" || staffCan("subscription_payment_confirmations")) && <section className="admin-subscriptions" aria-labelledby="admin-subscriptions-heading">
          <div className="admin-queue-heading"><div><span>SELLER AND BUYER ACCESS</span><h2 id="admin-subscriptions-heading">{role === "admin" ? "Seller/buyer subscription" : "Subscription Payment Confirmations"}</h2></div><button className="button button-outline" type="button" disabled={busyActions.has("subscription-refresh")} onClick={() => void withProgress("subscription-refresh", async () => { try { await refreshAdminSubscriptions(); } catch (error) { setNotice(error instanceof Error ? error.message : "Could not refresh subscriptions."); } })}><RefreshCw size={14} /> Refresh</button></div>
          {role === "admin" && <details className="admin-subscription-plan-settings">
            <summary className="admin-subscription-plan-settings-summary">
              <span><span>PLAN MANAGEMENT</span><strong>Manage subscription plans</strong></span>
              <span>{subscriptionPlans.length} saved plan{subscriptionPlans.length === 1 ? "" : "s"}<span className="admin-subscription-plan-settings-toggle" aria-hidden="true" /></span>
            </summary>
            <div className="admin-subscription-plan-settings-content">
              <p className="admin-subscription-help">Plans use calendar months in Tanzania time, not fixed 30-day periods. For example, a one-month plan confirmed at 10:00 on 12 December expires at 10:00 on 11 January. Saving a duration that already exists updates its price; previous subscriptions keep their original price and duration.</p>
              <form className="admin-subscription-plan-form" onSubmit={(event) => void saveSubscriptionPlan(event)}>
                <label className="field-label">Months<input className="text-input" type="number" name="months" min="1" max="120" step="1" required value={subscriptionPlanForm.months} onChange={(event) => setSubscriptionPlanForm((current) => ({ ...current, months: event.target.value }))} /></label>
                <label className="field-label">Amount in TSh<input className="text-input" type="number" name="price_tzs" min="0.01" step="0.01" required value={subscriptionPlanForm.price_tzs} onChange={(event) => setSubscriptionPlanForm((current) => ({ ...current, price_tzs: event.target.value }))} /></label>
                <label className="field-label">Amount in USD<input className="text-input" type="number" name="price_usd" min="0.01" step="0.01" required value={subscriptionPlanForm.price_usd} onChange={(event) => setSubscriptionPlanForm((current) => ({ ...current, price_usd: event.target.value }))} /></label>
                <div className="admin-subscription-plan-actions"><button className="button button-dark" type="submit" disabled={busyActions.has("subscription-plan-save")}>{busyActions.has("subscription-plan-save") ? "Saving…" : editingSubscriptionPlanId ? "Update plan" : "Save plan"}</button>{editingSubscriptionPlanId && <button className="button button-outline" type="button" onClick={() => { setEditingSubscriptionPlanId(null); setSubscriptionPlanForm({ months: "", price_tzs: "", price_usd: "" }); }}>Cancel</button>}</div>
              </form>
              <div className="admin-subscription-plans">
                <div className="admin-queue-heading"><div><span>AVAILABLE PLANS</span><h3>Saved durations</h3></div><strong>{subscriptionPlans.length}</strong></div>
                {subscriptionPlans.length ? <div className="admin-subscription-plan-list">{subscriptionPlans.map((plan) => <article className="admin-subscription-plan" key={plan.id}>
                  <div><strong>{plan.months} month{plan.months === 1 ? "" : "s"}</strong><span>{money(plan.price_tzs, "TZS")} · {money(Number(plan.price_usd).toFixed(2), "USD")}</span></div>
                  <button className="button button-outline" type="button" onClick={() => { setEditingSubscriptionPlanId(plan.id); setSubscriptionPlanForm({ months: String(plan.months), price_tzs: String(plan.price_tzs), price_usd: String(plan.price_usd) }); }}>Edit</button>
                </article>)}</div> : <p className="admin-empty">No subscription plans saved yet.</p>}
              </div>
            </div>
          </details>}
          {role === "admin" && <details className="admin-subscription-plan-settings">
            <summary className="admin-subscription-plan-settings-summary">
              <span><span>FREE TRIALS</span><strong>Manage free trial settings</strong></span>
              <span>{subscriptionTrialSettings.disabled ? "Disabled for new accounts" : `${subscriptionTrialSettings.days}-day trial`}<span className="admin-subscription-plan-settings-toggle" aria-hidden="true" /></span>
            </summary>
            <div className="admin-subscription-plan-settings-content">
              <p className="admin-subscription-help">Trial length must be 7–28 days; the default is 14. Changes apply only to accounts created after you save. Existing accounts keep their saved trial dates and duration.</p>
              <form className="admin-subscription-plan-form" onSubmit={(event) => void saveSubscriptionTrialSettings(event)}>
                <div className="field-label">
                  <span>Disable free trials for new accounts</span>
                  <button
                    className={`admin-currency-switch${subscriptionTrialSettings.disabled ? " is-on" : ""}`}
                    type="button"
                    role="switch"
                    aria-checked={subscriptionTrialSettings.disabled}
                    aria-label="Disable free trials for new accounts"
                    disabled={!subscriptionTrialSettingsLoaded || busyActions.has("subscription-trial-save")}
                    onClick={() => setSubscriptionTrialSettings((current) => ({ ...current, disabled: !current.disabled }))}
                  ><span /></button>
                </div>
                <label className="field-label">Trial length (days)<input
                  className="text-input"
                  type="number"
                  min="7"
                  max="28"
                  step="1"
                  required
                  value={subscriptionTrialSettings.days}
                  onChange={(event) => setSubscriptionTrialSettings((current) => ({ ...current, days: Number(event.target.value) }))}
                /></label>
                <p className="admin-subscription-help">When the switch is off, new accounts receive a trial that starts at account creation. The trial waives subscription checks only; licence, approval, and other requirements remain.</p>
                <div className="admin-subscription-plan-actions">
                  <button className="button button-dark" type="submit" disabled={!subscriptionTrialSettingsLoaded || busyActions.has("subscription-trial-save")}>
                    {busyActions.has("subscription-trial-save") ? "Saving…" : "Save trial settings"}
                  </button>
                </div>
              </form>
            </div>
          </details>}
          <div className="admin-subscription-requests">
            <div className="admin-queue-heading"><div><span>PAYMENT CONFIRMATION</span><h3>Pending subscription confirmation</h3></div><strong>{pendingSubscriptions.length}</strong></div>
            {pendingSubscriptions.length ? <div className="admin-subscription-request-list">{pendingSubscriptions.map((subscription) => <StaffTaskClaim type="subscription_payment" taskId={subscription.id} enabled={role === "staff"} onNotice={setNotice} key={subscription.id}>{({ canAct }) => <article className="admin-subscription-request">
              <div className="admin-subscription-request-heading"><div><strong>{subscription.account?.display_name ?? "Account"}</strong><span>{subscription.account?.username ?? "Unknown user"} · {subscription.account?.email ?? ""}</span></div><span className="admin-subscription-pending">Payment pending</span></div>
              <p>{subscription.months} month{subscription.months === 1 ? "" : "s"} · {money(Number(subscription.amount).toFixed(subscription.currency === "USD" ? 2 : 0), subscription.currency)} · Requested {new Date(subscription.requested_at).toLocaleString()}</p>
              <p><strong>Payment reference number:</strong> {subscription.payment_reference || "Not provided for this older request"}</p>
              {subscription.payment_receipt_url ? <p><a href={subscription.payment_receipt_url} target="_blank" rel="noopener noreferrer">Open uploaded payment receipt</a></p> : <p>No receipt was attached to this older request.</p>}
              <label className="field-label admin-subscription-review-note">Rejection reason<textarea className="text-input" rows={2} maxLength={500} value={subscriptionRejectionNotes[subscription.id] ?? ""} onChange={(event) => setSubscriptionRejectionNotes((current) => ({ ...current, [subscription.id]: event.target.value }))} placeholder="Explain what needs to be corrected" /></label>
              <div className="admin-subscription-request-actions">
                <button className="button button-dark" type="button" disabled={!canAct || busyActions.has(`subscription-review-${subscription.id}`)} onClick={() => void reviewSubscriptionPayment(subscription, true)}>{busyActions.has(`subscription-review-${subscription.id}`) ? "Updating…" : "Confirm payment"}</button>
                <button className="button button-outline" type="button" disabled={!canAct || busyActions.has(`subscription-review-${subscription.id}`) || !(subscriptionRejectionNotes[subscription.id] ?? "").trim()} onClick={() => void reviewSubscriptionPayment(subscription, false)}>Reject request</button>
              </div>
            </article>}</StaffTaskClaim>)}</div> : <p className="admin-empty">No subscription payments are waiting for confirmation.</p>}
          </div>
        </section>}
      </div>
      {galleryViewerOverlay}
      {notice && <div className="toast" role="status"><span className="toast-mark"><Check size={15} /></span>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notification"><X size={15} /></button></div>}
      {dialog === "signout" && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}><section className="dialog-panel" role="dialog" aria-modal="true" aria-labelledby="dialog-title"><button className="dialog-close" type="button" aria-label="Close dialog" onClick={() => setDialog(null)}><X size={19} /></button>      <div className="dialog-brand"><Wheat size={36} aria-hidden="true" /><span>MAZAOMARKET</span></div><div className="dialog-kicker">ACCOUNT</div><h2 id="dialog-title">Sign out?</h2><p className="dialog-copy">Are you sure you want to sign out?</p><div className="signout-actions"><button className="button button-outline" type="button" onClick={() => setDialog(null)}>Cancel</button><button className="button button-dark" type="button" onClick={() => void signOut()}>Sign out</button></div></section></div>}
    </main>;
  }

  const canViewMarketplaceContacts = marketplaceTransactionsDisabled && marketplaceContactDetailsEnabled && hasActiveBuyerSubscription;
  const myProfileAccount = websiteAccountProfile?.id === userId ? websiteAccountProfile : null;
  const myProfileAccountType = myProfileAccount?.account_type ?? websiteAccountType;
  const myProfileAccountName = myProfileAccount?.account_type === "company"
    ? myProfileAccount.company_name || myProfileAccount.display_name
    : myProfileAccount?.display_name ?? displayName;
  const myProfileAccountTypeLabel = myProfileAccountType === "company"
    ? "Company Account"
    : myProfileAccountType === "farmer_producer"
      ? "Farmer/Producer Account"
      : myProfileAccountType === "individual_trader"
        ? "Individual Trader Account"
        : "Not available";
  const myProfileNinForAccount = myProfileNin?.accountId === userId ? myProfileNin : null;
  const myProfileNinValue = myProfileNinForAccount?.status === "loaded"
    ? myProfileNinForAccount.value?.trim() ?? ""
    : "";
  const hasExistingCommerce = (cartListingAccountId === userId && cartListingIds.size > 0) ||
    buyerAwaitingPaymentItemCount > 0 || buyerOpenOrdersCount > 0 || sellerOpenOrdersCount > 0 || privateOffersCount > 0;
  const shouldShowCommerceMenu = !marketplaceTransactionsDisabled || commerceCountsLoadedAccount !== userId || hasExistingCommerce;
  const footerWhatsAppNumber = footerContact.phone.replace(/\D/g, "");

  return <><main className={`market-shell${role === "user" && websiteAccountType !== "farmer_producer" && !hasApprovedCertificate && !autoPublishSubmissions ? " seller-locked" : ""}`}>
    {appUpdateAvailable && <div className="app-update-banner" role="status">
      <span>A new version of Mazaomarket is available.</span>
      <button type="button" onClick={() => window.location.reload()}>Reload to update</button>
    </div>}
    <div className="prototype-bar" style={{ display: 'none' }} aria-hidden="true" />
    <header className="site-header" style={getPublicHeaderStyle(welcomeHeroSettings)}>
      <div className="header-left"><div className="menu-wrap">
        <button className="icon-button menu-trigger" type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X size={21} /> : <Menu size={22} />}</button>
        {menuOpen && <>
          <button className="menu-dismiss" aria-label="Close menu" onClick={() => setMenuOpen(false)} />
          <div className="menu-popover">
            <span className="menu-kicker">YOUR ACCOUNT</span>
            {user ? <>
              {role === "user" ? <>
                <button type="button" disabled={busyActions.has("load-my-market-produce")} onClick={() => void openAccountMarket("my-market-produce")}>
                  {busyActions.has("load-my-market-produce") ? "Loading produce…" : <>Selling <span className="account-menu-count"><strong>{sellingCount}</strong><small>On market</small></span></>}
                </button>
                <button type="button" disabled={busyActions.has("load-my-wanted-produce")} onClick={() => void openAccountMarket("my-wanted-produce")}>
                  {busyActions.has("load-my-wanted-produce") ? "Loading requests…" : <>Buying <span className="account-menu-count"><strong>{buyingCount}</strong><small>requests</small></span></>}
                </button>
                <button type="button" onClick={() => openDialog("submissions")}>
                  My submissions {accountSubmissionEntries.length > 0 && <span className="account-menu-count" aria-label={`${accountSubmissionEntries.length} pending or rejected submissions`}><strong>{accountSubmissionEntries.length}</strong></span>}
                  <ArrowUpRight size={15} />
                </button>
                {shouldShowCommerceMenu && <button type="button" onClick={() => { setDialog("commerce"); setMenuOpen(false); }}>
                  Orders and Cart
                  <span className="account-menu-counts">
                    <small><strong>{privateOffersCount}</strong> offers</small>
                    <small><strong>{buyerOpenOrdersCount}</strong> buying active</small>
                    <small><strong>{sellerOpenOrdersCount}</strong> selling active</small>
                    <small><strong>{cartListingAccountId === userId ? cartListingIds.size + buyerAwaitingPaymentItemCount : 0}</strong> cart</small>
                  </span>
                </button>}
                <button type="button" onClick={() => void openMyProfile()}>
                  My Profile <ArrowUpRight size={15} />
                </button>
                <button type="button" onClick={() => { setDialog("support"); setMenuOpen(false); }}>
                  Help / Contact support{supportUnreadCount > 0 && <span className="staff-chat-unread-badge" aria-label={`${supportUnreadCount} unread support messages`}>{supportUnreadCount}</span>} <ArrowUpRight size={15} />
                </button>
              </> : <>
                <button type="button" onClick={() => openDialog("submissions")}>
                  My submissions {accountSubmissionEntries.length > 0 && <span className="account-menu-count" aria-label={`${accountSubmissionEntries.length} pending or rejected submissions`}><strong>{accountSubmissionEntries.length}</strong></span>}
                  <ArrowUpRight size={15} />
                </button>
                <button type="button" onClick={() => { setDialog("support"); setMenuOpen(false); }}>
                  Help / Contact support{supportUnreadCount > 0 && <span className="staff-chat-unread-badge" aria-label={`${supportUnreadCount} unread support messages`}>{supportUnreadCount}</span>} <ArrowUpRight size={15} />
                </button>
              </>}
              <button className="menu-action-button" type="button" onClick={() => openDialog("signout")}>
                Sign out <span className="menu-action-thumb" aria-hidden="true"><ArrowUpRight size={13} /></span>
              </button>
            </> : <>
              <Link className="menu-about-link" href="/about" onClick={() => setMenuOpen(false)}>About Mazaomarket <ArrowUpRight size={14} /></Link>
              <details className="menu-guide-group">
                <summary>User Guide &amp; FAQ</summary>
                <div className="menu-guide-submenu">
                  <Link href="/user-guide" onClick={() => setMenuOpen(false)}>Buyer &amp; Seller Guide <ArrowUpRight size={14} /></Link>
                  <Link href="/faq" onClick={() => setMenuOpen(false)}>Frequently Asked Questions <ArrowUpRight size={14} /></Link>
                </div>
              </details>
              <button className="menu-action-button" type="button" disabled={accountCreationDisabled} onClick={openAccountCreation}>
                {accountCreationDisabled ? "Account creation suspended" : "Create account"}
                <span className="menu-action-thumb" aria-hidden="true"><ArrowUpRight size={13} /></span>
              </button>
              <button className="menu-action-button" type="button" onClick={() => openDialog("signin")}>
                Sign in <span className="menu-action-thumb" aria-hidden="true"><ArrowUpRight size={13} /></span>
              </button>
            </>}
            {siteContentLoaded && swahiliEnabled && <div className="menu-language">
              <span>Language</span>
              <button className={`language-switch${language === "sw" ? " is-swahili" : ""}`} type="button" role="switch" aria-checked={language === "sw"} aria-label={`Language: ${language === "sw" ? "Swahili" : "English"}. Switch to ${language === "sw" ? "English" : "Swahili"}`} onClick={() => chooseLanguage(language === "sw" ? "en" : "sw")}>
                <span>English</span>
                <span>Swahili</span>
                <span className="language-switch-thumb" aria-hidden="true" />
              </button>
            </div>}
            <div className="menu-foot"><ShieldCheck size={15} /> One account. Buy or sell.</div>
          </div>
        </>}
      </div><div className="site-header-brand-track"><a className="wordmark" href="#top" aria-label="Mazaomarket home" style={getPublicHeaderBrandPositionStyle(welcomeHeroSettings)}><Wheat size={30} aria-hidden="true" /><span>mazao<span className="wordmark-market">market</span></span></a></div></div>
      {user && <div className="header-actions">
        {needsSubscriptionReminder && <button className="icon-button subscription-reminder-trigger" type="button" aria-label="Subscription needed. Open subscription plans." title="Subscription needed" onClick={() => {
          setDialog("subscription");
          setMenuOpen(false);
          void loadUserSubscriptions();
        }}>
          <Bell size={17} aria-hidden="true" />
          <span className="subscription-reminder-dot" aria-hidden="true" />
        </button>}
        <div className="user-chip" title={displayName}><span className="user-avatar">{displayName.slice(0, 2).toUpperCase()}</span><span className="user-chip-identity" data-no-translate>{displayName}</span></div>
      </div>}
    </header>

    <div className="market-content" id="top">
      {homepageAnnouncement && <div className="market-announcement" role="status"><span>{homepageAnnouncement}</span></div>}
      {welcomeHeroSettings && !welcomeHeroHidden && <WelcomeHero
        settings={welcomeHeroSettings}
        marketHoursLoaded={marketHoursLoaded}
        marketHoursError={marketHoursError}
        marketIsOpen={marketIsOpen}
        onSellProduce={() => void openListing("sell")}
        onPostRequest={() => void openListing("buy")}
        sellBusy={busyActions.has("open-sell")}
        postRequestBusy={busyActions.has("open-buy")}
      />}
      <section className="market-intro" id="marketplace">
        <div className={`market-intro-heading${homepageHeadlineOverflowing ? " is-overflowing" : ""}`} ref={homepageHeadlineWindowRef}>
          <div
            className="market-intro-heading-track"
            style={{
              "--homepage-headline-cycle": `${-100 / homepageHeadlineRepeatCount}%`,
              "--homepage-headline-duration": `${homepageHeadlineSpeedSeconds}s`,
            } as CSSProperties & { "--homepage-headline-cycle": string; "--homepage-headline-duration": string }}
          >
            {homepageHeadlineOverflowing && Array.from({ length: homepageHeadlineRepeatCount }, (_, copyIndex) => (
              <div className="market-intro-heading-group" key={`homepage-headlines-${copyIndex}`} ref={copyIndex === 0 ? homepageHeadlineGroupRef : undefined} aria-hidden={copyIndex > 0}>
                {homepageHeadlines.map((headline, headlineIndex) => (
                  headlineIndex === 0 && copyIndex === 0
                    ? <h1 className="market-intro-heading-item" key={headline.id} style={homepageHeadlineStyle}>{headline.main_phrase}{headline.main_phrase && headline.accent_phrase ? " " : ""}<em>{headline.accent_phrase}</em></h1>
                    : <span className="market-intro-heading-item" key={headline.id} style={homepageHeadlineStyle}>{headline.main_phrase}{headline.main_phrase && headline.accent_phrase ? " " : ""}<em>{headline.accent_phrase}</em></span>
                ))}
              </div>
            ))}
            {!homepageHeadlineOverflowing && homepageHeadlines.length > 0 && (
              <div className="market-intro-heading-group" ref={homepageHeadlineGroupRef}>
                {homepageHeadlines.map((headline, headlineIndex) => (
                  headlineIndex === 0
                    ? <h1 className="market-intro-heading-item" key={headline.id} style={homepageHeadlineStyle}>{headline.main_phrase}{headline.main_phrase && headline.accent_phrase ? " " : ""}<em>{headline.accent_phrase}</em></h1>
                    : <span className="market-intro-heading-item" key={headline.id} style={homepageHeadlineStyle}>{headline.main_phrase}{headline.main_phrase && headline.accent_phrase ? " " : ""}<em>{headline.accent_phrase}</em></span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
      <div className="market-search-row">
        <ProduceSearchInput id="marketplace-search" options={produceSearchOptions} value={query} onChange={setQuery} placeholder="Search products here" label="Search products and locations" className="marketplace-search" />
      </div>

      {!marketHoursLoaded ? <section className="market-closed-notice"><span>MARKET STATUS</span><h2>Checking market hours</h2><p>Listings will appear once the current market schedule is verified.</p></section>
        : marketIsOpen ? <>
      <section className="listing-section seller-section" aria-labelledby="seller-heading"><div className="section-head"><div className="section-title-wrap"><span className="section-index">01</span><div><div className="section-kicker">AGRICULTURAL PRODUCE</div><div className="section-heading-line"><h2 id="seller-heading">On the market <span className="count-badge">{visibleSellers.length}</span></h2><button className="produce-stats-trigger" type="button" aria-haspopup="dialog" onClick={(event) => openProduceStats("sellerListings", event.currentTarget)}>Market graph</button></div></div></div><div className="section-controls"><button className="button button-dark section-post" type="button" disabled={busyActions.has("open-sell")} onClick={() => void openListing("sell")}>{busyActions.has("open-sell") ? "Opening…" : <><Plus size={15} /> Sell produce</>}</button><button className="round-control" type="button" aria-label="Scroll seller listings left" onClick={() => scrollRail(sellerRail.current, -1)}><ArrowLeft size={17} /></button><button className="round-control" type="button" aria-label="Scroll seller listings right" onClick={() => scrollRail(sellerRail.current, 1)}><ArrowRight size={17} /></button></div></div>
        {query && !visibleSellers.length ? <div className="empty-search">{marketplaceSearchLoading ? "Searching products…" : `No products match “${query}”.`}</div> : <div className="seller-rail" ref={sellerRail} style={{ "--seller-cards-per-column": sellerCardsPerColumn } as CSSProperties}>{visibleSellers.map((listing) => {
          const isReserved = Boolean(listing.reservation_status) || listing.marketplace_state === "reserved";
          const isCheckoutUnavailable = (listing.marketplace_state != null && listing.marketplace_state !== "available") || listing.is_active === false || listing.status !== "approved";
          const isOwnListing = role === "user" && (listing.is_own || listing.user_id === userId);
          const availableWeight = Number(listing.available_weight ?? listing.weight);
          const displayedWeight = availableWeight > 0 ? availableWeight : Number(listing.weight);
          const minimumPurchaseUnit = listing.minimum_purchase_unit ?? listing.unit;
          const minimumPurchaseWeight = Math.min(
            Number(listing.minimum_purchase_weight ?? 1),
            convertWeight(displayedWeight, listing.unit, minimumPurchaseUnit),
          );
          const reservationLabel = "Reserved for a buyer · payment verification";
          const isInCart = role === "user" && cartListingAccountId === userId && cartListingIds.has(listing.id);
          const sellerPhotos = [listing.image, ...(listing.image_gallery ?? [])].filter((image): image is string => Boolean(image));
          const photoIndex = sellerPhotos.length
            ? (sellerCardPhotoIndexes[listing.id] ?? 0) % sellerPhotos.length
            : 0;
          const activePhoto = sellerPhotos[photoIndex];
          const hasImage = Boolean(activePhoto) && !failedSellerImageIds.has(listing.id);
          const accountTypeBadge = getMarketplaceAccountTypeBadge(listing.account_type);
          const displayedSellerPrice = marketplaceTransactionsDisabled ? sellerBasePrice(listing) : listing.price;
          return <article className="seller-card" key={listing.id} style={getMarketplaceCardStyleProperties(marketplaceCardAppearance.seller)}>
            <div className="seller-photo" style={{ backgroundColor: listing.accent }} role="group" aria-label={`${listing.produce} photos`}>
              {!hasImage && <Wheat size={38} strokeWidth={1.2} />}
              {hasImage && activePhoto && <button className="seller-photo-open" type="button" aria-label={`Open ${listing.produce} photo ${photoIndex + 1} of ${sellerPhotos.length} large`} onClick={() => showSellerGallery(listing, photoIndex)}>
                <Image className="seller-photo-image" src={activePhoto} alt="" fill sizes="(max-width: 650px) 78vw, 320px" unoptimized onError={() => {
                  if (photoIndex > 0) {
                    setSellerCardPhotoIndexes((current) => ({ ...current, [listing.id]: 0 }));
                  } else {
                    setFailedSellerImageIds((current) => new Set(current).add(listing.id));
                  }
                }} />
              </button>}
              {isReserved && <span className="photo-tag reservation-photo-tag marketplace-card-positioned" data-marketplace-card-key="reservation" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "reservation")}>{reservationLabel}</span>}
              {hasImage && sellerPhotos.length > 1 && <div className="seller-photo-gallery-controls" role="group" aria-label={`Browse ${listing.produce} photos`}>
                <button type="button" aria-label={`Previous photo of ${listing.produce}`} onClick={() => setSellerCardPhotoIndexes((current) => ({ ...current, [listing.id]: (photoIndex + sellerPhotos.length - 1) % sellerPhotos.length }))}><ArrowLeft size={17} aria-hidden="true" /></button>
                <span className="seller-photo-gallery-count marketplace-card-positioned" data-marketplace-card-key="gallery" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "gallery")} aria-live="polite" aria-atomic="true">{photoIndex + 1} of {sellerPhotos.length}</span>
                <button type="button" aria-label={`Next photo of ${listing.produce}`} onClick={() => setSellerCardPhotoIndexes((current) => ({ ...current, [listing.id]: (photoIndex + 1) % sellerPhotos.length }))}><ArrowRight size={17} aria-hidden="true" /></button>
              </div>}
            </div>
            {accountTypeBadge && <span className={`marketplace-account-type-pill ${accountTypeBadge.className} seller-account-type-pill marketplace-card-positioned`} data-marketplace-card-key="accountTypeBadge" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "accountTypeBadge")} role="img" aria-label={accountTypeBadge.label} />}
            <div className="seller-card-info">
              <div className="seller-name-row"><div className="seller-name-color"><h3 className="marketplace-card-positioned" data-marketplace-card-key="produceName" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "produceName")} data-no-translate>{listing.produce}</h3></div></div>
              <div className="seller-stock-row">
                <div className="seller-stock-item">
                  <span className="marketplace-card-positioned" data-marketplace-card-key="stockLabel" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "stockLabel")}>{isReserved ? "Reserved" : "Available"}</span>
                  <strong className="marketplace-card-positioned" data-marketplace-card-key="stockValue" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "stockValue")} data-no-translate>{displayedWeight} {formatWeightUnit(listing.unit)}</strong>
                </div>
                <div className="seller-stock-item">
                  <span className="marketplace-card-positioned" data-marketplace-card-key="minimumOrderLabel" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "minimumOrderLabel")}>Min order</span>
                  <strong className="marketplace-card-positioned" data-marketplace-card-key="minimumOrderValue" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "minimumOrderValue")} data-no-translate>{minimumPurchaseWeight} {formatWeightUnit(listing.minimum_purchase_unit ?? listing.unit)}</strong>
                </div>
              </div>
              <div className="seller-price-row"><div className="seller-price marketplace-card-positioned" data-marketplace-card-key="price" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "price")}>{money(displayedSellerPrice, listing.currency)} / {formatWeightUnit(listing.unit)}</div></div>
              <div className="seller-meta">
                {!isReserved && <button className="seller-more-details marketplace-card-positioned" data-marketplace-card-key="moreDetails" type="button" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "moreDetails")} onClick={() => {
                  setListingDetailsSeller(listing);
                  setListingDetailsBuyer(null);
                  setDialog("listing-details");
                }}>More details</button>}
              </div>
              {isOwnListing
                ? <span className="button button-dark add-to-cart-button own-post-label marketplace-card-positioned" data-marketplace-card-key="action" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "action")}>Listed by you</span>
                  : !marketplaceTransactionsDisabled && <button className="button button-dark add-to-cart-button marketplace-card-positioned" data-marketplace-card-key="action" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "action")} type="button" disabled={isCheckoutUnavailable || isReserved || isInCart || !listing.website_account_seller || busyActions.has(`cart-add-${listing.id}`)} onClick={() => void addProduceToCart(listing)}>{busyActions.has(`cart-add-${listing.id}`) ? "Adding…" : isReserved || isCheckoutUnavailable ? "Temporarily unavailable" : isInCart ? "In your cart" : role === "user" && buyerSubscriptionStatus !== "active" ? buyerSubscriptionStatus === "error" ? "Check subscription" : buyerSubscriptionStatus === "checking" ? "Checking subscription…" : "Add to cart" : listing.website_account_seller ? "Add to cart" : "Checkout unavailable"}</button>}
            </div>
          </article>;
        })}{Array.from({ length: sellerEmptySlotCount }, (_, index) => <article className="seller-card seller-empty-card" key={`empty-seller-slot-${index}`} aria-label="Empty product listing space"><div className="seller-photo seller-empty-photo"><Plus size={18} aria-hidden="true" /></div><div className="seller-card-info seller-empty-info" /></article>)}</div>}
        {sellerHasMore && <div className="marketplace-load-more"><button className="button button-outline" type="button" disabled={marketplaceSearchLoading || query.trim() !== serverSearch || busyActions.has("marketplace-load-more-seller")} onClick={() => void loadMoreMarketplace("seller")}>{busyActions.has("marketplace-load-more-seller") ? "Loading listings…" : "Load more listings"}</button></div>}
        <div className="rail-hint"><span>SCROLL TO EXPLORE</span><span className="rail-line" /><ArrowRight size={14} /></div>
      </section>

      <section className={`listing-section buyer-section${language === "sw" ? " buyer-section-swahili" : ""}`} aria-labelledby="buyer-heading"><div className="section-head"><div className="section-title-wrap"><span className="section-index buyer-index">02</span><div><div className="section-kicker">MARKET DEMAND</div><div className="section-heading-line"><h2 id="buyer-heading">Buyer requests <span className="count-badge count-badge-light">{visibleBuyers.length}</span></h2><button className="produce-stats-trigger" type="button" aria-haspopup="dialog" onClick={(event) => openProduceStats("buyerRequests", event.currentTarget)}>Demand graph</button></div></div></div><div className="section-controls"><button className="button button-lime section-post" type="button" disabled={busyActions.has("open-buy")} onClick={() => void openListing("buy")}>{busyActions.has("open-buy") ? "Opening…" : <><Plus size={15} /> Post a request</>}</button><button className="round-control round-control-light" type="button" aria-label="Scroll buyer requests left" onClick={() => scrollRail(buyerRail.current, -1)}><ArrowLeft size={17} /></button><button className="round-control round-control-light" type="button" aria-label="Scroll buyer requests right" onClick={() => scrollRail(buyerRail.current, 1)}><ArrowRight size={17} /></button></div></div>
        {query && !visibleBuyers.length ? <div className="empty-search empty-search-dark">{marketplaceSearchLoading ? "Searching requests…" : `No requests match “${query}”.`}</div> : <div className="buyer-rail" ref={buyerRail} style={{ gridTemplateRows: `repeat(${buyerCardsPerColumn}, max-content)` }}>{visibleBuyers.map((request) => {
          const isOwnRequest = role === "user" && (request.is_own || request.user_id === userId);
          const accountTypeBadge = getMarketplaceAccountTypeBadge(request.account_type);
          const unitOffer = getBuyerOfferPerUnit(request);
          return <article className="buyer-card" key={request.id} style={getMarketplaceCardStyleProperties(marketplaceCardAppearance.buyer)}>
            <div className={accountTypeBadge ? "buyer-card-top has-account-type-pill" : "buyer-card-top"}><span className="wanted-tag marketplace-card-positioned" data-marketplace-card-key="wantedLabel" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "wantedLabel")}><ArrowDownRight size={14} /> NEEDED</span><button className="buyer-more-details marketplace-card-positioned" data-marketplace-card-key="moreDetails" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "moreDetails")} type="button" onClick={() => { setListingDetailsSeller(null); setListingDetailsBuyer(request); setDialog("buyer-request-details"); }}>More details</button>{accountTypeBadge && <span className={`marketplace-account-type-pill ${accountTypeBadge.className} marketplace-card-positioned`} data-marketplace-card-key="accountTypeBadge" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "accountTypeBadge")} role="img" aria-label={accountTypeBadge.label} />}</div>
            <h3><span className="marketplace-card-positioned" data-marketplace-card-key="produceName" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "produceName")} data-no-translate>{request.produce}</span></h3>
            <div className="buyer-specs"><div><span className="marketplace-card-positioned" data-marketplace-card-key="quantityLabel" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "quantityLabel")}>WEIGHT</span><strong className="marketplace-card-positioned" data-marketplace-card-key="quantityValue" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "quantityValue")} data-no-translate>{request.weight} {formatWeightUnit(request.unit)}</strong></div></div>
            <div className="buyer-card-bottom">
              <div><span className="buyer-offer-label marketplace-card-positioned" data-marketplace-card-key="offerLabel" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "offerLabel")}>TOTAL OFFER</span><strong className="buyer-offer-value marketplace-card-positioned" data-marketplace-card-key="offerValue" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "offerValue")} data-no-translate>{money(request.offer, request.currency)}</strong>{unitOffer && <BuyerOfferPerUnit rate={unitOffer.rate} unit={unitOffer.unit} positionStyle={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "unitOfferValue")} />}</div>
              {marketplaceTransactionsDisabled && marketplaceContactDetailsEnabled
                ? <span className={`private-offer-button marketplace-contact-card marketplace-card-positioned${canViewMarketplaceContacts && buyerContacts[request.id] ? " has-contact-details" : ""}`} data-marketplace-card-key="action" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "action")}>
                  {canViewMarketplaceContacts && buyerContacts[request.id]
                    ? <><strong>{buyerContacts[request.id].name}</strong><small>{buyerContacts[request.id].phone}</small></>
                    : canViewMarketplaceContacts && marketplaceContactsLoading
                      ? "Loading contact…"
                      : canViewMarketplaceContacts
                        ? "Contact details unavailable"
                        : "Contact for subscribers"}
                </span>
                : isOwnRequest
                  ? <span className="private-offer-button own-post-label marketplace-card-positioned" data-marketplace-card-key="action" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "action")}>Requested by you</span>
                  : marketplaceTransactionsDisabled
                    ? <span className="private-offer-button marketplace-card-positioned" data-marketplace-card-key="action" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "action")}>Direct contacts are disabled</span>
                    : request.offer_enabled && <button className="button button-dark private-offer-button marketplace-card-positioned" data-marketplace-card-key="action" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.buyer, "action")} type="button" onClick={() => openPrivateOfferForm(request)}>
                      Send private offer <span className="menu-action-thumb" aria-hidden="true"><ArrowUpRight size={13} /></span>
                    </button>}
            </div>
          </article>;
        })}{Array.from({ length: buyerEmptySlotCount }, (_, index) => <article className="buyer-card buyer-empty-card" key={`empty-buyer-slot-${index}`} aria-label="Empty buyer request space"><Plus size={20} aria-hidden="true" /></article>)}</div>}
        {buyerHasMore && <div className="marketplace-load-more"><button className="button button-lime" type="button" disabled={marketplaceSearchLoading || query.trim() !== serverSearch || busyActions.has("marketplace-load-more-buyer")} onClick={() => void loadMoreMarketplace("buyer")}>{busyActions.has("marketplace-load-more-buyer") ? "Loading requests…" : "Load more requests"}</button></div>}
        <div className="buyer-rail-hint"><span>HAVE WHAT THEY NEED?</span><span className="rail-line" /><button type="button" disabled={busyActions.has("open-sell")} onClick={() => void openListing("sell")}>{busyActions.has("open-sell") ? "Opening…" : <>List produce <ArrowUpRight size={14} /></>}</button></div>
      </section>
        </> : <section className="market-closed-notice"><span>MARKET CLOSED</span><h2>{marketHoursError ? "Market status unavailable" : "The market is closed"}</h2><p>{marketHoursError
          ? "We can't verify the market schedule right now. Please try again shortly."
          : nextMarketOpenAt
            ? `The market will reopen on ${formatMarketOpening(nextMarketOpenAt)} Tanzania time.`
            : "No upcoming opening is currently scheduled."}</p></section>}
    </div>
  </main>
      <footer className="site-footer">
        <div className="site-footer-brand"><span><Wheat size={22} aria-hidden="true" /> MAZAOMARKET</span></div>
        <div className="site-footer-links">
          <div className="site-footer-meta">
            <span className="site-footer-meta-item"><Link className="site-footer-guide" href="/about">About Mazaomarket</Link><span aria-hidden="true">|</span></span>
            <span className="site-footer-meta-item"><Link className="site-footer-guide" href="/user-guide">Buyer &amp; Seller Guide</Link><span aria-hidden="true">|</span></span>
            <span className="site-footer-meta-item"><Link className="site-footer-guide" href="/faq">FAQ</Link><span aria-hidden="true">|</span></span>
            <span className="site-footer-meta-item"><Link className="site-footer-guide" href="/terms-and-conditions">Terms and Conditions</Link><span aria-hidden="true">|</span></span>
            <span className="site-footer-meta-item"><Link className="site-footer-guide" href="/privacy-security">Privacy and Security</Link></span>
          </div>
          {footerContactError ? <div className="site-footer-contact site-footer-contact-error" role="status">{footerContactError}</div> : (footerContact.phone || footerContact.email) && <div className="site-footer-contact">
            <strong>Contacts</strong>
            <div className="site-footer-contact-details">
              {footerContact.phone && <div className="site-footer-contact-row">
                <span className="site-footer-contact-value" data-no-translate>{footerContact.phone}</span>
                <a className="site-footer-contact-link" href={`tel:${footerContact.phone.replace(/[^\d+]/g, "")}`} aria-label={`Call ${footerContact.phone}`} title="Call">
                  <Phone size={15} aria-hidden="true" />
                </a>
                {footerWhatsAppNumber && <a className="site-footer-contact-link site-footer-whatsapp" href={`https://wa.me/${footerWhatsAppNumber}`} target="_blank" rel="noopener noreferrer" aria-label={`Chat on WhatsApp at ${footerContact.phone}`} title="Chat on WhatsApp">
                  <span className="site-footer-whatsapp-icon" aria-hidden="true">
                    <MessageCircle size={17} />
                    <Phone size={8} />
                  </span>
                </a>}
              </div>}
              {footerContact.email && <div className="site-footer-contact-row">
                <span className="site-footer-contact-value site-footer-contact-email" data-no-translate>{footerContact.email}</span>
                <a className="site-footer-contact-link" href={`mailto:${footerContact.email}`} aria-label={`Email ${footerContact.email}`} title="Email">
                  <Mail size={15} aria-hidden="true" />
                </a>
              </div>}
            </div>
          </div>}
        </div>
        <div className={`market-status site-footer-market-status${marketHoursLoaded && !marketIsOpen ? " is-closed" : ""}`} role="status">
          <div>
            <strong>{!marketHoursLoaded ? "Checking market hours…" : marketHoursIsStale ? "Market status unavailable" : marketIsOpen ? "Market open" : "Market closed"}</strong>
            <small>{!marketHoursLoaded ? "Tanzania time" : marketHoursIsStale ? "Please try again shortly." : marketHoursError || (marketIsOpen ? currentMarketHours ? `Hours: ${currentMarketHours} Tanzania time` : "Today's hours are unavailable." : nextMarketOpenAt ? `Reopens ${formatMarketOpening(nextMarketOpenAt)} Tanzania time` : "No upcoming opening is scheduled.")}</small>
          </div>
        </div>
      </footer>

    {notice && <div className="toast" role="status"><span className="toast-mark"><Check size={15} /></span>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notification"><X size={15} /></button></div>}
    {dialog && <div className="modal-backdrop" onMouseDown={(event) => { if (!websiteAccountDetailsRequired && event.target === event.currentTarget) { setDialog(null); setListingDetailsSeller(null); setListingDetailsBuyer(null); setEditingSubmission(null); setEditingMarketPost(null); } }}><section className="dialog-panel" id={dialog === "commerce" ? "commerce-dialog-scroll-region" : undefined} role="dialog" aria-modal="true" aria-labelledby="dialog-title">{!websiteAccountDetailsRequired && <button ref={dialog === "listing-details" || dialog === "buyer-request-details" ? listingDetailsCloseButton : undefined} className="dialog-close" type="button" aria-label="Close dialog" onClick={() => { setDialog(null); setListingDetailsSeller(null); setListingDetailsBuyer(null); setEditingSubmission(null); setEditingMarketPost(null); }}><X size={19} /></button>}    <div className={`dialog-brand${role === "user" && (dialog === "bank-information" || dialog === "subscription" || dialog === "my-licenses") ? " profile-panel-dialog-brand" : ""}`}><Wheat size={36} aria-hidden="true" /><span>MAZAOMARKET</span></div>
      {role === "user" && (dialog === "bank-information" || dialog === "subscription" || dialog === "my-licenses") && <div className="profile-panel-navigation">
        <button className="user-guide-back profile-panel-back" type="button" onClick={() => void openMyProfile()}>Back to My Profile</button>
      </div>}
      {dialog === "signout" && <><div className="dialog-kicker">ACCOUNT</div><h2 id="dialog-title">Sign out?</h2><p className="dialog-copy">Are you sure you want to sign out?</p><div className="signout-actions"><button className="button button-outline" type="button" onClick={() => setDialog(null)}>Cancel</button><button className="button button-dark" type="button" disabled={busyActions.has("account-signout")} onClick={() => void withProgress("account-signout", signOut)}>{busyActions.has("account-signout") ? "Signing out…" : "Sign out"}</button></div></>}
      {dialog === "listing-details" && listingDetailsSeller && (() => {
        const availableWeight = Number(listingDetailsSeller.available_weight ?? listingDetailsSeller.weight);
        const minimumUnit = listingDetailsSeller.minimum_purchase_unit ?? listingDetailsSeller.unit;
        const minimumWeight = Math.min(
          Number(listingDetailsSeller.minimum_purchase_weight ?? 1),
          convertWeight(availableWeight, listingDetailsSeller.unit, minimumUnit),
        );
        const deliveryDays = parseEstimatedDeliveryDays(listingDetailsSeller.estimated_delivery_days);
        return <>
          <div className="dialog-kicker">PRODUCT DETAILS</div>
          <h2 id="dialog-title">Product details</h2>
          <p className="dialog-copy">Product information and dispatch time.</p>
          <dl className="marketplace-product-details" style={getMarketplaceCardPositionProperties(marketplaceCardAppearance.seller, "action")}>
            <div><dt>Product name</dt><dd data-no-translate>{listingDetailsSeller.produce}</dd></div>
            {listingDetailsSeller.color && <div><dt>Variety</dt><dd data-no-translate>{listingDetailsSeller.color}</dd></div>}
            {listingDetailsSeller.comment && <div><dt>Grade</dt><dd data-no-translate>{listingDetailsSeller.comment}</dd></div>}
            <div><dt>Available stock</dt><dd>{availableWeight} {formatWeightUnit(listingDetailsSeller.unit)}</dd></div>
            <div><dt>Minimum order allowed to purchase</dt><dd>{minimumWeight} {formatWeightUnit(minimumUnit)}</dd></div>
            <div><dt>{`Price per ${formatWeightUnit(listingDetailsSeller.unit)}`}</dt><dd>{money(marketplaceTransactionsDisabled ? sellerBasePrice(listingDetailsSeller) : listingDetailsSeller.price, listingDetailsSeller.currency)} / {formatWeightUnit(listingDetailsSeller.unit)}</dd></div>
            {marketplaceTransactionsDisabled && marketplaceContactDetailsEnabled
              ? <div>
              <dt>Product is located in</dt>
              <dd>{canViewMarketplaceContacts
                ? <span data-no-translate>{listingDetailsSeller.location}</span>
                : "Location details are available to signed-in users with an active subscription."}</dd>
            </div>
              : <div>
              <dt>Product is located in</dt>
              <dd>{hasActiveBuyerSubscription
                ? <span data-no-translate>{listingDetailsSeller.location}</span>
                : "Location details are available to signed-in users with an active subscription."}</dd>
            </div>}
            <div><dt>Dispatch time</dt><dd>{`Within ${deliveryDays} calendar ${deliveryDays === 1 ? "day" : "days"} after receiving the order`}</dd></div>
            {listingDetailsSeller.other_details && <div><dt>Other details</dt><dd data-no-translate>{listingDetailsSeller.other_details}</dd></div>}
            {marketplaceTransactionsDisabled && marketplaceContactDetailsEnabled && <div>
              <dt>Seller contact</dt>
              <dd>{canViewMarketplaceContacts && sellerContacts[listingDetailsSeller.id]
                ? <>{sellerContacts[listingDetailsSeller.id].name} · {sellerContacts[listingDetailsSeller.id].phone}</>
                : canViewMarketplaceContacts && marketplaceContactsLoading
                  ? "Loading contact details…"
                  : canViewMarketplaceContacts
                    ? "Contact details are unavailable for this listing."
                    : "Seller contact details are available to signed-in users with an active subscription."}</dd>
            </div>}
          </dl>
        </>;
      })()}
      {dialog === "buyer-request-details" && listingDetailsBuyer && <>
        <div className="dialog-kicker">BUYER REQUEST DETAILS</div>
        <h2 id="dialog-title">Buyer request details</h2>
        <p className="dialog-copy">Additional information about this buyer request.</p>
        <dl className="marketplace-product-details">
          <div><dt>Produce</dt><dd data-no-translate>{listingDetailsBuyer.produce}</dd></div>
          <div><dt>Requested quantity</dt><dd data-no-translate>{listingDetailsBuyer.weight} {formatWeightUnit(listingDetailsBuyer.unit)}</dd></div>
          <div><dt>Total offer</dt><dd>{money(listingDetailsBuyer.offer, listingDetailsBuyer.currency)}</dd></div>
          {(() => {
            const unitOffer = getBuyerOfferPerUnit(listingDetailsBuyer);
            return unitOffer && <div><dt>Offer per unit</dt><dd>{unitOffer.rate} / {unitOffer.unit}</dd></div>;
          })()}
          {listingDetailsBuyer.color && <div><dt>Variety</dt><dd data-no-translate>{listingDetailsBuyer.color}</dd></div>}
          {marketplaceTransactionsDisabled && marketplaceContactDetailsEnabled
            ? <div>
            <dt>Location</dt>
            <dd>{canViewMarketplaceContacts
              ? <span data-no-translate>{formatBuyerLocation(listingDetailsBuyer.location)}</span>
              : "Location details are available to signed-in users with an active subscription."}</dd>
          </div>
            : <div>
            <dt>Location</dt>
            <dd>{hasActiveBuyerSubscription
              ? <span data-no-translate>{formatBuyerLocation(listingDetailsBuyer.location)}</span>
              : "Location details are available to signed-in users with an active subscription."}</dd>
          </div>}
          {listingDetailsBuyer.shape.trim() && <div><dt>Other details</dt><dd data-no-translate>{listingDetailsBuyer.shape}</dd></div>}
          {listingDetailsBuyer.quality && listingDetailsBuyer.quality !== "Not specified" && <div><dt>Grade</dt><dd data-no-translate>{listingDetailsBuyer.quality}</dd></div>}
          {marketplaceTransactionsDisabled && marketplaceContactDetailsEnabled && <div>
            <dt>Buyer contact</dt>
            <dd>{canViewMarketplaceContacts && buyerContacts[listingDetailsBuyer.id]
              ? <>{buyerContacts[listingDetailsBuyer.id].name} · {buyerContacts[listingDetailsBuyer.id].phone}</>
              : canViewMarketplaceContacts && marketplaceContactsLoading
                ? "Loading contact details…"
                : canViewMarketplaceContacts
                  ? "Contact details are unavailable for this request."
                  : "Buyer contact details are available to signed-in users with an active subscription."}</dd>
          </div>}
        </dl>
      </>}
      {dialog === "account-details-required" && <>
        <div className="dialog-kicker">ACCOUNT VERIFICATION</div>
        <h2 id="dialog-title">Complete your account details to continue.</h2>
        <p className="dialog-copy">Enter the missing details below to continue using Mazaomarket.</p>
        <form className="form-stack" onSubmit={completeWebsiteAccountDetails}>
          {websitePersonalDetailsRequired && <>
            <Field label="Middle name" name="middleName" maxLength={100} autoComplete="additional-name" />
            <label className="field-label">Sex
              <select className="text-input" name="sex" required defaultValue="">
                <option value="" disabled>Choose an option</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </label>
          </>}
          {websiteNinRequired && <label className="field-label">Tanzania National Identification Number (NIN)
            <input className="text-input" name="nin" type="text" required autoComplete="off" inputMode="numeric" pattern="[0-9]{20}" minLength={20} maxLength={20} title="Enter your 20-digit Tanzania NIDA NIN." placeholder="20 digits" />
          </label>}
          <button className="button button-dark form-submit" type="submit" disabled={busyActions.has("website-account-details-save")}>{busyActions.has("website-account-details-save") ? "Saving…" : "Save and continue"}</button>
        </form>
        <button className="switch-dialog" type="button" onClick={() => void signOut()}>Sign out instead</button>
      </>}
      {dialog === "my-profile" && role === "user" && <>
        <div className="dialog-kicker">YOUR ACCOUNT</div>
        <h2 id="dialog-title">My Profile</h2>
        {!myProfileLoading && !myProfileError && <p className="dialog-copy">{myProfileAccountType === "farmer_producer" ? "Manage your bank details and subscription." : "Manage your bank details, subscription, and licence."}</p>}
        <section className="profile-account-details" aria-labelledby="profile-account-details-heading">
          <h3 id="profile-account-details-heading">Account details</h3>
          {myProfileLoading
            ? <p role="status">Loading…</p>
            : myProfileError
              ? <div className="account-type-change-error" role="alert">
                <p>{myProfileError}</p>
                <button className="button button-outline" type="button" onClick={() => void loadMyProfilePanel()}>Try again</button>
              </div>
              : <dl className="marketplace-product-details">
            <div><dt>Account name</dt><dd data-no-translate>{myProfileAccountName}</dd></div>
            <div><dt>Username</dt><dd data-no-translate>{myProfileAccount?.username ?? user}</dd></div>
            <div><dt>Account type</dt><dd>{myProfileAccountTypeLabel}</dd></div>
            <div><dt>Email address</dt><dd>{myProfileAccount?.email
              ? <span data-no-translate>{myProfileAccount.email}</span>
              : "Not available"}
              {myProfileAccount?.email_edit_unlocked && <form className="profile-account-edit-form" onSubmit={(event) => void updateMyProfileContact(event, "email")}>
                <label className="field-label">New email address<input className="text-input" name="value" type="email" autoComplete="email" maxLength={254} required value={myProfileEmailDraft} onChange={(event) => setMyProfileEmailDraft(event.target.value)} /></label>
                <button className="button button-dark form-submit" type="submit" disabled={busyActions.has("my-profile-email-edit")}>{busyActions.has("my-profile-email-edit") ? "Sending…" : "Send verification link"}</button>
                {myProfileEmailVerificationSentTo === myProfileEmailDraft.trim().toLowerCase() && <small>A verification link was sent to your new email. Your account email will change after you confirm it.</small>}
              </form>}
            </dd></div>
            <div><dt>Phone number</dt><dd>{myProfileAccount?.phone
              ? <span data-no-translate>{myProfileAccount.phone}</span>
              : "Not provided"}
              {myProfileAccount?.phone_edit_unlocked && <form className="profile-account-edit-form" onSubmit={(event) => void updateMyProfileContact(event, "phone")}>
                <label className="field-label">New phone number<input className="text-input" name="value" type="tel" autoComplete="tel" maxLength={40} required value={myProfilePhoneDraft} onChange={(event) => setMyProfilePhoneDraft(event.target.value)} /></label>
                <button className="button button-dark form-submit" type="submit" disabled={busyActions.has("my-profile-phone-edit")}>{busyActions.has("my-profile-phone-edit") ? "Saving…" : "Save phone number"}</button>
              </form>}
            </dd></div>
            {myProfileAccountType && myProfileAccountType !== "company" && myProfileNinValue && <div>
              <dt>Tanzania National Identification Number (NIN)</dt>
              <dd data-no-translate>{myProfileNinValue}</dd>
            </div>}
            {myProfileAccountType && myProfileAccountType !== "company" && myProfileNinForAccount?.status === "loading" && <div>
              <dt>Tanzania National Identification Number (NIN)</dt>
              <dd role="status">Loading…</dd>
            </div>}
            {myProfileAccountType && myProfileAccountType !== "company" && myProfileNinForAccount?.status === "error" && <div>
              <dt>Tanzania National Identification Number (NIN)</dt>
              <dd><span>Could not load your account details.</span><button className="button button-outline" type="button" onClick={() => void loadMyProfileNin(myProfileAccountType, true)}>Try again</button></dd>
            </div>}
            <div>
              <dt>Subscription status</dt>
              <dd>
                {!userSubscriptionLoaded || userSubscriptionAccountId !== userId
                  ? <span role="status">Loading subscription status…</span>
                  : userSubscriptionError
                    ? <div className="profile-subscription-status" role="alert">
                      <span className="profile-subscription-error">Could not load subscription status.</span>
                      <button className="button button-outline" type="button" onClick={() => void loadUserSubscriptions()}>Try again</button>
                    </div>
                    : <div className="profile-subscription-status">
                      {isUserTrialActive && userSubscriptionTrial
                        ? <>
                          <strong>{`Free trial · ${userSubscriptionTrial.days} days`}</strong>
                          <span><span>Started</span> <strong className="profile-subscription-dates">{formatTanzaniaDateTime(userSubscriptionTrial.startsAt)}</strong> <span>Tanzania time</span> · <span>Ends</span> <strong className="profile-subscription-dates">{formatTanzaniaDateTime(userSubscriptionTrial.expiresAt)}</strong> <span>Tanzania time</span></span>
                          {scheduledSubscription && <span>{`Paid plan scheduled · ${formatSubscriptionMonths(scheduledSubscription.months)}`}</span>}
                          {pendingUserSubscription && <span>Payment awaiting admin confirmation</span>}
                        </>
                        : activeSubscription
                          ? <>
                            <strong>{`Subscription active · ${formatSubscriptionMonths(activeSubscription.months)}`}</strong>
                            <span><span>Started</span> <strong className="profile-subscription-dates">{formatTanzaniaDateTime(activeSubscription.starts_at)}</strong> <span>Tanzania time</span> · <span>Ends</span> <strong className="profile-subscription-dates">{formatTanzaniaDateTime(activeSubscription.expires_at)}</strong> <span>Tanzania time</span></span>
                            <span>{`Paid ${money(Number(activeSubscription.amount).toFixed(activeSubscription.currency === "USD" ? 2 : 0), activeSubscription.currency)}`}</span>
                          </>
                          : scheduledSubscription
                            ? <>
                              <strong>{`Paid plan scheduled · ${formatSubscriptionMonths(scheduledSubscription.months)}`}</strong>
                              <span><span>Starts</span> <strong className="profile-subscription-dates">{formatTanzaniaDateTime(scheduledSubscription.starts_at)}</strong> <span>Tanzania time</span> · <span>Ends</span> <strong className="profile-subscription-dates">{formatTanzaniaDateTime(scheduledSubscription.expires_at)}</strong> <span>Tanzania time</span></span>
                            </>
                            : pendingUserSubscription
                              ? <>
                                <strong>Payment awaiting admin confirmation</strong>
                                <span>{`${formatSubscriptionMonths(pendingUserSubscription.months)} · Requested ${formatTanzaniaDateTime(pendingUserSubscription.requested_at)} Tanzania time`}</span>
                              </>
                              : <strong className="profile-subscription-not-subscribed">Not subscribed</strong>}
                    </div>}
              </dd>
            </div>
          </dl>
          }
        </section>
        {(myAccountTypeChangeRequestStatus === "error" || myAccountTypeChangePermissionEnabled || myAccountTypeChangeRequest !== null) && <section className="account-type-change-panel" aria-labelledby="account-type-change-heading">
          <h3 id="account-type-change-heading">Request account type change</h3>
          <p>Your account and history stay the same. The change takes effect only after an administrator approves it.</p>
          {myAccountTypeChangeRequestStatus === "error" && <div className="account-type-change-error" role="alert">
            <p>{myAccountTypeChangeRequestError}</p>
            <button className="button button-outline" type="button" onClick={() => void loadMyAccountTypeChangeRequest()}>Try again</button>
          </div>}
          {myAccountTypeChangeRequestStatus === "loaded" && myAccountTypeChangeRequestError && <p className="account-type-change-error" role="alert">{myAccountTypeChangeRequestError}</p>}
          {myAccountTypeChangeRequestStatus === "loaded" && myAccountTypeChangeRequest && <>
            <div className="account-type-change-status">
              <strong>{myAccountTypeChangeRequest.status === "pending"
                ? "Your account type change request is pending admin review."
                : myAccountTypeChangeRequest.status === "approved"
                  ? "Your latest account type change request was approved."
                  : myAccountTypeChangeRequest.status === "rejected"
                    ? "Your latest account type change request was rejected."
                    : "Your latest account type change request was cancelled."}</strong>
              <span>{getWebsiteAccountTypeLabel(myAccountTypeChangeRequest.current_account_type)} → {getWebsiteAccountTypeLabel(myAccountTypeChangeRequest.requested_account_type)}</span>
              <span>Reason: {myAccountTypeChangeRequest.reason}</span>
              {myAccountTypeChangeRequest.review_message && <span>Admin response: {myAccountTypeChangeRequest.review_message}</span>}
            </div>
            {myAccountTypeChangeRequest.status === "pending" && <button className="button button-outline" type="button" disabled={busyActions.has("account-type-change-request-cancel")} onClick={() => void cancelMyAccountTypeChangeRequest()}>
              {busyActions.has("account-type-change-request-cancel") ? "Cancelling request…" : "Cancel request"}
            </button>}
            {myAccountTypeChangeRequest.status !== "pending" && <div className="account-type-change-actions">
              <button className="button button-outline" type="button" disabled={busyActions.has("account-type-change-request-dismiss")} onClick={() => void dismissMyAccountTypeChangeRequest()}>
                {busyActions.has("account-type-change-request-dismiss") ? "Dismissing…" : "Dismiss result"}
              </button>
            </div>}
          </>}
          {myAccountTypeChangeRequestStatus === "loaded" && myAccountTypeChangePermissionEnabled && myAccountTypeChangeRequest?.status !== "pending" && !myProfileLoading && !myProfileError && <>
            {!myAccountTypeChangeFormOpen && <button className="button button-outline" type="button" onClick={() => {
              setMyAccountTypeChangeTarget("");
              setMyAccountTypeChangeReason("");
              setMyAccountTypeChangeRequestError("");
              setMyAccountTypeChangeFormOpen(true);
            }}>Request account type change</button>}
            {myAccountTypeChangeFormOpen && <form className="form-stack account-type-change-form" onSubmit={(event) => void submitMyAccountTypeChangeRequest(event)}>
              <p>Choose the account type you want to request.</p>
              <label className="field-label">New account type
                <select className="text-input" name="requestedAccountType" required value={myAccountTypeChangeTarget} onChange={(event) => {
                  const value = event.target.value;
                  setMyAccountTypeChangeTarget(value === "individual_trader" || value === "farmer_producer" || value === "company" ? value : "");
                }}>
                  <option value="" disabled>Choose an option</option>
                  {(["individual_trader", "farmer_producer", "company"] as const)
                    .filter((accountType) => accountType !== myProfileAccountType)
                    .map((accountType) => <option value={accountType} key={accountType}>{getWebsiteAccountTypeLabel(accountType)}</option>)}
                </select>
              </label>
              {myAccountTypeChangeTarget === "company" && <>
                <Field label="Company name" name="companyName" maxLength={160} required />
                <Field label="Registration number (TIN or BRELA Registration Number)" name="companyRegistrationNumber" maxLength={100} required />
                <Field label="Company representative name" name="companyRepresentativeName" maxLength={120} required />
              </>}
              {myProfileAccountType === "company" && myAccountTypeChangeTarget !== "" && myAccountTypeChangeTarget !== "company" && <>
                <div className="field-row"><Field label="First name" name="firstName" maxLength={100} required /><Field label="Middle name" name="middleName" maxLength={100} /></div>
                <Field label="Surname" name="surname" maxLength={100} required />
                <label className="field-label">Sex
                  <select className="text-input" name="sex" required defaultValue="">
                    <option value="" disabled>Choose an option</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="prefer_not_to_say">Prefer not to say</option>
                  </select>
                </label>
                <label className="field-label">Tanzania National Identification Number (NIN)
                  <input className="text-input" name="nin" type="text" required autoComplete="off" inputMode="numeric" pattern="[0-9]{20}" minLength={20} maxLength={20} title="Enter your 20-digit Tanzania NIDA NIN." placeholder="20 digits" />
                </label>
              </>}
              {myAccountTypeChangeTarget === "farmer_producer" && <p>Farmer/Producer accounts cannot post buying requests. Their existing approved buying requests will be hidden while this account type is active.</p>}
              {myAccountTypeChangeTarget !== "" && <p>Individual Trader accounts need an approved trader licence and Company accounts need an approved business licence for seller features. Farmer/Producer accounts are licence-exempt for seller features.</p>}
              <label className="field-label">Reason for change
                <textarea className="text-input" name="reason" rows={3} maxLength={1000} required value={myAccountTypeChangeReason} onChange={(event) => setMyAccountTypeChangeReason(event.target.value)} placeholder="Explain why you want to change your account type." />
              </label>
              <div className="account-type-change-actions">
                <button className="button button-dark" type="submit" disabled={busyActions.has("account-type-change-request-submit") || !myAccountTypeChangeTarget}>
                  {busyActions.has("account-type-change-request-submit") ? "Submitting request…" : "Submit request"}
                </button>
                <button className="button button-outline" type="button" disabled={busyActions.has("account-type-change-request-submit")} onClick={() => {
                  setMyAccountTypeChangeFormOpen(false);
                  setMyAccountTypeChangeRequestError("");
                }}>Cancel</button>
              </div>
            </form>}
          </>}
        </section>}
        <div className="form-stack">
          <button className="button button-outline form-submit" type="button" onClick={() => setDialog("bank-information")}>My bank details <ArrowUpRight size={15} /></button>
          <button className="button button-outline form-submit" type="button" onClick={() => { setDialog("subscription"); void loadUserSubscriptions(); }}>Subscription <ArrowUpRight size={15} /></button>
          {!myProfileLoading && !myProfileError && myProfileAccountType !== "farmer_producer" && <button className="button button-outline form-submit" type="button" onClick={() => void openAccountLicences()}>My licence <ArrowUpRight size={15} /></button>}
        </div>
      </>}
      {dialog === "seller-market-edit" && editingMarketPost && <>
        <div className="dialog-kicker">EDIT LISTING</div>
        <h2 id="dialog-title">Edit your listing.</h2>
        <p className="dialog-copy">Update the listing details, stock, price, location, and photos together. Listings in a buyer’s cart or linked to an order remain locked.</p>
        <form className="form-stack form-scroll" key={editingMarketPost.id} onSubmit={saveMarketListing}>
          <Field label="Product name" name="produce_name" defaultValue={editingMarketPost.produce} maxLength={120} required />
          <div className="field-row field-row-weight">
            <Field label={`Total stock (${formatWeightUnit(editingMarketListingUnit)})`} name="weight" type="number" min="0.000001" step="any" defaultValue={editingMarketPost.available_weight ?? editingMarketPost.weight} required />
            <SelectField label="Unit" name="unit" defaultValue={editingMarketListingUnit} options={[["kg", "Kilograms (kg)"], ["tons", "Tons (t)"]]}
              onChange={(value, form) => {
                if (!isWeightUnit(value) || value === editingMarketListingUnit) return;
                for (const fieldName of ["weight"]) {
                  const field = form?.elements.namedItem(fieldName);
                  if (!(field instanceof HTMLInputElement) || !field.value.trim()) continue;
                  const quantity = Number(field.value);
                  if (Number.isFinite(quantity) && quantity > 0) {
                    field.value = String(convertWeight(quantity, editingMarketListingUnit, value));
                  }
                }
                setEditingMarketListingUnit(value);
              }} />
          </div>
          <div className="field-row field-row-weight">
            <Field label="Minimum purchase quantity" name="minimum_purchase_weight" type="number" min="0.000001" step="any" defaultValue={editingMarketPost.minimum_purchase_weight ?? "1"} required />
            <SelectField label="Unit" name="minimum_purchase_unit" defaultValue={editingMarketPost.minimum_purchase_unit ?? editingMarketPost.unit} options={sellerMinimumUnitOptions} />
          </div>
          <div className="dispatch-time-field">
            <SelectField label="Dispatch time (calendar days)" name="estimated_delivery_days" defaultValue={String(editingMarketPost.estimated_delivery_days ?? 1)} options={[["1", "1 calendar day"], ["2", "2 calendar days"], ["3", "3 calendar days"]]} showPlaceholder={false} />
            <p className="dispatch-time-help">How many calendar days you need to prepare and send the order after receiving it.</p>
          </div>
          <div className="field-row">
            <Field label="Variety (optional)" name="color" defaultValue={editingMarketPost.color ?? ""} maxLength={60} />
            <Field label="Grade (optional)" name="comment" defaultValue={editingMarketPost.comment ?? ""} maxLength={100} />
          </div>
          <label className="field-label">Other details (optional)<textarea className="text-input seller-other-details-input" name="other_details" rows={3} maxLength={500} placeholder="Add any other useful product information" defaultValue={editingMarketPost.other_details ?? ""} /></label>
          <div className="field-row seller-pricing-row">
            <Field label={`Your price per ${editingMarketPriceUnit === "kg" ? "kg" : "ton"}`} name="price" type="number" min="0.000001" step="any" defaultValue={editingMarketPost.seller_price ?? editingMarketPost.price} required />
            <SelectField label="Price unit" name="price_unit" defaultValue={editingMarketPriceUnit}
              options={[["kg", "kg"], ["tons", "t"]]}
              onChange={(value, form) => {
                if (!isWeightUnit(value)) return;
                const priceInput = form?.elements.namedItem("price");
                if (priceInput instanceof HTMLInputElement && priceInput.value.trim()) {
                  const price = Number(priceInput.value);
                  if (Number.isFinite(price) && price > 0) {
                    priceInput.value = String(convertWeightUnitPrice(price, editingMarketPriceUnit, value));
                  }
                }
                setEditingMarketPriceUnit(value);
              }} />
            <SelectField label="Currency" name="currency" defaultValue={editingMarketPost.currency} options={getMarketEditCurrencyOptions(editingMarketPost.currency)} showPlaceholder={false} />
          </div>
          <div className="field-row">
            <Field label="Country" name="country" defaultValue={editingMarketPost.country ?? ""} maxLength={100} required />
            <Field label="Region" name="region" defaultValue={editingMarketPost.region ?? ""} maxLength={100} required />
          </div>
          <div className="field-row">
            <Field label="District" name="district" defaultValue={editingMarketPost.district ?? ""} maxLength={100} required />
            <Field label="Street address" name="street" defaultValue={editingMarketPost.street ?? ""} maxLength={300} required />
          </div>
          {renderMarketListingPhotoEditor(editingMarketPost)}
          <button className="button button-dark form-submit" type="submit" disabled={busyActions.has(marketPostActionKey("seller", editingMarketPost.id, "save")) || busyActions.has(marketPostActionKey("seller", editingMarketPost.id, "delete")) || busyActions.has(`market-photo-process-${editingMarketPost.id}`)}>
            {busyActions.has(marketPostActionKey("seller", editingMarketPost.id, "save")) ? "Saving listing…" : busyActions.has(`market-photo-process-${editingMarketPost.id}`) ? "Processing photos…" : "Save all changes"}
          </button>
          <button className="button button-outline form-submit" type="button" disabled={busyActions.has(marketPostActionKey("seller", editingMarketPost.id, "save")) || busyActions.has(marketPostActionKey("seller", editingMarketPost.id, "delete"))} onClick={() => { setEditingMarketPost(null); setMarketPhotoDraft(null); setDialog(null); }}>Cancel</button>
        </form>
      </>}
      {dialog === "create" && <>
        <h2 id="dialog-title">Join the market.</h2>
        {accountCreationDisabled
          ? <p className="dialog-copy">Account creation is suspended for now. Please try again later.</p>
          : <>
            <p className="dialog-copy">{registrationAccountType
              ? registrationAccountType === "company"
                ? "Use this account to buy, sell, or both. Seller features require an approved business licence."
                : registrationAccountType === "farmer_producer"
                  ? "Create your Farmer/Producer Account. A business licence is not required."
                  : "Create your Individual Trader Account to buy, sell, or both."
              : "Choose the type of account you want to create."}</p>
            {!registrationAccountType
              ? <div className="account-type-options">
                <button className="account-type-option" type="button" onClick={() => setRegistrationAccountType("farmer_producer")}>
                  <strong>Farmer/Producer Account</strong>
                  <span className="account-type-description">For farmers selling produce they grow; no business licence required.</span>
                  <span className="account-type-cta">Choose this account <ArrowUpRight size={13} aria-hidden="true" /></span>
                </button>
                <button className="account-type-option" type="button" onClick={() => setRegistrationAccountType("individual_trader")}>
                  <strong>Individual Trader Account</strong>
                  <span className="account-type-description">For individuals who buy and resell produce.</span>
                  <span className="account-type-cta">Choose this account <ArrowUpRight size={13} aria-hidden="true" /></span>
                </button>
                <button className="account-type-option" type="button" onClick={() => setRegistrationAccountType("company")}>
                  <strong>Company Account</strong>
                  <span className="account-type-description">For companies engaged in agricultural produce trading.</span>
                  <span className="account-type-cta">Choose this account <ArrowUpRight size={13} aria-hidden="true" /></span>
                </button>
              </div>
              : <>
                <button className="account-type-back" type="button" onClick={() => {
                  setTermsAccepted(false);
                  setPrivacySecurityAccepted(false);
                  setRegistrationAccountType(null);
                }}><ArrowLeft size={14} /> Change account type</button>
                <form className="form-stack form-scroll create-account-form" onSubmit={createAccount}>
                  {registrationAccountType !== "company"
                    ? <>
                      <div className="field-row"><Field label="First name" name="firstName" required autoComplete="given-name" /><Field label="Middle name" name="middleName" maxLength={100} autoComplete="additional-name" /></div>
                      <Field label="Surname" name="surname" required autoComplete="family-name" />
                      <label className="field-label">Sex
                        <select className="text-input" name="sex" required defaultValue="">
                          <option value="" disabled>Choose an option</option>
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="prefer_not_to_say">Prefer not to say</option>
                        </select>
                      </label>
                      <Field label="Email address" name="email" type="email" required autoComplete="email" />
                      <Field label="Phone number" name="phone" type="tel" required autoComplete="tel" />
                      <label className="field-label">Tanzania National Identification Number (NIN)
                        <input className="text-input" name="nin" type="text" required autoComplete="off" inputMode="numeric" pattern="[0-9]{20}" minLength={20} maxLength={20} title="Enter your 20-digit Tanzania NIDA NIN." placeholder="20 digits" />
                      </label>
                      <div className="field-row"><Field label="Country" name="deliveryCountry" required autoComplete="country-name" /><Field label="Region" name="deliveryRegion" required autoComplete="address-level1" /></div>
                      <div className="field-row"><Field label="District" name="deliveryDistrict" required autoComplete="address-level2" /><Field label="Street address" name="deliveryAddress" required autoComplete="street-address" /></div>
                    </>
                    : <>
                      <Field label="Company name" name="companyName" required maxLength={160} autoComplete="organization" />
                      <Field label="Registration number (TIN or BRELA Registration Number)" name="companyRegistrationNumber" required maxLength={100} autoComplete="off" />
                      <Field label="Company representative name" name="companyRepresentativeName" required maxLength={120} autoComplete="name" />
                      <Field label="Company phone number" name="phone" type="tel" required maxLength={40} autoComplete="tel" />
                      <Field label="Company email address" name="email" type="email" required maxLength={254} autoComplete="email" />
                      <div className="field-row"><Field label="Country of Registration" name="deliveryCountry" required maxLength={100} autoComplete="country-name" /><Field label="Region" name="deliveryRegion" required maxLength={100} autoComplete="address-level1" /></div>
                      <div className="field-row"><Field label="District" name="deliveryDistrict" required maxLength={100} autoComplete="address-level2" /><Field label="Business Address/street" name="deliveryAddress" required maxLength={300} autoComplete="street-address" /></div>
                    </>}
                  <Field label="Password" name="password" type="password" required minLength={8} autoComplete="new-password" />
                  <div className="create-account-consents">
                    <label>
                      <input
                        type="checkbox"
                        name="acceptTerms"
                        required
                        checked={termsAccepted}
                        onChange={(event) => setTermsAccepted(event.target.checked)}
                      />
                      <span>{language === "sw" ? "Ninakubali " : "I accept the "}
                        <Link href="/terms-and-conditions" target="_blank" rel="noopener noreferrer">
                          {language === "sw" ? "Sheria na Masharti" : "Terms and Conditions"}
                        </Link>.
                      </span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        name="acceptPrivacySecurity"
                        required
                        checked={privacySecurityAccepted}
                        onChange={(event) => setPrivacySecurityAccepted(event.target.checked)}
                      />
                      <span>{language === "sw" ? "Ninakubali " : "I accept the "}
                        <Link href="/privacy-security" target="_blank" rel="noopener noreferrer">
                          {language === "sw" ? "Sera ya Faragha na Usalama" : "Privacy and Security Policy"}
                        </Link>.
                      </span>
                    </label>
                  </div>
                  <button className="button account-access-submit form-submit" type="submit" disabled={accountCreationDisabled || busyActions.has("account-create") || !termsAccepted || !privacySecurityAccepted}>
                    {busyActions.has("account-create") ? "Creating account…" : "Create account"}
                    <span className="menu-action-thumb" aria-hidden="true"><ArrowUpRight size={13} /></span>
                  </button>
                </form>
                <p className="form-footnote create-account-email-note">We’ll email your username to the email address you provide.</p>
              </>}
            <div className="account-dialog-actions">
              <Link className="switch-dialog" href="/user-guide">Read the Buyer &amp; Seller Guide</Link>
              <button className="switch-dialog" type="button" onClick={() => setDialog("signin")}>Already registered? Sign in</button>
            </div>
          </>}
      </>}
      {dialog === "signin" && <>
        <div className="dialog-kicker">WELCOME BACK</div>
        <h2 id="dialog-title">Good to see you.</h2>
        <p className="dialog-copy">Sign in with your Mazaomarket username. Email addresses cannot be used to sign in.</p>
        <form className="form-stack" onSubmit={signIn}>
          <Field label="Username" name="username" required autoComplete="username" />
          <Field label="Password" name="password" type="password" required autoComplete="current-password" />
          <button className="button account-access-submit form-submit" type="submit" disabled={busyActions.has("account-signin")}>
            {busyActions.has("account-signin") ? "Signing in…" : "Sign in"}
            <span className="menu-action-thumb" aria-hidden="true"><ArrowUpRight size={13} /></span>
          </button>
        </form>
        <div className="account-dialog-actions signin-dialog-actions">
          <button className="switch-dialog" type="button" onClick={() => setDialog("forgot-password")}>Forgot your password?</button>
          <button className="switch-dialog" type="button" disabled={accountCreationDisabled} onClick={openAccountCreation}>
            {accountCreationDisabled ? "Account creation is currently suspended" : "New to the market? Create account"}
          </button>
        </div>
      </>}
      {dialog === "forgot-password" && <><div className="dialog-kicker">ACCOUNT RECOVERY</div><h2 id="dialog-title">Reset your password.</h2><p className="dialog-copy">Enter your username and registered email. If both match an eligible account, we’ll email a secure reset link. We never email passwords.</p><form className="form-stack" onSubmit={requestPasswordReset}><Field label="Username" name="username" required autoComplete="username" /><Field label="Registered email address" name="email" type="email" required autoComplete="email" /><button className="button button-dark form-submit" type="submit" disabled={busyActions.has("password-reset-request")}>{busyActions.has("password-reset-request") ? "Sending link…" : <>Email reset link <ArrowUpRight size={16} /></>}</button></form><button className="switch-dialog" type="button" onClick={() => setDialog("signin")}>Remembered your password? <strong>Sign in</strong></button></>}
      {dialog === "sell" && <>
        <div className="dialog-kicker">SELL PRODUCE</div>
        <h2 id="dialog-title">{editingSeller ? "Edit your listing." : "Submit a listing."}</h2>
        <p className="dialog-copy">{autoPublishSubmissions
          ? websiteAccountType === "farmer_producer"
            ? "Eligible listings publish automatically after your active account subscription is confirmed. Farmer/Producer accounts do not require a business licence."
            : "Eligible listings publish automatically. An approved seller licence and active account subscription are still required."
          : websiteAccountType === "farmer_producer"
            ? "An admin must approve the listing before it appears on the market. Farmer/Producer accounts do not require a business licence."
            : "An admin must approve the listing before it appears on the market."}</p>
        <form className="form-stack form-scroll" data-submission-kind="seller" onSubmit={addSeller}>
          <Field label="Product name" name="produce" placeholder="e.g. Maize" defaultValue={editingSeller?.produce ?? ""} required />
          <div className="field-row">
            <label className="field-label">Variety (optional)<input className="text-input" name="color" maxLength={60} placeholder="e.g. White maize" defaultValue={editingSeller?.color ?? ""} /></label>
            <label className="field-label">Grade (optional)<input className="text-input" name="comment" maxLength={100} placeholder="e.g. Grade 1" defaultValue={editingSeller?.comment ?? ""} /></label>
          </div>
          <label className="field-label">Other details (optional)<textarea className="text-input seller-other-details-input" name="other_details" rows={3} maxLength={500} placeholder="Add any other useful product information" defaultValue={editingSeller?.other_details ?? ""} /></label>
          <div className="field-row field-row-weight seller-stock-row">
            <Field label="Total available stock" name="weight" type="number" min="0.01" step="any" defaultValue={isWeightUnit(editingSeller?.unit) ? editingSeller?.weight ?? "" : ""} required />
            <SelectField label="Unit" name="unit" defaultValue={isWeightUnit(editingSeller?.unit) ? editingSeller.unit : sellerStockUnit} options={[["kg", "Kilograms (kg)"], ["tons", "Tons (t)"]]}
              onChange={(value, form) => {
                if (!isWeightUnit(value) || value === sellerStockUnit) return;
                const stockInput = form?.elements.namedItem("weight");
                if (stockInput instanceof HTMLInputElement && stockInput.value.trim()) {
                  const quantity = Number(stockInput.value);
                  if (Number.isFinite(quantity) && quantity > 0) {
                    stockInput.value = String(convertWeight(quantity, sellerStockUnit, value));
                  }
                }
                const priceInput = form?.elements.namedItem("price");
                const priceUnitInput = form?.elements.namedItem("price_unit");
                if (priceInput instanceof HTMLInputElement && priceUnitInput instanceof HTMLSelectElement &&
                  isWeightUnit(priceUnitInput.value) && priceInput.value.trim()) {
                  const price = Number(priceInput.value);
                  if (Number.isFinite(price) && price > 0) {
                    priceInput.value = String(convertWeightUnitPrice(price, priceUnitInput.value, value));
                  }
                }
                setSellerPriceUnit(value);
                setSellerStockUnit(value);
              }} />
          </div>
          <div className="field-row seller-measurement-row">
            <Field label="Minimum purchase quantity" name="minimum_purchase_weight" type="number" min="0.000001" step="any"
              defaultValue={editingSeller?.minimum_purchase_weight ?? (editingSeller ? String(Math.min(Number(editingSeller.weight), 1)) : "")} required />
            <SelectField label="Unit" name="minimum_purchase_unit" defaultValue={editingSeller?.minimum_purchase_unit ?? editingSeller?.unit ?? sellerStockUnit} options={sellerMinimumUnitOptions} />
          </div>
          <div className="dispatch-time-field">
            <SelectField label="Dispatch time (calendar days)" name="estimated_delivery_days" defaultValue={String(editingSeller?.estimated_delivery_days ?? 1)} options={[["1", "1 calendar day"], ["2", "2 calendar days"], ["3", "3 calendar days"]]} showPlaceholder={false} />
            <p className="dispatch-time-help">How many calendar days you need to prepare and send the order after receiving it.</p>
          </div>
          {editingSeller && !isWeightUnit(editingSeller.unit) && <p className="form-footnote">This existing listing uses a discontinued unit. Enter its weight again in kg or t before resubmitting.</p>}
          <div className="field-row seller-pricing-row">
            <Field label={`Your price per ${sellerPriceUnit === "kg" ? "kg" : "ton"}`} name="price" type="number" min="0.000001" step="any" defaultValue={editingSeller?.seller_price ?? editingSeller?.price ?? ""} required />
            <SelectField key={`price-unit-${sellerStockUnit}`} label="Unit" name="price_unit" defaultValue={sellerStockUnit} options={sellerMeasureUnitOptions}
              onChange={(value) => { if (isWeightUnit(value)) setSellerPriceUnit(value); }} />
            <SelectField key={`seller-currency-${currencyOptions.map(([value]) => value).join("-")}-${editingSeller?.currency ?? "new"}`} label="Currency" name="currency" defaultValue={getCurrencyDefault(editingSeller?.currency)} options={currencyOptions} showPlaceholder={false} />
          </div>
          <div className="seller-photo-section">
            {sellerImagePreviewUrl && <figure className="seller-image-preview"><Image src={sellerImagePreviewUrl} fill sizes="180px" unoptimized alt="Selected produce" /></figure>}
            <label className="seller-photo-picker" title={sellerHasPrimaryPhoto ? "Replace product photo" : "Choose product photo"}>
              <input className="file-input" name="image" type="file" accept="image/png,image/jpeg" required={!editingSeller?.image && !editingSeller?.image_path} aria-label="Choose product photo" onChange={(event) => { const file = event.currentTarget.files?.[0]; setSellerImageFileName(file?.name ?? ""); setSellerImagePreview(file ? URL.createObjectURL(file) : null); }} />
              <span className="seller-photo-picker-icon"><ImagePlus size={19} aria-hidden="true" /></span>
              <span>{sellerHasPrimaryPhoto ? "Replace product photo" : "Add product photo"}</span>
              {sellerImageFileName && <small>{sellerImageFileName}</small>}
            </label>
            <input type="hidden" name="image_gallery_paths" value={JSON.stringify(sellerGalleryPaths)} />
            <div className="seller-gallery-upload">
              <label className={`seller-photo-picker${sellerGallerySaving ? " is-disabled" : ""}`} title={sellerGalleryDisplayCount ? "Replace up to two additional product photos" : "Add up to two additional product photos"}>
                <input className="file-input" name="galleryImages" type="file" accept="image/png,image/jpeg" multiple disabled={sellerGallerySaving} aria-label="Add or replace additional product photos" />
                <span className="seller-photo-picker-icon"><ImagePlus size={19} aria-hidden="true" /></span>
                <span>{sellerGallerySaving ? "Saving additional photos…" : sellerGalleryDisplayCount ? "Replace additional photos" : "Add more photos"}</span>
                <small>{sellerGalleryDisplayCount}/2 {sellerGalleryPreviewUrls.length ? "selected" : "saved"}</small>
              </label>
              {sellerGalleryUrls.length > 0 && <div className="seller-gallery-thumbnails">{sellerGalleryUrls.map((url, index) => <figure className="seller-gallery-thumbnail" key={`${sellerGalleryPaths[index] ?? url}-${index}`}><Image src={url} fill sizes="90px" unoptimized alt={`Additional product photo ${index + 1}`} /><button type="button" aria-label={`Remove saved additional photo ${index + 1}`} onClick={() => removeSellerGalleryImage(index)}><X size={14} /></button></figure>)}</div>}
              {sellerGalleryPreviewUrls.length > 0 && <div className="seller-gallery-thumbnails">{sellerGalleryPreviewUrls.map((url, index) => <figure className="seller-gallery-thumbnail" key={`${url}-${index}`}><Image src={url} fill sizes="90px" unoptimized alt={`New additional product photo ${index + 1}`} /></figure>)}<button className="seller-gallery-clear" type="button" disabled={sellerGallerySaving} onClick={() => { const input = document.querySelector<HTMLInputElement>('.dialog-panel input[name="galleryImages"]'); if (input) input.value = ""; setSellerGalleryPreviewUrls([]); const form = input?.form; if (form) window.requestAnimationFrame(() => void persistWebsiteDraft("seller", form, false)); }}>Remove selected photos</button></div>}
            </div>
          </div>
          <button className="button button-dark form-submit" type="submit" disabled={busyActions.has("seller-submit") || sellerGallerySaving}>{sellerGallerySaving ? "Saving additional photos…" : busyActions.has("seller-submit") ? (autoPublishSubmissions ? "Posting…" : editingSeller ? "Resubmitting listing…" : "Submitting for approval…") : autoPublishSubmissions ? "Post on Market" : editingSeller ? "Resubmit for approval" : <>Submit for approval <ArrowUpRight size={16} /></>}</button>
          {editingSeller && <button className="button button-outline form-submit" type="button" disabled={busyActions.has("seller-submit")} onClick={() => { setEditingSubmission(null); setSellerImagePreview(null); setDialog("submissions"); }}>Cancel</button>}
        </form>
      </>}
      {dialog === "buy" && <>
        <div className="dialog-kicker">POST A BUYING REQUEST</div>
        <h2 id="dialog-title">{editingBuyer ? "Edit your request." : "Submit a request."}</h2>
        <p className="dialog-copy">{autoPublishSubmissions
          ? "Eligible requests publish automatically after your active account subscription is confirmed."
          : "An admin must approve the request before it appears on the market."}</p>
        {websiteAccountType === "farmer_producer" && <p className="form-footnote">Farmer/Producer accounts can view buyer requests and send private offers, but cannot post buying requests.</p>}
        <form className="form-stack form-scroll" data-submission-kind="buyer" onSubmit={addBuyer}>
          <Field label="Product name" name="produce" placeholder="e.g. Beans" defaultValue={editingBuyer?.produce ?? ""} required />
          <div className="field-row field-row-weight">
            <Field label="Weight" name="weight" placeholder="e.g. 25–50" defaultValue={isWeightUnit(editingBuyer?.unit) ? editingBuyer?.weight ?? "" : ""} required />
            <SelectField label="Unit" name="unit" defaultValue={isWeightUnit(editingBuyer?.unit) ? editingBuyer.unit : "kg"} options={[["kg", "Kilograms (kg)"], ["tons", "Tons (t)"]]} />
          </div>
          {editingBuyer && !isWeightUnit(editingBuyer.unit) && <p className="form-footnote">This existing request uses a discontinued unit. Enter its weight again in kg or t before resubmitting.</p>}
          <div className="field-row">
            <Field label="Variety (optional)" name="color" placeholder="e.g. Red kidney beans" defaultValue={editingBuyer?.color ?? ""} />
            <Field label="Grade (optional)" name="quality" placeholder="e.g. Grade 1" defaultValue={editingBuyer?.quality === "Not specified" ? "" : editingBuyer?.quality ?? ""} />
          </div>
          <Field label="Other details (optional)" name="shape" placeholder="e.g. Unprocessed, dried, milled, or other relevant details" maxLength={200} defaultValue={editingBuyer?.shape ?? ""} />
          <div className="field-row field-row-weight">
            <Field label="Total offer price" name="offer" type="number" min="0.01" step="any" defaultValue={editingBuyer?.offer ?? ""} required />
            <SelectField key={`buyer-currency-${currencyOptions.map(([value]) => value).join("-")}-${editingBuyer?.currency ?? "new"}`} label="Currency" name="currency" defaultValue={getCurrencyDefault(editingBuyer?.currency)} options={currencyOptions} showPlaceholder={false} />
          </div>
          {canUseBuyerAccountDetails && <fieldset className="buyer-contact-options">
            <legend>Contact details</legend>
            <label className="buyer-contact-choice">
              <input type="radio" name="buyer-contact-source" value="account" checked={buyerContactSource === "account"} onChange={(event) => changeBuyerContactSource(event.currentTarget.form, "account")} />
              <span><strong>Use my account details</strong><small>Prefill the form with your saved account information.</small></span>
            </label>
            <label className="buyer-contact-choice">
              <input type="radio" name="buyer-contact-source" value="manual" checked={buyerContactSource === "manual"} onChange={(event) => changeBuyerContactSource(event.currentTarget.form, "manual")} />
              <span><strong>Enter different details</strong><small>Provide another name, location, email, or phone number.</small></span>
            </label>
          </fieldset>}
          {buyerContactReadOnly && <p className="form-footnote">These account details are read-only. Choose Enter different details to edit them.</p>}
          <Field label="Buyer name" name="buyer" defaultValue={editingBuyer?.buyer ?? buyerContactDefaults?.buyer ?? ""} required readOnly={buyerContactReadOnly} />
          <Field label="Location" name="location" placeholder="City, region" defaultValue={editingBuyer?.location ?? buyerContactDefaults?.location ?? ""} required readOnly={buyerContactReadOnly} />
          <div className="field-row">
            <Field label="Email address" name="email" type="email" defaultValue={editingBuyer?.email ?? buyerContactDefaults?.email ?? ""} required readOnly={buyerContactReadOnly} />
            <Field label="Phone number" name="phone" type="tel" defaultValue={editingBuyer?.phone ?? buyerContactDefaults?.phone ?? ""} required readOnly={buyerContactReadOnly} />
          </div>
          <button className="button button-dark form-submit" type="submit" disabled={busyActions.has("buyer-submit") || websiteAccountType === "farmer_producer"}>{websiteAccountType === "farmer_producer" ? "Not available for Farmer/Producer accounts" : busyActions.has("buyer-submit") ? (autoPublishSubmissions ? "Posting…" : editingBuyer ? "Updating request…" : "Submitting request…") : autoPublishSubmissions ? "Post on Market" : editingBuyer ? "Resubmit for approval" : <>Submit for approval <ArrowUpRight size={16} /></>}</button>
          {editingBuyer && <button className="button button-outline form-submit" type="button" disabled={busyActions.has("buyer-submit")} onClick={() => { setEditingSubmission(null); setDialog("submissions"); }}>Cancel</button>}
        </form>
      </>}
      {dialog === "subscription" && role === "user" && <>
        <div className="dialog-kicker">YOUR ACCOUNT</div>
        <h2 id="dialog-title">Seller/buyer subscription</h2>
        <p className="dialog-copy">An active subscription is required for your approved listings and buying requests to appear on the market, to add products to your cart, and to check out. An active free trial temporarily covers subscription checks only; all account, licence, approval, and other requirements remain. Paid plans begin when an administrator confirms payment, or at your trial end if confirmed during the trial.</p>
        {!userSubscriptionLoaded ? <p className="admin-empty">Loading subscription options…</p> : userSubscriptionError ? <div className="user-subscription-status is-rejected"><strong>Could not load subscription information</strong><span>{userSubscriptionError}</span><button className="button button-outline" type="button" onClick={() => void loadUserSubscriptions()}>Try again</button></div> : <>
          <section className="subscription-payment-instructions" aria-labelledby="subscription-payment-heading">
            <h3 id="subscription-payment-heading">Payment methods and instructions</h3>
            {subscriptionPaymentMethods.length ? <div className="commerce-payment-method-list">{subscriptionPaymentMethods.map((method, index) => <details className="commerce-payment-method" key={`${method.method}-${index}`}>
              <summary>{method.method}</summary>
              {method.holderName && <span>{`Account holder name: ${method.holderName}`}</span>}
              <span>{`Account number / payment number: ${method.accountNumber}`}</span>
            </details>)}</div> : <p>No payment methods have been added yet. Please check back later.</p>}
            {subscriptionPaymentInstructions && <div className="commerce-payment-general-instructions"><strong>Additional instructions</strong><p>{subscriptionPaymentInstructions}</p></div>}
          </section>
          {activeSubscription && <div className="user-subscription-status is-active">
            <strong>{`Subscription active · ${formatSubscriptionMonths(activeSubscription.months)}`}</strong>
            <span>{`Started ${formatTanzaniaDateTime(activeSubscription.starts_at)} Tanzania time · Expires ${formatTanzaniaDateTime(activeSubscription.expires_at)} Tanzania time`}</span>
            <span>{`Paid ${money(Number(activeSubscription.amount).toFixed(activeSubscription.currency === "USD" ? 2 : 0), activeSubscription.currency)}`}</span>
          </div>}
          {userSubscriptionTrial && <div className={`user-subscription-status is-trial ${isUserTrialActive ? "is-active" : "is-expired"}`}>
            <strong>
              {isUserTrialActive ? `Free trial active · ${userSubscriptionTrial.days} days` : `Free trial ended · ${userSubscriptionTrial.days} days`}
              {isUserTrialActive && userSubscriptionTrialDaysRemaining !== null && <>{" · "}<span className="user-subscription-trial-remaining">{`${userSubscriptionTrialDaysRemaining} ${userSubscriptionTrialDaysRemaining === 1 ? "day" : "days"} remaining`}</span></>}
            </strong>
            <span className="user-subscription-trial-dates">{`Started ${formatTanzaniaDateTime(userSubscriptionTrial.startsAt)} Tanzania time · Ends ${formatTanzaniaDateTime(userSubscriptionTrial.expiresAt)} Tanzania time`}</span>
            <span>The trial covers subscription checks only. Account status, licences, approvals, and other requirements still apply.</span>
          </div>}
          {scheduledSubscription && <div className="user-subscription-status is-scheduled">
            <strong>{`Next subscription scheduled · ${formatSubscriptionMonths(scheduledSubscription.months)}`}</strong>
            <span>{`Starts ${formatTanzaniaDateTime(scheduledSubscription.starts_at)} Tanzania time · Expires ${formatTanzaniaDateTime(scheduledSubscription.expires_at)} Tanzania time`}</span>
            <span>{isUserTrialActive
              ? `Your free trial continues until ${formatTanzaniaDateTime(userSubscriptionTrial?.expiresAt ?? null)} Tanzania time. Paid ${money(Number(scheduledSubscription.amount).toFixed(scheduledSubscription.currency === "USD" ? 2 : 0), scheduledSubscription.currency)}.`
              : `Your current subscription remains active until its expiry. Paid ${money(Number(scheduledSubscription.amount).toFixed(scheduledSubscription.currency === "USD" ? 2 : 0), scheduledSubscription.currency)}.`}</span>
          </div>}
          {pendingUserSubscription && <div className="user-subscription-status is-pending">
            <strong>Payment awaiting admin confirmation</strong>
            <span>{`${pendingUserSubscription.months} ${pendingUserSubscription.months === 1 ? "month" : "months"} · ${money(Number(pendingUserSubscription.amount).toFixed(pendingUserSubscription.currency === "USD" ? 2 : 0), pendingUserSubscription.currency)} · Requested ${formatTanzaniaDateTime(pendingUserSubscription.requested_at)} Tanzania time`}</span>
            {pendingUserSubscription.payment_reference && <span>{`Payment reference number: ${pendingUserSubscription.payment_reference}`}</span>}
            <span>{isUserTrialActive
              ? "If confirmed before your trial ends, the paid plan starts when the trial ends. If confirmed later, it starts after confirmation."
              : "Your subscription period starts after the admin confirms the payment."}</span>
          </div>}
          {!activeSubscription && !pendingUserSubscription && previousSubscription && <div className={`user-subscription-status is-${previousSubscription.status}`}>
            <strong>{previousSubscription.status === "expired" ? "Your subscription has expired" : "Subscription request rejected — you are not subscribed"}</strong>
            {previousSubscription.status === "expired" && previousSubscription.expires_at && <span>{`It expired ${formatTanzaniaDateTime(previousSubscription.expires_at)} Tanzania time.`}</span>}
            {previousSubscription.status === "rejected" && previousSubscription.review_note && <span>{`Admin’s reason: ${previousSubscription.review_note}`}</span>}
            {previousSubscription.status === "rejected" && <span>The rejection ends that payment request. Submit a corrected request with a new payment reference and receipt.</span>}
          </div>}
          <div className="user-subscription-plan-list">
            {userSubscriptionPlans.map((plan) => {
              const now = lastUpdated?.getTime() ?? 0;
              const currentActive = Boolean(activeSubscription?.expires_at && Date.parse(activeSubscription.expires_at) > now);
              const hasValidScheduled = Boolean(scheduledSubscription?.expires_at && Date.parse(scheduledSubscription.expires_at) > now);
              const isPendingPlan = Boolean(pendingUserSubscription && (
                pendingUserSubscription.plan_id === plan.id ||
                (!pendingUserSubscription.plan_id && pendingUserSubscription.months === plan.months)
              ));
              const isCurrentPlan = (currentActive && activeSubscription?.plan_id === plan.id) || (hasValidScheduled && scheduledSubscription?.plan_id === plan.id);
              const planLocked = Boolean(pendingUserSubscription) || hasValidScheduled || currentActive;
              const planStatus = currentActive && activeSubscription?.plan_id === plan.id
                ? "Current plan"
                : hasValidScheduled && scheduledSubscription?.plan_id === plan.id
                  ? "Scheduled plan"
                  : isPendingPlan
                    ? "Awaiting confirmation"
                    : null;
              return <article className={`user-subscription-plan${isCurrentPlan ? " is-current" : ""}`} key={plan.id}>
                <div className="user-subscription-plan-heading"><strong>{formatSubscriptionMonths(plan.months)}</strong>{planStatus && <span>{planStatus}</span>}</div>
                <div className="user-subscription-prices"><span><strong>{money(Number(plan.price_tzs).toFixed(0), "TZS")}</strong></span>{showUsdOption && <span><strong>{money(Number(plan.price_usd).toFixed(2), "USD")}</strong></span>}</div>
                <div className={`user-subscription-actions${showUsdOption ? "" : " is-single-option"}`}>
                  <button className="button button-dark" type="button" disabled={planLocked || busyActions.has(`subscription-request-${plan.id}`)} onClick={() => { setSelectedSubscriptionRequest({ planId: plan.id, currency: "TZS" }); setSubscriptionReceiptName(""); }}>{currentActive ? "Already subscribed" : hasValidScheduled ? "Already scheduled" : isPendingPlan ? "Awaiting confirmation" : "Choose plan"}</button>
                  {showUsdOption && <button className="button button-outline" type="button" disabled={planLocked || busyActions.has(`subscription-request-${plan.id}`)} onClick={() => { setSelectedSubscriptionRequest({ planId: plan.id, currency: "USD" }); setSubscriptionReceiptName(""); }}>{currentActive ? "Already subscribed" : hasValidScheduled ? "Already scheduled" : isPendingPlan ? "Awaiting confirmation" : "Choose USD"}</button>}
                </div>
                {selectedSubscriptionRequest?.planId === plan.id && !planLocked &&
                  (selectedSubscriptionRequest.currency !== "USD" || showUsdOption) &&
                  <form className="user-subscription-request-form" onSubmit={(event) => void requestSubscription(event, plan)}>
                  <input type="hidden" name="planId" value={plan.id} />
                  <input type="hidden" name="currency" value={selectedSubscriptionRequest.currency} />
                  <p>{`After paying ${money(Number(selectedSubscriptionRequest.currency === "USD" ? plan.price_usd : plan.price_tzs).toFixed(selectedSubscriptionRequest.currency === "USD" ? 2 : 0), selectedSubscriptionRequest.currency)}, enter the transaction reference and attach the receipt.`}</p>
                  <label className="field-label">Payment reference number<input className="text-input" name="paymentReference" type="text" minLength={3} maxLength={120} required autoComplete="off" /></label>
                  <div className="field-label">
                    <span id={`subscription-receipt-label-${plan.id}`}>Payment receipt (PDF, JPEG, or PNG)</span>
                    <div className="user-subscription-receipt-picker">
                      <input id={`subscription-receipt-${plan.id}`} className="user-subscription-receipt-input" aria-labelledby={`subscription-receipt-label-${plan.id}`} name="paymentReceipt" type="file" accept="application/pdf,image/jpeg,image/png" required onChange={(event) => setSubscriptionReceiptName(event.currentTarget.files?.[0]?.name ?? "")} />
                      <label className="user-subscription-receipt-attach" htmlFor={`subscription-receipt-${plan.id}`} aria-label="Attach payment receipt" title="Attach payment receipt"><Paperclip size={17} aria-hidden="true" /></label>
                      <small>{subscriptionReceiptName || "Attach a receipt"}</small>
                    </div>
                  </div>
                  <span className="user-subscription-receipt-help">Maximum file size: 4 MB.</span>
                  <div className="user-subscription-request-actions"><button className="button button-dark" type="submit" disabled={busyActions.has(`subscription-request-${plan.id}`)}>{busyActions.has(`subscription-request-${plan.id}`) ? "Submitting…" : "Submit for confirmation"}</button><button className="button button-outline" type="button" onClick={() => { setSelectedSubscriptionRequest(null); setSubscriptionReceiptName(""); }}>Cancel</button></div>
                </form>}
              </article>;
            })}
          </div>
          {!userSubscriptionPlans.length && <p className="admin-empty">No subscription plans are available yet. Please check again later.</p>}
        </>}
      </>}
      {dialog === "support" && role === "user" && <SupportInbox language={language} translationPairs={translationPairs} onNotice={setNotice} onUnreadCount={setSupportUnreadCount} />}
      {dialog === "commerce" && <CommercePanel onNotice={setNotice} onCounters={updateAccountMenuCounts} marketplaceTransactionsDisabled={marketplaceTransactionsDisabled} subscriptionStatus={buyerSubscriptionStatus} onRetrySubscription={() => void loadUserSubscriptionAccess()} onOpenSubscription={() => setDialog("subscription")} />}
      {dialog === "bank-information" && role === "user" && <BankInformationPanel onNotice={setNotice} />}
      {dialog === "private-offer" && privateOfferRequest && <><div className="dialog-kicker">PRIVATE OFFER · REQUEST #{privateOfferRequest.id}</div><h2 id="dialog-title">Private offer</h2><p className="dialog-copy">Send a produce listing and price to this buyer. Your contact details stay private.</p><div className="private-offer-request-summary"><strong>{privateOfferRequest.produce}</strong><span>{privateOfferRequest.weight} {formatWeightUnit(privateOfferRequest.unit)} · {produceDetails(privateOfferRequest.color, privateOfferRequest.quality)}</span><span>Buyer’s request offer: {money(privateOfferRequest.offer, privateOfferRequest.currency)}</span></div>{marketplaceTransactionsDisabled
        ? <p className="commerce-warning">Sending new private offers is paused.</p>
        : listingFeeSettingsLoaded ? <PrivateOfferForm requestId={privateOfferRequest.id} requestProduceName={privateOfferRequest.produce} threadId={null} feeRate={listingFeePercent / 100} usdEnabled={usdEnabled && currencySettingsLoaded} defaultCurrency={usdEnabled && currencySettingsLoaded ? privateOfferRequest.currency : "TZS"} submitting={busyActions.has("private-offer-submit")} onSubmit={(details) => void sendPrivateOffer(details)} /> : <p className="admin-empty">Loading current marketplace pricing…</p>}</>}
      {dialog === "submissions" && <><div className="dialog-kicker">YOUR ACCOUNT</div><h2 id="dialog-title">Your submissions</h2><p className="dialog-copy">{autoPublishSubmissions
        ? "Pending items are waiting for required account eligibility checks and will publish automatically when eligible. Rejected items can be edited or deleted."
        : "Pending items are waiting for admin review. Rejected items can be edited or deleted."}</p>
        <div className="user-account-list-tools"><label className="user-account-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Search submissions by product" placeholder="Search submissions" value={userAccountListSearch} onChange={(event) => { setUserAccountListSearch(event.target.value); setUserAccountListPage(1); accountListScroll.current.submissions = 0; if (submissionsListRef.current) submissionsListRef.current.scrollTop = 0; }} /></label>
          <div className="user-account-filter-buttons" aria-label="Filter submissions">{(["all", "pending", "rejected"] as const).map((filter) => <button type="button" className={userAccountListFilter === filter ? "is-selected" : ""} aria-pressed={userAccountListFilter === filter} key={filter} onClick={() => { setUserAccountListFilter(filter); setUserAccountListPage(1); accountListScroll.current.submissions = 0; if (submissionsListRef.current) submissionsListRef.current.scrollTop = 0; }}>{filter === "all" ? "All" : filter === "pending" ? "Pending" : "Rejected"}</button>)}</div>
        </div>
        <div className="submission-list account-scroll-list user-account-records" ref={submissionsListRef} onScroll={(event) => { accountListScroll.current.submissions = event.currentTarget.scrollTop; }}>
          {visibleAccountSubmissions.map(({ kind, item }) => <details className="user-account-record" key={`${kind}-${item.id}`}>
            <summary><span><strong data-no-translate>{item.produce}</strong><small>{kind === "seller" ? "Seller listing" : "Buyer request"}</small>{item.status === "pending" && item.pending_reason && <small className="user-account-pending-reason">{`Pending reason: ${item.pending_reason}`}</small>}</span><span className={`submission-status status-${item.status}`}>{item.status}</span><ChevronDown size={16} aria-hidden="true" /></summary>
            <div className="user-account-record-details">
              {kind === "seller" ? <>
                <p><span data-no-translate>{item.weight} {formatWeightUnit(item.unit)}</span>{marketplaceTransactionsDisabled ? null : <> · <span>{`Market price: ${money(item.price, item.currency)}`}</span></>}</p>
                {!marketplaceTransactionsDisabled && item.platform_fee_rate ? <p>{`${sellerPriceDetails(item)} (${(item.platform_fee_rate * 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}% fee)`}</p> : null}
              </> : <p data-no-translate>{item.weight} {formatWeightUnit(item.unit)} · {money(item.offer, item.currency)}</p>}
              {item.review_message && <p className="submission-message">{`Admin message: ${item.review_message}`}</p>}
              <div className="submission-actions">
                <button type="button" className="button button-outline" onClick={() => void editSubmission(kind, item)} disabled={item.status === "pending" || kind === "buyer" && websiteAccountType === "farmer_producer" || busyActions.has(`submission-delete-${kind}-${item.id}`) || busyActions.has(`submission-edit-${kind}-${item.id}`)}>{busyActions.has(`submission-edit-${kind}-${item.id}`) ? "Loading submission…" : "Edit"}</button>
                <button type="button" className="button button-danger" onClick={() => void withProgress(`submission-delete-${kind}-${item.id}`, () => deleteSubmission(kind, item))} disabled={item.status === "pending" || busyActions.has(`submission-delete-${kind}-${item.id}`)}>{busyActions.has(`submission-delete-${kind}-${item.id}`) ? "Deleting…" : "Delete"}</button>
              </div>
            </div>
          </details>)}
          {!accountSubmissionEntries.length && <div className="empty-search">You have no pending or rejected submissions.</div>}
          {accountSubmissionEntries.length > 0 && !visibleAccountSubmissions.length && <div className="empty-search">No submissions match your search and status filter.</div>}
        </div>
        {filteredAccountSubmissions.length > 0 && <div className="user-account-pagination"><span>{`Showing ${userAccountListStart + 1}–${Math.min(userAccountListStart + userAccountPageSize, filteredAccountSubmissions.length)} of ${filteredAccountSubmissions.length} submissions`}</span><div><button className="button button-outline" type="button" disabled={activeUserAccountPage <= 1} onClick={() => { accountListScroll.current.submissions = 0; setUserAccountListPage((page) => Math.max(1, page - 1)); }}>Previous</button><span>{`Page ${activeUserAccountPage} of ${userAccountPageCount}`}</span><button className="button button-outline" type="button" disabled={activeUserAccountPage >= userAccountPageCount} onClick={() => { accountListScroll.current.submissions = 0; setUserAccountListPage((page) => Math.min(userAccountPageCount, page + 1)); }}>Next</button></div></div>}
      </>}
      {dialog === "my-market-produce" && <><div className="dialog-kicker">SELLING</div><h2 id="dialog-title">My produce listings</h2><p className="dialog-copy">Your active, approved listings on the market. Manage price and stock, or remove an available listing.</p>
        <div className="user-account-panel-tools">
          <label className="user-account-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Search your selling listings" placeholder="Search produce or location" value={userAccountListSearch} onChange={(event) => { setUserAccountListSearch(event.target.value); setUserAccountListPage(1); accountListScroll.current.market = 0; if (marketListRef.current) marketListRef.current.scrollTop = 0; }} /></label>
        </div>
        {accountMarketError && <p className="account-market-error" role="alert">{accountMarketError}</p>}
        <div className="submission-list account-scroll-list user-account-records" ref={marketListRef} onScroll={(event) => { accountListScroll.current.market = event.currentTarget.scrollTop; }}>
          {busyActions.has("load-my-market-produce") && !myMarketProduce.length && <div className="empty-search account-market-loading" role="status">Loading your selling listings…</div>}
          {visibleMarketProduce.map((item) => <details className="user-account-record user-selling-listing-record" key={`market-produce-${item.id}`}>
            <summary><span className="user-selling-listing-summary"><strong data-no-translate>{item.produce}</strong></span><span className="submission-status status-approved">On market</span><ChevronDown size={16} aria-hidden="true" /></summary>
            <div className={`user-account-record-details account-market-item${item.image ? "" : " has-no-image"}`}>
              {item.image && <button className="account-market-image" type="button" aria-label={`View ${item.produce} photos`} onClick={() => showSellerGallery(item)}><Image src={item.image} alt={`${item.produce} listing`} fill sizes="88px" unoptimized /></button>}
              <div className="account-market-details">
                <p>{`Available: ${item.available_weight ?? item.weight} ${formatWeightUnit(item.unit)}`}</p>
                <p>{`Min order: ${item.minimum_purchase_weight ?? "1"} ${formatWeightUnit(item.minimum_purchase_unit ?? item.unit)}`}</p>
                {item.color && <p>{`Variety: ${item.color}`}</p>}
                {item.comment && <p data-no-translate>{item.comment}</p>}
                {!item.can_manage && item.manage_block_reason && <p>{item.manage_block_reason}</p>}
              </div>
              <div className="account-market-summary">
                <p>{`Your price: ${money(sellerBasePrice(item), item.currency)} per ${formatWeightUnit(item.unit)}`}</p>
                {!marketplaceTransactionsDisabled && <p>{`Market price: ${money(item.price, item.currency)} per ${formatWeightUnit(item.unit)}`}</p>}
                {!marketplaceTransactionsDisabled && item.platform_fee_rate ? <p>{`Market fee: ${money(sellerPlatformFeeAmount(item), item.currency)} (${(item.platform_fee_rate * 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%)`}</p> : null}
                <p>{`Location: ${item.location}`}</p>
              </div>
              <div className="submission-actions account-market-actions">
                <button className="account-market-action" type="button" disabled={!item.image} onClick={() => showSellerGallery(item)}>{`View photos (${1 + (item.image_gallery?.filter(Boolean).length ?? 0)})`}</button>
                <button className="account-market-action" type="button" disabled={!item.can_manage || busyActions.has(marketPostActionKey("seller", item.id, "save")) || busyActions.has(marketPostActionKey("seller", item.id, "delete"))} onClick={() => void editMarketPost("seller", item)}>Edit listing</button>
                <button className="account-market-action is-danger" type="button" disabled={!item.can_manage || busyActions.has(marketPostActionKey("seller", item.id, "save")) || busyActions.has(marketPostActionKey("seller", item.id, "delete"))} onClick={() => void withProgress(marketPostActionKey("seller", item.id, "delete"), () => deleteSubmission("seller", item))}>{busyActions.has(marketPostActionKey("seller", item.id, "delete")) ? "Deleting…" : "Delete permanently"}</button>
              </div>
            </div>
          </details>)}
          {!busyActions.has("load-my-market-produce") && !accountMarketError && !myMarketProduce.length && <div className="empty-search">You have no approved produce listings on the market.</div>}
          {myMarketProduce.length > 0 && !visibleMarketProduce.length && <div className="empty-search">No listings match your search.</div>}
        </div>
        {filteredMarketProduce.length > 0 && <div className="user-account-pagination"><span>{`Showing ${userAccountListStart + 1}–${Math.min(userAccountListStart + userAccountPageSize, filteredMarketProduce.length)} of ${filteredMarketProduce.length} listings`}</span><div><button className="button button-outline" type="button" disabled={activeUserAccountPage <= 1} onClick={() => { accountListScroll.current.market = 0; setUserAccountListPage((page) => Math.max(1, page - 1)); }}>Previous</button><span>{`Page ${activeUserAccountPage} of ${userAccountPageCount}`}</span><button className="button button-outline" type="button" disabled={activeUserAccountPage >= userAccountPageCount} onClick={() => { accountListScroll.current.market = 0; setUserAccountListPage((page) => Math.min(userAccountPageCount, page + 1)); }}>Next</button></div></div>}
      </>}
      {dialog === "my-wanted-produce" && <><div className="dialog-kicker">BUYING</div><h2 id="dialog-title">My buying requests</h2><p className="dialog-copy">Your approved requests on the market. Sellers with matching produce can send you offers.</p>
        <div className="user-account-panel-tools">
          <label className="user-account-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label="Search your buying requests" placeholder="Search produce or location" value={userAccountListSearch} onChange={(event) => { setUserAccountListSearch(event.target.value); setUserAccountListPage(1); accountListScroll.current.wanted = 0; if (wantedListRef.current) wantedListRef.current.scrollTop = 0; }} /></label>
        </div>
        {accountMarketError && <p className="account-market-error" role="alert">{accountMarketError}</p>}
        <div className="submission-list account-scroll-list user-account-records" ref={wantedListRef} onScroll={(event) => { accountListScroll.current.wanted = event.currentTarget.scrollTop; }}>
          {busyActions.has("load-my-wanted-produce") && !myWantedProduce.length && <div className="empty-search account-market-loading" role="status">Loading your buying requests…</div>}
          {visibleWantedProduce.map((item) => <details className="user-account-record user-buying-request-record" key={`wanted-produce-${item.id}`}>
            <summary><span className="user-buying-request-summary"><span className={`submission-status ${item.marketplace_status === "temporarily_unavailable" ? "status-pending" : "status-approved"}`}>{item.marketplace_status === "temporarily_unavailable" ? "Temporarily unavailable" : "Looking to buy"}</span><strong className="user-buying-request-property-value">{`Produce: ${item.produce}`}</strong></span><ChevronDown size={16} aria-hidden="true" /></summary>
            <div className="user-account-record-details user-buying-request-details">
              <dl className="user-buying-request-details-grid">
                <div><dt>Quantity:</dt><dd data-no-translate>{item.weight} {formatWeightUnit(item.unit)}</dd></div>
                <div><dt>Offer:</dt><dd data-no-translate>{money(item.offer, item.currency)}</dd></div>
                {item.color && <div><dt>Variety:</dt><dd data-no-translate>{item.color}</dd></div>}
                {item.shape.trim() && <div><dt>Other details:</dt><dd data-no-translate>{item.shape}</dd></div>}
                {item.quality && item.quality !== "Not specified" && <div><dt>Grade:</dt><dd data-no-translate>{item.quality}</dd></div>}
                <div className="user-buying-request-location"><dt>Location:</dt><dd data-no-translate>{item.location}</dd></div>
              </dl>
              {!item.can_manage && item.manage_block_reason && <p>{item.manage_block_reason}</p>}
              {editingBuyerRequestId === item.id && <form className="buyer-request-edit-form form-stack" onSubmit={(event) => void saveBuyerRequestDetails(event, item)}>
                <Field label="Product name" name="produce" defaultValue={item.produce} maxLength={120} required />
                <div className="field-row field-row-weight">
                  <Field label="Weight" name="weight" defaultValue={item.weight} maxLength={80} required />
                  <SelectField label="Unit" name="unit" defaultValue={item.unit} options={[["kg", "Kilograms (kg)"], ["tons", "Tons (t)"]]} />
                </div>
                <div className="field-row">
                  <Field label="Variety (optional)" name="color" defaultValue={item.color} maxLength={100} />
                  <Field label="Grade (optional)" name="quality" defaultValue={item.quality === "Not specified" ? "" : item.quality} maxLength={200} />
                </div>
                <Field label="Other details (optional)" name="shape" placeholder="e.g. Unprocessed, dried, milled, or other relevant details" defaultValue={item.shape} maxLength={200} />
                <div className="field-row field-row-weight">
                  <Field label="Total offer price" name="offer" type="number" min="0.01" step="any" defaultValue={item.offer} required />
                  <SelectField label="Currency" name="currency" defaultValue={item.currency} options={getMarketEditCurrencyOptions(item.currency)} showPlaceholder={false} />
                </div>
                <Field label="Location" name="location" defaultValue={item.location} maxLength={200} required />
                <div className="submission-actions account-market-actions">
                  <button className="account-market-action" type="submit" disabled={busyActions.has(marketPostActionKey("buyer", item.id, "save")) || busyActions.has(marketPostActionKey("buyer", item.id, "delete"))}>{busyActions.has(marketPostActionKey("buyer", item.id, "save")) ? "Saving…" : "Save changes"}</button>
                  <button className="account-market-action" type="button" disabled={busyActions.has(marketPostActionKey("buyer", item.id, "save")) || busyActions.has(marketPostActionKey("buyer", item.id, "delete"))} onClick={() => setEditingBuyerRequestId(null)}>Cancel</button>
                </div>
              </form>}
              <div className="submission-actions account-market-actions">
                <button className="account-market-action" type="button" disabled={!item.can_manage || busyActions.has(marketPostActionKey("buyer", item.id, "save")) || busyActions.has(marketPostActionKey("buyer", item.id, "delete"))} onClick={() => editingBuyerRequestId === item.id ? setEditingBuyerRequestId(null) : void editMarketPost("buyer", item)}>{editingBuyerRequestId === item.id ? "Close editor" : "Edit request"}</button>
                <button className="account-market-action is-danger" type="button" disabled={!item.can_manage || busyActions.has(marketPostActionKey("buyer", item.id, "save")) || busyActions.has(marketPostActionKey("buyer", item.id, "delete"))} onClick={() => void withProgress(marketPostActionKey("buyer", item.id, "delete"), () => deleteSubmission("buyer", item))}>{busyActions.has(marketPostActionKey("buyer", item.id, "delete")) ? "Deleting…" : "Delete permanently"}</button>
              </div>
            </div>
          </details>)}
          {!busyActions.has("load-my-wanted-produce") && !accountMarketError && !myWantedProduce.length && <div className="empty-search">You have no approved buying requests.</div>}
          {myWantedProduce.length > 0 && !visibleWantedProduce.length && <div className="empty-search">No requests match your search.</div>}
        </div>
        {filteredWantedProduce.length > 0 && <div className="user-account-pagination"><span>{`Showing ${userAccountListStart + 1}–${Math.min(userAccountListStart + userAccountPageSize, filteredWantedProduce.length)} of ${filteredWantedProduce.length} requests`}</span><div><button className="button button-outline" type="button" disabled={activeUserAccountPage <= 1} onClick={() => { accountListScroll.current.wanted = 0; setUserAccountListPage((page) => Math.max(1, page - 1)); }}>Previous</button><span>{`Page ${activeUserAccountPage} of ${userAccountPageCount}`}</span><button className="button button-outline" type="button" disabled={activeUserAccountPage >= userAccountPageCount} onClick={() => { accountListScroll.current.wanted = 0; setUserAccountListPage((page) => Math.min(userAccountPageCount, page + 1)); }}>Next</button></div></div>}
      </>}
      {dialog === "my-licenses" && role === "user" && websiteAccountType !== "farmer_producer" && <><div className="dialog-kicker">SELLER VERIFICATION</div><h2 id="dialog-title">Your licence</h2><p className="dialog-copy">{`An approved ${userLicenceLabel.toLowerCase()} is required to list produce or send private offers.`}</p><div className="certificate-options certificate-options-account">{(() => {
        const certificate = userLicence;
        const canUpload = !certificate || certificate.status === "rejected";
        return <details className="certificate-option user-license-disclosure" key="trader-licence">
          <summary className="certificate-option-heading"><h3>{userLicenceLabel}</h3><span className={`submission-status status-${certificate?.status ?? "empty"}`}>{certificate?.status ?? "Not submitted"}</span><ChevronDown size={16} aria-hidden="true" /></summary>
          {certificate?.review_message && <p className="submission-message">Admin rejection reason: {certificate.review_message}</p>}
          {certificate && <a className="certificate-file-link" href={certificate.signed_url} target="_blank" rel="noreferrer">View {certificate.file_name}</a>}
          {canUpload && websiteAccountType === "company" && <p className="certificate-business-licence-help">You can submit a BRELA certificate, a TIN certificate, or another relevant business document.</p>}
          {canUpload && <><div className="certificate-file-picker">
            <input ref={licenceFileInputRef} id="user-licence-file-input" className="file-input" type="file" aria-label={`Upload your ${userLicenceLabel.toLowerCase()}`} accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file && (file.size > 10 * 1024 * 1024 || !["application/pdf", "image/jpeg", "image/png"].includes(file.type))) {
              setNotice("Choose a PDF, JPEG, or PNG file no larger than 10 MB.");
              event.currentTarget.value = "";
              setCertificateFiles((current) => ({ ...current, dealer: undefined }));
              return;
            }
            setCertificateFiles((current) => ({ ...current, dealer: file }));
          }} />
            <label className="certificate-file-attach" htmlFor="user-licence-file-input"><Paperclip size={15} aria-hidden="true" />Attach file</label>
            <span className="certificate-file-name">{certificateFiles.dealer?.name ?? "No file selected"}</span>
            <small className="certificate-file-help">PDF, JPEG, or PNG · max 10 MB</small>
          </div>
          <button className="button button-dark" type="button" disabled={!certificateFiles.dealer || busyCertificate === "dealer"} onClick={() => void submitCertificate("dealer")}>{busyCertificate === "dealer" ? "Submitting for verification…" : "Submit for verification"}</button></>}
          {certificate?.status === "pending" && <p className="certificate-status-note">Received by the admin. Submission is locked while verification is pending.</p>}
          {certificate?.status === "approved" && <p className="certificate-status-note">Verified. Your account is enabled to list produce.</p>}
        </details>;
      })()}</div></>}
      {dialog === "review" && role === "admin" && <><div className="dialog-kicker">ADMIN REVIEW</div><h2 id="dialog-title">Review queue</h2><p className="dialog-copy">Approved items appear on the market. Rejected items return to their owner with your message.</p><div className="submission-list">
        {pendingSellers.map((item) => <StaffTaskClaim type="listing_review" taskId={String(item.id)} enabled={false} onNotice={setNotice} key={`review-seller-${item.id}`}>{({ canAct }) => <article className="submission-item review-item"><div className="submission-title"><h3>{item.produce}</h3><span className="submission-status status-pending">Seller listing</span></div><p>{item.weight} {formatWeightUnit(item.unit)} · {money(item.price, item.currency)} · {item.seller}</p><p>{item.location} · {item.phone} · {item.email}</p>{item.image_gallery?.some(Boolean) && <button className="admin-review-gallery-button" type="button" onClick={() => showSellerGallery(item)}>View all photos</button>}<textarea className="review-message" aria-label={`Rejection message for ${item.produce}`} placeholder="Message to seller (required to reject)" value={rejectionMessages[`seller-${item.id}`] ?? ""} disabled={!canAct} onChange={(event) => updateReviewMessage(`seller-${item.id}`, event.target.value)} /><div className="submission-actions"><button className="button button-dark" type="button" disabled={!canAct} onClick={() => void reviewSubmission("seller", item.id, true)}>Approve</button><button className="button button-outline" type="button" disabled={!canAct} onClick={() => void reviewSubmission("seller", item.id, false)}>Reject</button></div></article>}</StaffTaskClaim>)}
        {pendingBuyers.map((item) => <StaffTaskClaim type="buyer_request_review" taskId={String(item.id)} enabled={false} onNotice={setNotice} key={`review-buyer-${item.id}`}>{({ canAct }) => <article className="submission-item review-item"><div className="submission-title"><h3>{item.produce}</h3><span className="submission-status status-pending">Buyer request</span></div><p>{item.weight} {formatWeightUnit(item.unit)} · {produceDetails(item.color, item.quality)}</p><p>{money(item.offer, item.currency)} · {item.buyer} · {item.phone} · {item.email}</p><textarea className="review-message" aria-label={`Rejection message for ${item.produce}`} placeholder="Message to buyer (required to reject)" value={rejectionMessages[`buyer-${item.id}`] ?? ""} disabled={!canAct} onChange={(event) => updateReviewMessage(`buyer-${item.id}`, event.target.value)} /><div className="submission-actions"><button className="button button-dark" type="button" disabled={!canAct} onClick={() => void reviewSubmission("buyer", item.id, true)}>Approve</button><button className="button button-outline" type="button" disabled={!canAct} onClick={() => void reviewSubmission("buyer", item.id, false)}>Reject</button></div></article>}</StaffTaskClaim>)}
        {!pendingSellers.length && !pendingBuyers.length && <div className="empty-search">The review queue is clear.</div>}</div></>}
    </section></div>}
    {produceStatsOverlay}
    {galleryViewerOverlay}
  </>;
}

function Field(props: { label: string; name: string; type?: string; required?: boolean; placeholder?: string; autoComplete?: string; min?: string; step?: string; minLength?: number; maxLength?: number; pattern?: string; defaultValue?: string; readOnly?: boolean }) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const { label, ...inputProps } = props;
  const inputClassName = inputProps.readOnly ? "text-input buyer-contact-readonly" : "text-input";
  if (inputProps.type !== "password") {
    return <label className="field-label">{label}<input className={inputClassName} {...inputProps} /></label>;
  }

  return <label className="field-label">{label}<span className="password-input-wrap"><input className={inputClassName} {...inputProps} type={passwordVisible ? "text" : "password"} /><button className="password-visibility" type="button" aria-label={passwordVisible ? "Hide password" : "Show password"} aria-pressed={passwordVisible} onClick={() => setPasswordVisible((visible) => !visible)}>{passwordVisible ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>;
}

function SelectField({ label, name, options, defaultValue = "", onChange, showPlaceholder = true }: { label: string; name: string; options: [string, string][]; defaultValue?: string; onChange?: (value: string, form: HTMLFormElement | null) => void; showPlaceholder?: boolean }) {
  return <label className="field-label">{label}<span className="select-wrap"><select className="text-input" name={name} defaultValue={defaultValue} required onChange={(event) => onChange?.(event.currentTarget.value, event.currentTarget.form)}>{showPlaceholder && <option value="" disabled>Select {label.toLowerCase()}</option>}{options.map(([value, text]) => <option value={value} key={value}>{text}</option>)}</select><ChevronDown size={15} /></span></label>;
}
