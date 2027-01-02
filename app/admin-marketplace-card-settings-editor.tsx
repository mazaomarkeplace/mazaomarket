"use client";

import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Wheat } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import {
  BUYER_CARD_POSITION_ITEMS,
  DEFAULT_MARKETPLACE_CARD_APPEARANCE,
  getMarketplaceCardPositionProperties,
  getMarketplaceCardStyleProperties,
  SELLER_CARD_POSITION_ITEMS,
  type MarketplaceCardAppearanceSettings,
  type MarketplaceCardElementPosition,
  type MarketplaceCardElementStyle,
  type MarketplaceCardPositionKey,
  type MarketplaceCardStyleSettings,
} from "@/lib/marketplace-card-settings";

type Props = {
  savedSettings: MarketplaceCardAppearanceSettings;
  saving: boolean;
  directContactMode: boolean;
  onSave: (settings: MarketplaceCardAppearanceSettings) => Promise<boolean>;
};

type CardKind = "seller" | "buyer";
type SizeKey = "titleDesktopSize" | "titlePhoneSize" | "priceDesktopSize" | "pricePhoneSize" | "detailsDesktopSize" | "detailsPhoneSize";
type ColorKey = "titleColor" | "priceColor" | "detailsColor";

const ELEMENT_DEFAULT_COLORS: Record<CardKind, Partial<Record<MarketplaceCardPositionKey, string>>> = {
  seller: {
    produceName: "#26382e",
    stockLabel: "#758174",
    stockValue: "#445b49",
    minimumOrderLabel: "#758174",
    minimumOrderValue: "#445b49",
    price: "#395c46",
    moreDetails: "#536b57",
    reservation: "#415446",
    gallery: "#ffffff",
    action: "#ffffff",
  },
  buyer: {
    wantedLabel: "#d2ee77",
    produceName: "#f6f7f1",
    quantityLabel: "#9fb1a3",
    quantityValue: "#edf1eb",
    moreDetails: "#d2ee77",
    offerLabel: "#9fb1a3",
    offerValue: "#d2ee77",
    unitOfferValue: "#a9b9ae",
    action: "#eaf1e8",
  },
};

function getDefaultElementColor(kind: CardKind, key: MarketplaceCardPositionKey, settings: MarketplaceCardStyleSettings) {
  const defaultColor = ELEMENT_DEFAULT_COLORS[kind][key] ?? "#526153";
  if (key === "produceName") return settings.titleColor ?? defaultColor;
  if (kind === "seller" && key === "price") return settings.priceColor ?? defaultColor;
  if (kind === "buyer" && key === "offerValue") return settings.priceColor ?? defaultColor;
  if ((kind === "seller" && ["stockLabel", "minimumOrderLabel"].includes(key)) ||
    (kind === "buyer" && ["quantityLabel", "quantityValue", "offerLabel", "unitOfferValue"].includes(key))) {
    return settings.detailsColor ?? defaultColor;
  }
  return defaultColor;
}

const SIZE_FIELDS: { key: SizeKey; label: string; min: number; max: number }[] = [
  { key: "titleDesktopSize", label: "Title · desktop", min: 10, max: 28 },
  { key: "titlePhoneSize", label: "Title · phone", min: 10, max: 24 },
  { key: "priceDesktopSize", label: "Price / offer · desktop", min: 9, max: 22 },
  { key: "pricePhoneSize", label: "Price / offer · phone", min: 9, max: 20 },
  { key: "detailsDesktopSize", label: "Details · desktop", min: 7, max: 16 },
  { key: "detailsPhoneSize", label: "Details · phone", min: 7, max: 14 },
];

const POSITION_MODES = [
  { key: "desktop", label: "Desktop", horizontalAxis: "desktopX", verticalAxis: "desktopY" },
  { key: "phone", label: "Phone", horizontalAxis: "phoneX", verticalAxis: "phoneY" },
] as const;

const COLOR_FIELDS: { key: ColorKey; label: string; sellerDefault: string; buyerDefault: string }[] = [
  { key: "titleColor", label: "Title", sellerDefault: "#26382e", buyerDefault: "#f6f7f1" },
  { key: "priceColor", label: "Price / offer", sellerDefault: "#395c46", buyerDefault: "#d2ee77" },
  { key: "detailsColor", label: "Details", sellerDefault: "#788277", buyerDefault: "#a9b9ae" },
];

function copyAppearance(settings: MarketplaceCardAppearanceSettings): MarketplaceCardAppearanceSettings {
  return {
    seller: { ...settings.seller, elementStyles: { ...settings.seller.elementStyles } },
    buyer: { ...settings.buyer, elementStyles: { ...settings.buyer.elementStyles } },
  };
}

function copyCard(settings: MarketplaceCardStyleSettings): MarketplaceCardStyleSettings {
  return { ...settings, elementStyles: { ...settings.elementStyles } };
}

export default function AdminMarketplaceCardSettingsEditor({ savedSettings, saving, directContactMode, onSave }: Props) {
  const [kind, setKind] = useState<CardKind>("seller");
  const [previewMode, setPreviewMode] = useState<"desktop" | "phone">("desktop");
  const [draft, setDraft] = useState(() => copyAppearance(savedSettings));
  const [overlappingElements, setOverlappingElements] = useState<Set<string>>(() => new Set());
  const [overlapKind, setOverlapKind] = useState<"seller" | "buyer" | null>(null);
  const previewStage = useRef<HTMLDivElement>(null);

  const settings = draft[kind];
  const updateAlignment = (alignment: MarketplaceCardStyleSettings["alignment"]) => {
    setDraft((current) => ({ ...current, [kind]: { ...current[kind], alignment } }));
  };
  const updateColor = (key: ColorKey, color: string) => {
    setDraft((current) => ({ ...current, [kind]: { ...current[kind], [key]: color } }));
  };
  const updateSize = (key: SizeKey, value: number | null) => {
    setDraft((current) => ({ ...current, [kind]: { ...current[kind], [key]: value } }));
  };
  const updatePosition = (key: MarketplaceCardPositionKey, axis: keyof MarketplaceCardElementPosition, value: number) => {
    setDraft((current) => {
      const currentPosition = current[kind].positions[key] ?? { desktopX: 0, desktopY: 0, phoneX: 0, phoneY: 0 };
      return {
        ...current,
        [kind]: {
          ...current[kind],
          positions: {
            ...current[kind].positions,
            [key]: { ...currentPosition, [axis]: value },
          },
        },
      };
    });
  };
  const updateElementStyle = <K extends keyof MarketplaceCardElementStyle>(
    key: MarketplaceCardPositionKey,
    property: K,
    value: MarketplaceCardElementStyle[K],
  ) => {
    setDraft((current) => {
      const currentStyle = current[kind].elementStyles[key] ?? { color: null, desktopSize: null, phoneSize: null };
      return {
        ...current,
        [kind]: {
          ...current[kind],
          elementStyles: {
            ...current[kind].elementStyles,
            [key]: { ...currentStyle, [property]: value },
          },
        },
      };
    });
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (await onSave(draft)) setDraft(copyAppearance(draft));
  };
  const reset = async () => {
    const resetDraft = { ...draft, [kind]: copyCard(DEFAULT_MARKETPLACE_CARD_APPEARANCE[kind]) };
    if (await onSave(resetDraft)) setDraft(copyAppearance(resetDraft));
  };
  const positionItems = kind === "seller" ? SELLER_CARD_POSITION_ITEMS : BUYER_CARD_POSITION_ITEMS;
  const positionPreviewAttributes = (key: MarketplaceCardPositionKey) => ({
    "data-marketplace-card-key": key,
    "data-marketplace-card-overlap": overlapKind === kind && overlappingElements.has(key) ? "true" : undefined,
  });
  const overlappingLabels = positionItems
    .filter(({ key }) => overlapKind === kind && overlappingElements.has(key))
    .map(({ label }) => label);
  useEffect(() => {
    const card = previewStage.current?.querySelector<HTMLElement>(
      kind === "seller" ? ".seller-card:not(.seller-empty-card)" : ".buyer-card",
    );
    if (!card) return;
    const elements = [...card.querySelectorAll<HTMLElement>("[data-marketplace-card-key]")];
    const updateOverlaps = () => {
      const overlaps = new Set<string>();
      for (let firstIndex = 0; firstIndex < elements.length; firstIndex += 1) {
        const firstBounds = elements[firstIndex].getBoundingClientRect();
        for (let secondIndex = firstIndex + 1; secondIndex < elements.length; secondIndex += 1) {
          const secondBounds = elements[secondIndex].getBoundingClientRect();
          if (firstBounds.left < secondBounds.right && firstBounds.right > secondBounds.left &&
            firstBounds.top < secondBounds.bottom && firstBounds.bottom > secondBounds.top) {
            overlaps.add(elements[firstIndex].dataset.marketplaceCardKey ?? "");
            overlaps.add(elements[secondIndex].dataset.marketplaceCardKey ?? "");
          }
        }
      }
      overlaps.delete("");
      setOverlapKind(kind);
      setOverlappingElements((current) => current.size === overlaps.size &&
        [...current].every((key) => overlaps.has(key)) ? current : overlaps);
    };
    updateOverlaps();
    window.addEventListener("resize", updateOverlaps);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateOverlaps);
    observer?.observe(card);
    elements.forEach((element) => observer?.observe(element));
    return () => {
      window.removeEventListener("resize", updateOverlaps);
      observer?.disconnect();
    };
  }, [draft, kind, previewMode, directContactMode]);

  return <section className="admin-marketplace-card-editor" aria-label="Marketplace card styling editor">
    <div className="admin-marketplace-card-editor-heading">
      <div><span>CARD DESIGN</span><h3>Live card preview</h3></div>
      <div className="admin-marketplace-card-tabs" role="group" aria-label="Choose card type">
        <button type="button" className={kind === "seller" ? "is-active" : ""} aria-pressed={kind === "seller"} onClick={() => setKind("seller")}>Seller card</button>
        <button type="button" className={kind === "buyer" ? "is-active" : ""} aria-pressed={kind === "buyer"} onClick={() => setKind("buyer")}>Buyer card</button>
      </div>
    </div>

    <div className="admin-marketplace-card-preview-heading">
      <span>{previewMode === "desktop" ? "Desktop · 240px card" : "Phone · 390px viewport"} preview · sample produce</span>
      <div role="group" aria-label="Marketplace card preview size">
        <button type="button" className={previewMode === "desktop" ? "is-active" : ""} aria-pressed={previewMode === "desktop"} onClick={() => setPreviewMode("desktop")}>Desktop</button>
        <button type="button" className={previewMode === "phone" ? "is-active" : ""} aria-pressed={previewMode === "phone"} onClick={() => setPreviewMode("phone")}>Phone</button>
      </div>
    </div>
    <div className="admin-marketplace-card-preview-viewport">
      <div className={`admin-marketplace-card-preview-stage is-${previewMode}`} ref={previewStage}>
        {kind === "seller"
          ? <div className="seller-rail admin-marketplace-card-preview-rail" style={{ gridTemplateRows: "repeat(1, max-content)" }}>
            <article className="seller-card" style={getMarketplaceCardStyleProperties(settings)}>
              <div className="seller-photo admin-marketplace-card-preview-photo">
                <Wheat size={38} strokeWidth={1.2} />
                <span className="photo-tag reservation-photo-tag marketplace-card-positioned" {...positionPreviewAttributes("reservation")} style={getMarketplaceCardPositionProperties(settings, "reservation")}>Reserved for a buyer · payment verification</span>
                <div className="seller-photo-gallery-controls" aria-hidden="true">
                  <button type="button" tabIndex={-1}><ArrowLeft size={17} /></button>
                  <span className="seller-photo-gallery-count marketplace-card-positioned" {...positionPreviewAttributes("gallery")} style={getMarketplaceCardPositionProperties(settings, "gallery")}>1 of 3</span>
                  <button type="button" tabIndex={-1}><ArrowRight size={17} /></button>
                </div>
              </div>
              <span className="marketplace-account-type-pill is-farmer-producer seller-account-type-pill marketplace-card-positioned" {...positionPreviewAttributes("accountTypeBadge")} style={getMarketplaceCardPositionProperties(settings, "accountTypeBadge")} role="img" aria-label="Farmer/Producer account type preview" />
              <div className="seller-card-info">
                <div className="seller-name-row"><div className="seller-name-color"><h3 className="marketplace-card-positioned" {...positionPreviewAttributes("produceName")} style={getMarketplaceCardPositionProperties(settings, "produceName")}>Yellow maize</h3></div></div>
                <div className="seller-stock-row">
                  <div className="seller-stock-item"><span className="marketplace-card-positioned" {...positionPreviewAttributes("stockLabel")} style={getMarketplaceCardPositionProperties(settings, "stockLabel")}>Available</span><strong className="marketplace-card-positioned" {...positionPreviewAttributes("stockValue")} style={getMarketplaceCardPositionProperties(settings, "stockValue")}>50 kg</strong></div>
                  <div className="seller-stock-item"><span className="marketplace-card-positioned" {...positionPreviewAttributes("minimumOrderLabel")} style={getMarketplaceCardPositionProperties(settings, "minimumOrderLabel")}>Min order</span><strong className="marketplace-card-positioned" {...positionPreviewAttributes("minimumOrderValue")} style={getMarketplaceCardPositionProperties(settings, "minimumOrderValue")}>1 kg</strong></div>
                </div>
                <div className="seller-price-row"><div className="seller-price marketplace-card-positioned" {...positionPreviewAttributes("price")} style={getMarketplaceCardPositionProperties(settings, "price")}>TSh 85,000 / kg</div></div>
                <div className="seller-meta"><button className="seller-more-details marketplace-card-positioned" {...positionPreviewAttributes("moreDetails")} style={getMarketplaceCardPositionProperties(settings, "moreDetails")} type="button" tabIndex={-1}>More details</button></div>
                <button className="button button-dark add-to-cart-button marketplace-card-positioned" {...positionPreviewAttributes("action")} style={getMarketplaceCardPositionProperties(settings, "action")} type="button" tabIndex={-1} disabled>Temporarily unavailable</button>
              </div>
            </article>
          </div>
          : <div className="buyer-rail admin-marketplace-card-preview-rail" style={{ gridTemplateRows: "repeat(1, max-content)" }}>
            <article className="buyer-card" style={getMarketplaceCardStyleProperties(settings)}>
              <div className="buyer-card-top has-account-type-pill"><span className="wanted-tag marketplace-card-positioned" {...positionPreviewAttributes("wantedLabel")} style={getMarketplaceCardPositionProperties(settings, "wantedLabel")}><ArrowDownRight size={14} /> NEEDED</span><button className="buyer-more-details marketplace-card-positioned" {...positionPreviewAttributes("moreDetails")} style={getMarketplaceCardPositionProperties(settings, "moreDetails")} type="button" tabIndex={-1}>More details</button><span className="marketplace-account-type-pill is-farmer-producer marketplace-card-positioned" {...positionPreviewAttributes("accountTypeBadge")} style={getMarketplaceCardPositionProperties(settings, "accountTypeBadge")} role="img" aria-label="Farmer/Producer account type preview" /></div>
              <h3><span className="marketplace-card-positioned" {...positionPreviewAttributes("produceName")} style={getMarketplaceCardPositionProperties(settings, "produceName")}>Dry beans</span></h3>
              <div className="buyer-specs"><div><span className="marketplace-card-positioned" {...positionPreviewAttributes("quantityLabel")} style={getMarketplaceCardPositionProperties(settings, "quantityLabel")}>WEIGHT</span><strong className="marketplace-card-positioned" {...positionPreviewAttributes("quantityValue")} style={getMarketplaceCardPositionProperties(settings, "quantityValue")}>25–50 kg</strong></div></div>
              <div className="buyer-card-bottom"><div><span className="marketplace-card-positioned buyer-offer-label" {...positionPreviewAttributes("offerLabel")} style={getMarketplaceCardPositionProperties(settings, "offerLabel")}>TOTAL OFFER</span><strong className="buyer-offer-value marketplace-card-positioned" {...positionPreviewAttributes("offerValue")} style={getMarketplaceCardPositionProperties(settings, "offerValue")}>TSh 400,000</strong><small className="buyer-offer-unit-value marketplace-card-positioned" {...positionPreviewAttributes("unitOfferValue")} style={getMarketplaceCardPositionProperties(settings, "unitOfferValue")}><span className="buyer-offer-unit-rate">TSh 8,000–16,000</span><span className="buyer-offer-unit-label"> / kg</span></small></div>{directContactMode
                ? <span className="private-offer-button marketplace-contact-card has-contact-details marketplace-card-positioned" {...positionPreviewAttributes("action")} style={getMarketplaceCardPositionProperties(settings, "action")}><strong>Buyer name</strong><small>+255 700 000 000</small></span>
                : <button className="button button-dark private-offer-button marketplace-card-positioned" {...positionPreviewAttributes("action")} style={getMarketplaceCardPositionProperties(settings, "action")} type="button" tabIndex={-1}>Send private offer <span className="menu-action-thumb" aria-hidden="true"><ArrowUpRight size={13} /></span></button>}</div>
            </article>
          </div>}
      </div>
    </div>
    {overlappingLabels.length > 0 && <p className="admin-marketplace-card-overlap-warning" role="status">Overlapping items: {overlappingLabels.join(", ")}. Adjust their positions or text sizes.</p>}

    <form className="admin-marketplace-card-controls" onSubmit={(event) => void save(event)}>
      <fieldset className="admin-marketplace-card-alignment">
        <legend>Content alignment</legend>
        <div role="group" aria-label={`${kind} card content alignment`}>
          {([
            ["spread", "Current"],
            ["left", "Left"],
            ["center", "Middle"],
            ["right", "Right"],
          ] as const).map(([value, label]) => <button key={value} type="button" className={settings.alignment === value ? "is-active" : ""} aria-pressed={settings.alignment === value} onClick={() => updateAlignment(value)}>{label}</button>)}
        </div>
      </fieldset>

      <section className="admin-marketplace-card-position-controls" aria-labelledby="admin-marketplace-card-position-heading">
        <div><h4 id="admin-marketplace-card-position-heading">Individual element design</h4><p>Adjust desktop and phone positions independently for each item, along with text color and font sizes.</p></div>
        <div className="admin-marketplace-card-position-list">
          {positionItems.map((item) => {
            const position = settings.positions[item.key] ?? { desktopX: 0, desktopY: 0, phoneX: 0, phoneY: 0 };
            const elementStyle = settings.elementStyles[item.key] ?? { color: null, desktopSize: null, phoneSize: null };
            return <details className="admin-marketplace-card-position-item" key={item.key}>
              <summary>{item.label}</summary>
              <div>
                {POSITION_MODES.map(({ key: mode, label, horizontalAxis, verticalAxis }) => {
                  const horizontal = position[horizontalAxis];
                  const vertical = position[verticalAxis];
                  return <div className="admin-marketplace-card-position-device" key={mode}>
                    <strong>{label}</strong>
                    <label className="field-label">Horizontal offset: {horizontal}px
                      <input aria-label={`${kind} ${item.label} ${mode} horizontal offset`} type="range" min={-120} max={120} step={1} value={horizontal} onChange={(event) => updatePosition(item.key, horizontalAxis, Number(event.target.value))} />
                    </label>
                    <label className="field-label">Vertical offset: {vertical}px
                      <input aria-label={`${kind} ${item.label} ${mode} vertical offset`} type="range" min={-180} max={180} step={1} value={vertical} onChange={(event) => updatePosition(item.key, verticalAxis, Number(event.target.value))} />
                    </label>
                  </div>;
                })}
                {item.key === "accountTypeBadge" ? <p>The pill color is determined by the account type.</p> : <>
                  <label className="admin-marketplace-card-color">{item.label} text color
                    <input aria-label={`${kind} ${item.label} text color`} type="color" value={elementStyle.color ?? getDefaultElementColor(kind, item.key, settings)} onChange={(event) => updateElementStyle(item.key, "color", event.target.value)} />
                  </label>
                  <label className="field-label">Desktop text size (7–28px)
                    <input className="text-input" type="number" min={7} max={28} step={1} placeholder="Card default" value={elementStyle.desktopSize ?? ""} onChange={(event) => updateElementStyle(item.key, "desktopSize", event.target.value === "" ? null : Number(event.target.value))} />
                  </label>
                  <label className="field-label">Phone text size (7–28px)
                    <input className="text-input" type="number" min={7} max={28} step={1} placeholder="Card default" value={elementStyle.phoneSize ?? ""} onChange={(event) => updateElementStyle(item.key, "phoneSize", event.target.value === "" ? null : Number(event.target.value))} />
                  </label>
                  <button className="button button-outline" type="button" onClick={() => setDraft((current) => ({
                    ...current,
                    [kind]: {
                      ...current[kind],
                      elementStyles: {
                        ...current[kind].elementStyles,
                        [item.key]: { color: null, desktopSize: null, phoneSize: null },
                      },
                    },
                  }))}>Use card default text style</button>
                </>}
              </div>
            </details>;
          })}
        </div>
      </section>

      <div className="admin-marketplace-card-colors">
        {COLOR_FIELDS.map(({ key, label, sellerDefault, buyerDefault }) => <label className="admin-marketplace-card-color" key={key}>
          <span>{label} color</span>
          <input aria-label={`${kind} card ${label.toLowerCase()} color`} type="color" value={settings[key] ?? (kind === "seller" ? sellerDefault : buyerDefault)} onChange={(event) => updateColor(key, event.target.value)} />
        </label>)}
      </div>

      <div className="admin-marketplace-card-sizes">
        {SIZE_FIELDS.map(({ key, label, min, max }) => <label className="field-label" key={key}>
          {label} ({min}–{max}px)
          <input className="text-input" type="number" min={min} max={max} step={1} placeholder="Current design" value={settings[key] ?? ""} onChange={(event) => updateSize(key, event.target.value === "" ? null : Number(event.target.value))} />
        </label>)}
      </div>

      <div className="admin-marketplace-card-actions">
        <p>Card dimensions and seller photo area stay unchanged. Blank sizes and colors use the current design.</p>
        <div>
          <button className="button button-outline" type="button" disabled={saving} onClick={() => void reset()}>Reset {kind} to current design</button>
          <button className="button button-dark" type="submit" disabled={saving}>{saving ? "Saving…" : "Save card design"}</button>
        </div>
      </div>
    </form>
  </section>;
}
