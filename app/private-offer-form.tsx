"use client";

import { FormEvent, useState } from "react";

import { calculateListingPrice } from "@/lib/listing-pricing";
import type { WeightUnit } from "@/lib/weight-units";

type Currency = "TZS" | "USD";
type Unit = WeightUnit;
type Processing = "Processed" | "Unprocessed";

export type PrivateOfferDetails = {
  requestId: number;
  threadId: string | null;
  feeRate: number;
  usdEnabled: boolean;
  defaultCurrency: Currency;
  submitting: boolean;
  onSubmit: (details: Record<string, unknown>) => void;
};

export type FinalizedOfferDetails = {
  produceName: string;
  weight: number;
  unit: Unit;
  color: string;
  shape: Processing;
  quality: string;
  country: string;
  region: string;
  district: string;
};

async function encodeCertificate(file: File) {
  if (file.size > 10 * 1024 * 1024 || !["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
    throw new Error("Choose a PDF, JPG, or PNG produce quality certificate smaller than 10 MB.");
  }
  const bytes = await file.arrayBuffer();
  let binary = "";
  const chunk = new Uint8Array(bytes);
  for (let index = 0; index < chunk.length; index += 0x8000) {
    binary += String.fromCharCode(...chunk.subarray(index, index + 0x8000));
  }
  return { data: `data:${file.type};base64,${btoa(binary)}`, name: file.name.slice(0, 180), type: file.type };
}

async function encodeProducePhoto(file: File) {
  if (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png"].includes(file.type)) {
    throw new Error("Choose a JPG or PNG product photo smaller than 5 MB.");
  }
  const bitmap = await createImageBitmap(file);
  const side = 800;
  const sourceSide = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Image processing is unavailable.");
  }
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

export function FinalizePrivateOfferForm({
  offer,
  submitting,
  onSubmit,
}: {
  offer: FinalizedOfferDetails;
  submitting: boolean;
  onSubmit: (details: Record<string, string | number | null>) => void;
}) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    onSubmit({
      action: "confirm_offer",
      produceName: String(values.get("produceName") ?? ""),
      weight: Number(values.get("weight")),
      unit: String(values.get("unit") ?? ""),
      color: String(values.get("color") ?? ""),
      shape: String(values.get("shape") ?? "Unprocessed") as Processing,
      quality: String(values.get("quality") ?? "").trim() || "Not specified",
      country: String(values.get("country") ?? ""),
      region: String(values.get("region") ?? ""),
      district: String(values.get("district") ?? ""),
    });
  };
  return <form className="account-form private-offer-form" onSubmit={submit}>
    <label>Product name<input name="produceName" required maxLength={120} defaultValue={offer.produceName} /></label>
    <div className="form-row">
      <label>Weight<input name="weight" type="number" min="0.001" step="any" required defaultValue={offer.weight} /></label>
      <label>Unit<select name="unit" defaultValue={offer.unit}><option value="kg">Kilograms (kg)</option><option value="tons">Tons (t)</option></select></label>
    </div>
    <div className="form-row">
      <label>Variety (optional)<input name="color" maxLength={100} defaultValue={offer.color} /></label>
      <label>Grade (optional)<input name="quality" maxLength={200} defaultValue={offer.quality === "Not specified" ? "" : offer.quality} /></label>
      <label>Processing<select name="shape" defaultValue={offer.shape}><option value="Unprocessed">Unprocessed</option><option value="Processed">Processed</option></select></label>
    </div>
    <div className="form-row">
      <label>Country<input name="country" required maxLength={100} defaultValue={offer.country} /></label>
      <label>Region<input name="region" required maxLength={100} defaultValue={offer.region} /></label>
      <label>District<input name="district" required maxLength={100} defaultValue={offer.district} /></label>
    </div>
    <p className="commerce-note">The accepted seller price and currency are locked and cannot be changed here.</p>
    <button className="button button-dark" type="submit" disabled={submitting}>{submitting ? "Confirming details…" : "Confirm final product details"}</button>
  </form>;
}

export default function PrivateOfferForm({
  requestId,
  threadId,
  feeRate,
  usdEnabled,
  defaultCurrency,
  submitting,
  onSubmit,
}: PrivateOfferDetails) {
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [sellerAmount, setSellerAmount] = useState("");
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const photo = values.get("image");
    if (!(photo instanceof File)) {
      setPhotoError("Attach a product photo to your offer.");
      return;
    }
    setPreparingPhoto(true);
    setPhotoError("");
    try {
      const imageData = await encodeProducePhoto(photo);
      const certificate = values.get("certificate");
      const certificateData = certificate instanceof File && certificate.size > 0
        ? await encodeCertificate(certificate)
        : null;
      onSubmit({
        action: "send_offer",
        requestId,
        threadId,
        availabilityConfirmed: values.get("availabilityConfirmed") === "on",
        produceName: String(values.get("produceName") ?? ""),
        weight: Number(values.get("weight")),
        unit: String(values.get("unit") ?? ""),
        color: String(values.get("color") ?? ""),
        shape: String(values.get("shape") ?? ""),
        quality: String(values.get("quality") ?? "").trim() || "Not specified",
        country: String(values.get("country") ?? ""),
        region: String(values.get("region") ?? ""),
        district: String(values.get("district") ?? ""),
        sellerAmount: Number(sellerAmount),
        currency,
        imageData,
        certificateData,
      });
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "Could not prepare the product photo.");
    } finally {
      setPreparingPhoto(false);
    }
  };

  const parsedAmount = Number(sellerAmount);
  const price = Number.isFinite(parsedAmount) && parsedAmount > 0
    ? calculateListingPrice(parsedAmount, currency, feeRate)
    : null;
  const formatAmount = (amount: number) => `${currency === "TZS" ? "TSh" : "$"} ${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: currency === "USD" ? 2 : 0,
    maximumFractionDigits: currency === "USD" ? 2 : 0,
  }).format(amount)}`;

  return (
    <form className="account-form private-offer-form" onSubmit={submit}>
      <label>Product name<input name="produceName" required maxLength={120} /></label>
      <div className="form-row">
        <label>Weight<input name="weight" type="number" min="0.001" step="any" required /></label>
        <label>Unit<select name="unit" defaultValue="kg"><option value="kg">Kilograms (kg)</option><option value="tons">Tons (t)</option></select></label>
      </div>
      <div className="form-row">
        <label>Variety (optional)<input name="color" maxLength={100} /></label>
        <label>Grade (optional)<input name="quality" maxLength={200} /></label>
        <label>Processing<select name="shape" defaultValue="Unprocessed"><option value="Unprocessed">Unprocessed</option><option value="Processed">Processed</option></select></label>
      </div>
      <div className="form-row">
        <label>Country<input name="country" required maxLength={100} /></label>
        <label>Region<input name="region" required maxLength={100} /></label>
        <label>District<input name="district" required maxLength={100} /></label>
      </div>
      <label>Product photo<input name="image" type="file" accept="image/jpeg,image/png" required /><small>JPG or PNG · square crop · max 5 MB</small></label>
      <label>Produce quality certificate <small>(optional — shown privately to buyer and seller)</small><input name="certificate" type="file" accept="application/pdf,image/jpeg,image/png" /><small>PDF, JPG, or PNG · max 10 MB</small></label>
      <label className="private-offer-availability-confirmation">
        <input name="availabilityConfirmed" type="checkbox" required />
        I confirm this product is currently available and I will honor this offer during the buyer’s payment window.
      </label>
      {photoError && <p className="commerce-warning" role="alert">{photoError}</p>}
      <div className="form-row">
        <label>Your price<input type="number" min="0.01" step="any" required value={sellerAmount} onChange={(event) => setSellerAmount(event.target.value)} /></label>
        <label>Currency<select value={currency} onChange={(event) => setCurrency(event.target.value as Currency)}><option value="TZS">TSh</option>{usdEnabled && <option value="USD">USD</option>}</select></label>
      </div>
      {price && <p className="private-offer-price-preview">
        Your price: <strong>{formatAmount(price.sellerPrice)}</strong>
        <span> · Mazaomarket fee: {formatAmount(price.platformFeeAmount)} · Buyer total: {formatAmount(price.marketPrice)}.</span>
      </p>}
      <button className="button button-dark" type="submit" disabled={submitting || preparingPhoto}>{preparingPhoto ? "Preparing photo…" : submitting ? "Sending offer…" : "Send private offer"}</button>
    </form>
  );
}
