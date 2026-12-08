"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

import { fetchWithWebsiteSession } from "@/lib/client-website-session";

type PayoutMethodType = "bank" | "mobile_money" | "lipa_number";
type PayoutMethod = {
  id: string;
  methodType: PayoutMethodType;
  provider: string;
  accountName: string;
  accountNumber: string;
  referenceNumber: string;
  isPrimary: boolean;
};

type PayoutInformationResponse = {
  payoutMethods: PayoutMethod[];
  addedAt: string | null;
  updatedAt: string | null;
  canEdit: boolean;
  editUnlocked: boolean;
  editableAt: string | null;
};

const methodLabels: Record<PayoutMethodType, string> = {
  bank: "Bank Account",
  mobile_money: "Mobile Money",
  lipa_number: "Lipa Number",
};

function formatPayoutDate(value: string) {
  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Dar_es_Salaam",
  }) + " Tanzania time";
}

function createPayoutMethod(isPrimary = false): PayoutMethod {
  return {
    id: crypto.randomUUID(),
    methodType: "bank",
    provider: "",
    accountName: "",
    accountNumber: "",
    referenceNumber: "",
    isPrimary,
  };
}

export default function BankInformationPanel({ onNotice }: { onNotice: (message: string) => void }) {
  const [payoutMethods, setPayoutMethods] = useState<PayoutMethod[]>([]);
  const [addedAt, setAddedAt] = useState<string | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [editUnlocked, setEditUnlocked] = useState(false);
  const [editableAt, setEditableAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  const applyResponse = useCallback((information: PayoutInformationResponse) => {
    setPayoutMethods(information.payoutMethods);
    setAddedAt(information.addedAt);
    setCanEdit(information.canEdit);
    setEditUnlocked(information.editUnlocked);
    setEditableAt(information.editableAt);
    setLoadError("");
  }, []);

  const load = useCallback(async () => {
    const response = await fetchWithWebsiteSession("/api/website-bank-information", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Could not load your payout information.");
    applyResponse(result as PayoutInformationResponse);
  }, [applyResponse]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void load().catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : "Could not load your payout information.";
        setLoadError(message);
        onNotice(message);
      }).finally(() => {
        if (active) setLoading(false);
      });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [load, onNotice]);

  const updateMethod = (index: number, patch: Partial<PayoutMethod>) => {
    setPayoutMethods((current) => current.map((method, methodIndex) =>
      methodIndex === index ? { ...method, ...patch } : method
    ));
  };

  const setPrimaryMethod = (index: number) => {
    setPayoutMethods((current) => current.map((method, methodIndex) => ({
      ...method,
      isPrimary: methodIndex === index,
    })));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit || payoutMethods.length === 0) return;
    setSaving(true);
    try {
      const response = await fetchWithWebsiteSession("/api/website-bank-information", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payoutMethods: payoutMethods.map(({ methodType, provider, accountName, accountNumber, referenceNumber, isPrimary }) => ({
            methodType,
            provider,
            accountName,
            accountNumber,
            referenceNumber,
            isPrimary,
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save your payout information.");
      applyResponse(result as PayoutInformationResponse);
      onNotice("Payout information saved. Keep your selected method and details accurate so payments can be processed correctly.");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not save your payout information.");
    } finally {
      setSaving(false);
    }
  };

  const hasPayoutInformation = Boolean(addedAt);

  return <section className="bank-information-panel">
    <div className="dialog-kicker">SELLER PAYOUT DETAILS</div>
    <h2 id="dialog-title">My bank details</h2>
    <p className="dialog-copy">Choose a bank account, mobile money number, or Lipa number for receiving payments from your sales. You can save several methods and select one as your primary payout method.</p>
    {loading ? <p className="admin-empty">Loading your payout information…</p> : loadError ? <div className="user-bank-information-error"><p>{loadError}</p><button className="button button-outline" type="button" onClick={() => {
      setLoading(true);
      void load().catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Could not load your payout information.";
        setLoadError(message);
        onNotice(message);
      }).finally(() => setLoading(false));
    }}>Try again</button></div> : <>
      {canEdit && <p className="bank-information-lock-warning"><strong>Important:</strong> After saving, payout information cannot be edited or deleted for six (6) months unless an administrator grants a one-time edit. Verify all methods and choose the primary method carefully.</p>}
      {editUnlocked && <p className="bank-information-unlocked">An administrator has allowed one update. Your account will be locked again after you save.</p>}
      {!canEdit && editableAt && <p className="bank-information-lock-status">You can edit these details after {formatPayoutDate(editableAt)} unless an administrator grants a one-time edit.</p>}
      <form className="form-stack bank-information-form" onSubmit={save}>
        {payoutMethods.length === 0 && <p className="admin-empty">No payout methods saved yet. Add at least one method to receive seller payouts.</p>}
        <div className="payout-methods-list">
          {payoutMethods.map((method, index) => {
            const providerLabel = method.methodType === "bank" ? "Bank Name"
              : method.methodType === "mobile_money" ? "Mobile Network / Provider"
                : "Lipa Number Provider";
            const accountNameLabel = method.methodType === "bank" ? "Account Holder Name"
              : method.methodType === "mobile_money" ? "Registered Name"
                : "Business / Registered Name";
            const accountNumberLabel = method.methodType === "bank" ? "Bank Account Number"
              : method.methodType === "mobile_money" ? "Mobile Money Phone Number"
                : "Lipa / Till / Paybill Number";
            return <fieldset className="payout-method-card" key={method.id}>
              <legend>{methodLabels[method.methodType]} {method.isPrimary ? "· Primary" : ""}</legend>
              <label className="field-label">Payout method
                <select className="text-input" value={method.methodType} disabled={!canEdit || saving} onChange={(event) => updateMethod(index, { methodType: event.target.value as PayoutMethodType })}>
                  {Object.entries(methodLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
              </label>
              <label className="field-label">{providerLabel}
                <input className="text-input" required maxLength={120} value={method.provider} disabled={!canEdit || saving} onChange={(event) => updateMethod(index, { provider: event.target.value })} autoComplete="organization" />
              </label>
              <label className="field-label">{accountNameLabel}
                <input className="text-input" required maxLength={120} value={method.accountName} disabled={!canEdit || saving} onChange={(event) => updateMethod(index, { accountName: event.target.value })} autoComplete="name" />
              </label>
              <label className="field-label">{accountNumberLabel}
                <input className="text-input" required minLength={4} maxLength={64} value={method.accountNumber} disabled={!canEdit || saving} onChange={(event) => updateMethod(index, { accountNumber: event.target.value })} autoComplete="off" />
              </label>
              <label className="field-label">Payment reference number (optional)
                <input className="text-input" maxLength={120} value={method.referenceNumber} disabled={!canEdit || saving} onChange={(event) => updateMethod(index, { referenceNumber: event.target.value })} autoComplete="off" />
              </label>
              <div className="payout-method-actions">
                <label className="payout-method-primary"><input type="radio" name="primary-payout-method" checked={method.isPrimary} disabled={!canEdit || saving} onChange={() => setPrimaryMethod(index)} /> Use as primary</label>
                {canEdit && <button className="button button-outline" type="button" disabled={saving} onClick={() => setPayoutMethods((current) => {
                  const remaining = current.filter((_, methodIndex) => methodIndex !== index);
                  if (remaining.length && !remaining.some((item) => item.isPrimary)) remaining[0] = { ...remaining[0], isPrimary: true };
                  return remaining;
                })}>Remove</button>}
              </div>
            </fieldset>;
          })}
        </div>
        {payoutMethods.length >= 3 && <p className="admin-empty">{payoutMethods.length > 3 ? "Maximum of 3 payout methods. Remove extras before saving." : "Maximum of 3 payout methods. Remove one to add another."}</p>}
        {canEdit && payoutMethods.length < 3 && <button className="button button-outline payout-method-add" type="button" disabled={saving} onClick={() => setPayoutMethods((current) => [...current, createPayoutMethod(current.length === 0)])}>{payoutMethods.length ? "Add another payout method" : "Add a payout method"}</button>}
        {addedAt && <p className="bank-information-added-date">Payout information first added: {formatPayoutDate(addedAt)}</p>}
        {canEdit && <button className="button button-dark form-submit" type="submit" disabled={saving || payoutMethods.length === 0 || payoutMethods.length > 3 || !payoutMethods.some((method) => method.isPrimary)}>{saving ? "Saving…" : hasPayoutInformation ? "Save payout information" : "Save payout methods"}</button>}
      </form>
    </>}
  </section>;
}
