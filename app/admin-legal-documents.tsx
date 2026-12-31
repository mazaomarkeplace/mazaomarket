"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase";

const MAX_DOCUMENT_LENGTH = 30000;

type LegalDocument = {
  englishContent: string;
  swahiliContent: string;
  updatedAt: string;
};

type LegalDocuments = {
  terms: LegalDocument;
  privacySecurity: LegalDocument;
};

type Section = "terms" | "privacySecurity";

function isLegalDocuments(value: unknown): value is LegalDocuments {
  if (typeof value !== "object" || value === null) return false;
  const result = value as Record<string, unknown>;
  return ["terms", "privacySecurity"].every((key) => {
    const document = result[key];
    if (typeof document !== "object" || document === null) return false;
    const candidate = document as Record<string, unknown>;
    return typeof candidate.englishContent === "string" &&
      typeof candidate.swahiliContent === "string" &&
      typeof candidate.updatedAt === "string";
  });
}

export default function AdminLegalDocuments({
  section,
  onNotice,
}: {
  section: Section;
  onNotice: (message: string) => void;
}) {
  const [saved, setSaved] = useState<LegalDocuments | null>(null);
  const [englishDraft, setEnglishDraft] = useState("");
  const [swahiliDraft, setSwahiliDraft] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError("");
    if (!isSupabaseConfigured) throw new Error("The admin service is not connected.");
    const { data: { session }, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
    if (sessionError) throw sessionError;
    if (!session) throw new Error("Admin session expired.");

    const response = await fetch("/api/admin/legal-documents", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
        ? result.error : "Could not load legal documents.";
      throw new Error(message);
    }
    if (!isLegalDocuments(result)) throw new Error("Saved legal document content is invalid.");
    setSaved(result);
    setEnglishDraft(result[section].englishContent);
    setSwahiliDraft(result[section].swahiliContent);
    setLoaded(true);
  }, [section]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void load().catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : "Could not load legal documents.";
        setLoadError(message);
        onNotice(message);
      });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [load, onNotice]);

  const save = async () => {
    if (!englishDraft.trim() || !swahiliDraft.trim()) {
      onNotice("Enter both the English and Kiswahili versions before saving.");
      return;
    }
    if (englishDraft.length > MAX_DOCUMENT_LENGTH || swahiliDraft.length > MAX_DOCUMENT_LENGTH) {
      onNotice(`Each version must be ${MAX_DOCUMENT_LENGTH.toLocaleString()} characters or fewer.`);
      return;
    }

    setBusy(true);
    try {
      const { data: { session }, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
      if (sessionError) throw sessionError;
      if (!session) throw new Error("Admin session expired.");

      const response = await fetch("/api/admin/legal-documents", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          section,
          englishContent: englishDraft,
          swahiliContent: swahiliDraft,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error : "Could not save the legal document.";
        throw new Error(message);
      }
      if (!isLegalDocuments(result)) throw new Error("The saved legal document content is invalid.");
      setSaved(result);
      setEnglishDraft(result[section].englishContent);
      setSwahiliDraft(result[section].swahiliContent);
      onNotice(`${section === "terms" ? "Terms and Conditions" : "Privacy and Security"} saved. The public page will update automatically.`);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not save the legal document.");
    } finally {
      setBusy(false);
    }
  };

  const title = section === "terms" ? "Terms and Conditions" : "Privacy and Security";
  const publicPath = section === "terms" ? "/terms-and-conditions" : "/privacy-security";
  const savedDocument = saved?.[section];
  const changed = savedDocument
    ? englishDraft !== savedDocument.englishContent || swahiliDraft !== savedDocument.swahiliContent
    : false;

  return <section className="admin-listing-fee-panel admin-user-guide-panel" aria-labelledby="admin-legal-heading">
    <div className="admin-page-heading">
      <div>
        <div className="dialog-kicker">PUBLIC WEBSITE CONTENT</div>
        <h1 id="admin-legal-heading">{title}</h1>
        <p>Edit both language versions. Saving updates the public page and records this document’s new version date.</p>
      </div>
      <Link className="button button-outline" href={publicPath} target="_blank" rel="noreferrer">Preview public page</Link>
    </div>
    <div className={`admin-listing-fee-editor admin-user-guide-editor${section === "privacySecurity" ? " admin-user-guide-editor--unboxed" : ""}`}>
      <p>Use Markdown headings with #, ##, or ###, paragraphs, and - bullets. Use **text** for bold.</p>
      <label className="field-label" htmlFor={`admin-legal-${section}-english`}>English version</label>
      <textarea
        id={`admin-legal-${section}-english`}
        className="admin-payment-instructions-textarea admin-user-guide-textarea"
        value={englishDraft}
        maxLength={MAX_DOCUMENT_LENGTH}
        disabled={!loaded || busy}
        onChange={(event) => setEnglishDraft(event.target.value)}
      />
      <p>{englishDraft.length.toLocaleString()} / {MAX_DOCUMENT_LENGTH.toLocaleString()} characters</p>
      <label className="field-label" htmlFor={`admin-legal-${section}-swahili`}>Kiswahili version</label>
      <textarea
        id={`admin-legal-${section}-swahili`}
        className="admin-payment-instructions-textarea admin-user-guide-textarea"
        value={swahiliDraft}
        maxLength={MAX_DOCUMENT_LENGTH}
        disabled={!loaded || busy}
        onChange={(event) => setSwahiliDraft(event.target.value)}
      />
      <p>{swahiliDraft.length.toLocaleString()} / {MAX_DOCUMENT_LENGTH.toLocaleString()} characters</p>
      <div className="admin-listing-fee-actions">
        <button className="button button-dark" type="button" disabled={!loaded || busy || !changed} onClick={() => void save()}>
          {busy ? "Saving…" : `Save ${title}`}
        </button>
        <button
          className="button button-outline"
          type="button"
          disabled={!loaded || busy || !changed}
          onClick={() => {
            setEnglishDraft(savedDocument?.englishContent ?? "");
            setSwahiliDraft(savedDocument?.swahiliContent ?? "");
          }}
        >Discard changes</button>
      </div>
      {savedDocument && <small>Last updated {new Date(savedDocument.updatedAt).toLocaleString()}.</small>}
      {!loaded && <div className="admin-user-guide-load-state" role={loadError ? "alert" : "status"}>
        <span>{loadError || "Loading saved legal document…"}</span>
        {loadError && <button className="button button-outline" type="button" onClick={() => void load().catch((error: unknown) => {
          const message = error instanceof Error ? error.message : "Could not load legal documents.";
          setLoadError(message);
          onNotice(message);
        })}>Retry</button>}
      </div>}
    </div>
  </section>;
}
