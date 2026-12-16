"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import UserGuideContent from "./user-guide-content";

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

export default function LegalDocumentsPage({ section }: { section: Section }) {
  const [documents, setDocuments] = useState<LegalDocuments | null>(null);
  const [error, setError] = useState("");

  const loadDocuments = useCallback(async () => {
    try {
      const response = await fetch("/api/legal-documents", { cache: "no-store" });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error : "Could not load the legal documents.";
        throw new Error(message);
      }
      if (!isLegalDocuments(result)) throw new Error("Saved legal document content is invalid.");
      setDocuments(result);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load the legal documents.");
    }
  }, []);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void loadDocuments();
    };
    const initialLoad = window.setTimeout(refreshIfVisible, 0);
    const interval = window.setInterval(refreshIfVisible, 5 * 60_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [loadDocuments]);

  const selected = documents?.[section];
  const isTerms = section === "terms";
  const title = isTerms ? "Terms and Conditions" : "Privacy and Security";
  const secondaryTitle = isTerms ? "Privacy and Security" : "Terms and Conditions";
  const secondaryPath = isTerms ? "/privacy-security" : "/terms-and-conditions";
  const englishId = isTerms ? "english-terms" : "english-privacy-security";
  const swahiliId = isTerms ? "swahili-terms" : "swahili-privacy-security";

  return <main className="user-guide-page">
    <div className="user-guide-topbar">
      <Link href="/" className="user-guide-back">Back to marketplace</Link>
      <span>MAZAOMARKET · LEGAL INFORMATION</span>
    </div>
    <header className="user-guide-header">
      <p className="dialog-kicker">MAZAOMARKET</p>
      <h1>{title}</h1>
      <p>{isTerms
        ? "Rules and responsibilities for using Mazaomarket and connecting with other marketplace users."
        : "How Mazaomarket handles personal information and protects accounts and marketplace data."}</p>
      <nav className="user-guide-contents" aria-label={`${title} languages`}>
        <a href={`#${englishId}`}>English</a>
        <a href={`#${swahiliId}`}>Kiswahili</a>
        <Link href={secondaryPath}>{secondaryTitle}</Link>
      </nav>
    </header>

    {selected ? <>
      <article id={englishId} className="user-guide-language">
        <UserGuideContent content={selected.englishContent} />
      </article>
      <article id={swahiliId} className="user-guide-language user-guide-swahili">
        <UserGuideContent content={selected.swahiliContent} />
      </article>
      <p className="user-guide-updated">Last updated {new Date(selected.updatedAt).toLocaleString()}.</p>
      {error && <p className="user-guide-refresh-note" role="status">{error} Showing the last loaded version.</p>}
    </> : error
      ? <div className="user-guide-load-error" role="alert">
        <p>{error}</p>
        <button className="button button-dark" type="button" onClick={() => void loadDocuments()}>Try again</button>
      </div>
      : <p className="user-guide-loading" role="status">Loading the latest version…</p>}
  </main>;
}
