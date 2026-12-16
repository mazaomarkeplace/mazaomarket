"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { getSupabaseBrowserClient } from "@/lib/supabase";

const CONFIRMATION_PHRASE = "CLEAR MARKETPLACE TRADING DATA";

type ResetPreview = {
  ordersCount: number;
  itemsCount: number;
  verifiedSalesCount: number;
  blockedOrderCount: number;
  paymentProofCount: number;
  payoutReceiptCount: number;
  pendingFileCleanupCount: number;
};

function isResetPreview(value: unknown): value is ResetPreview {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const preview = value as Record<string, unknown>;
  return [
    "ordersCount",
    "itemsCount",
    "verifiedSalesCount",
    "blockedOrderCount",
    "paymentProofCount",
    "payoutReceiptCount",
    "pendingFileCleanupCount",
  ].every((key) => typeof preview[key] === "number" && Number.isSafeInteger(preview[key]) && preview[key] >= 0);
}

export default function MarketplaceTradingDataReset({ placement, onReset }: {
  placement: "orders" | "ledger";
  onReset: () => void | Promise<void>;
}) {
  const [preview, setPreview] = useState<ResetPreview | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [backupFingerprint, setBackupFingerprint] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [busy, setBusy] = useState<"backup" | "reset" | "">("");
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);

  const loadPreview = useCallback(async (isCurrent: () => boolean = () => true) => {
    const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
    if (error) throw error;
    if (!session) throw new Error("Admin session expired. Sign in again to manage marketplace data.");
    const response = await fetch("/api/admin/marketplace-data-reset", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Could not load the marketplace data reset preview.");
    if (!isResetPreview(result)) throw new Error("Marketplace data reset preview is invalid.");
    if (isCurrent()) setPreview(result);
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void loadPreview(() => active).catch((error: unknown) => {
        if (active) {
          setMessage(error instanceof Error ? error.message : "Could not load the marketplace data reset preview.");
          setMessageIsError(true);
        }
      }).finally(() => {
        if (active) setLoadingPreview(false);
      });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loadPreview]);

  const downloadBackup = async () => {
    setBusy("backup");
    setMessage("");
    try {
      const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
      if (error) throw error;
      if (!session) throw new Error("Admin session expired. Sign in again to download the backup.");
      const response = await fetch("/api/admin/marketplace-data-reset?export=1", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error ?? "Could not prepare the marketplace trading backup.");
      }
      const fingerprint = response.headers.get("X-Marketplace-Backup-Fingerprint") ?? "";
      if (!/^[a-f0-9]{32}$/.test(fingerprint)) throw new Error("The backup was created without a valid verification token.");
      const backup = await response.blob();
      if (!backup.size) throw new Error("The marketplace trading backup was empty.");
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? "marketplace-trading-data-backup.zip";
      const downloadUrl = URL.createObjectURL(backup);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      setBackupFingerprint(fingerprint);
      await loadPreview();
      setMessage("The backup was downloaded to your device. Store it securely before clearing the data.");
      setMessageIsError(false);
    } catch (error) {
      setBackupFingerprint("");
      setMessage(error instanceof Error ? error.message : "Could not download the marketplace trading backup.");
      setMessageIsError(true);
    } finally {
      setBusy("");
    }
  };

  const clearTradingData = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (confirmation !== CONFIRMATION_PHRASE || !backupFingerprint || preview?.blockedOrderCount) return;
    setBusy("reset");
    setMessage("");
    try {
      const { data: { session }, error } = await getSupabaseBrowserClient().auth.getSession();
      if (error) throw error;
      if (!session) throw new Error("Admin session expired. Sign in again to clear marketplace data.");
      const response = await fetch("/api/admin/marketplace-data-reset", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation, backupFingerprint }),
      });
      const result = await response.json();
      if (!response.ok) {
        setBackupFingerprint("");
        if (response.status === 409) {
          await loadPreview();
        }
        throw new Error(result.error ?? "Could not clear marketplace trading data.");
      }
      setBackupFingerprint("");
      setConfirmation("");
      let refreshWarning = "";
      try {
        await onReset();
      } catch {
        refreshWarning = " The trading data was cleared, but the ledger or order list could not refresh.";
      }
      try {
        await loadPreview();
      } catch {
        refreshWarning += " The reset preview could not refresh; reopen this panel to check it.";
      }
      setMessage(`${result.warning ?? `Deleted ${Number(result.deletedOrders ?? 0)} orders and ${Number(result.deletedItems ?? 0)} order items. Subscription history and marketplace listings were not deleted.`}${refreshWarning}`);
      setMessageIsError(Boolean(result.warning || refreshWarning));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not clear marketplace trading data.");
      setMessageIsError(true);
    } finally {
      setBusy("");
    }
  };

  const isBusy = busy !== "";
  const isEmpty = preview?.ordersCount === 0 && preview.itemsCount === 0 && preview.pendingFileCleanupCount === 0;
  const title = placement === "orders" ? "Clear Marketplace Orders data" : "Clear Marketplace Orders and ledger sales";

  return <section className="admin-trading-data-reset" aria-labelledby={`trading-data-reset-${placement}`}>
    <div>
      <span className="dialog-kicker">IRREVERSIBLE ADMIN ACTION</span>
      <h2 id={`trading-data-reset-${placement}`}>{title}</h2>
      <p>Either reset action clears the shared Marketplace Orders history and verified sales shown in the Seller Price Ledger. Paid subscription history and subscription totals, listings, carts, accounts, and settings remain.</p>
    </div>
    {preview
      ? <dl className="admin-trading-data-reset-counts">
        <div><dt>Orders</dt><dd>{preview.ordersCount}</dd></div>
        <div><dt>Order items</dt><dd>{preview.itemsCount}</dd></div>
        <div><dt>Verified ledger sales</dt><dd>{preview.verifiedSalesCount}</dd></div>
        <div><dt>Payment proofs / payout receipts</dt><dd>{preview.paymentProofCount} / {preview.payoutReceiptCount}</dd></div>
        {preview.pendingFileCleanupCount > 0 && <div><dt>Files awaiting cleanup</dt><dd>{preview.pendingFileCleanupCount}</dd></div>}
      </dl>
      : <p className="admin-trading-data-reset-note">{loadingPreview ? "Loading reset preview…" : message || "Reset preview is unavailable."}</p>}
    {preview && preview.blockedOrderCount > 0 && <p className="admin-trading-data-reset-note" role="status">
      Reset is blocked while {preview.blockedOrderCount} order{preview.blockedOrderCount === 1 ? "" : "s"} still have active activity or unresolved payment, delivery, dispute, payout, or refund work.
    </p>}
    {preview && <div className="admin-trading-data-reset-actions">
      <button className="button button-outline" type="button" disabled={isBusy} onClick={() => void downloadBackup()}>
        {busy === "backup" ? "Preparing backup…" : backupFingerprint ? "Download a new backup" : "Download backup before clearing"}
      </button>
      <form className="admin-trading-data-reset-confirm" onSubmit={(event) => void clearTradingData(event)}>
        <label className="field-label">Type {CONFIRMATION_PHRASE} to confirm
          <input className="text-input" value={confirmation} onChange={(event) => setConfirmation(event.currentTarget.value)} autoComplete="off" spellCheck={false} />
        </label>
        <button className="button button-danger" type="submit" disabled={
          isBusy || isEmpty || !backupFingerprint || confirmation !== CONFIRMATION_PHRASE ||
          loadingPreview || preview.blockedOrderCount > 0
        }>{busy === "reset" ? "Clearing trading data…" : "Permanently clear trading data"}</button>
      </form>
    </div>}
    {message && preview && <p className={messageIsError ? "admin-ledger-error" : "admin-trading-data-reset-success"} role={messageIsError ? "alert" : "status"}>{message}</p>}
  </section>;
}
