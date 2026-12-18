"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase";

const MAX_CONTENT_LENGTH = 30000;

type AboutContent = {
  englishContent: string;
  swahiliContent: string;
  updatedAt: string;
};

function isAboutContent(value: unknown): value is AboutContent {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.englishContent === "string" &&
    typeof candidate.swahiliContent === "string" &&
    typeof candidate.updatedAt === "string";
}

function getError(result: unknown, fallback: string) {
  return typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
    ? result.error : fallback;
}

export default function AdminAboutPage({ onNotice }: { onNotice: (message: string) => void }) {
  const [saved, setSaved] = useState<AboutContent | null>(null);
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

    const response = await fetch("/api/admin/about", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    });
    const result: unknown = await response.json();
    if (!response.ok) throw new Error(getError(result, "Could not load About page content."));
    if (!isAboutContent(result)) throw new Error("Saved About page content is invalid.");
    setSaved(result);
    setEnglishDraft(result.englishContent);
    setSwahiliDraft(result.swahiliContent);
    setLoaded(true);
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void load().catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : "Could not load About page content.";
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
    if (englishDraft.length > MAX_CONTENT_LENGTH || swahiliDraft.length > MAX_CONTENT_LENGTH) {
      onNotice(`Each version must be ${MAX_CONTENT_LENGTH.toLocaleString()} characters or fewer.`);
      return;
    }

    setBusy(true);
    try {
      const { data: { session }, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
      if (sessionError) throw sessionError;
      if (!session) throw new Error("Admin session expired.");

      const response = await fetch("/api/admin/about", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ englishContent: englishDraft, swahiliContent: swahiliDraft }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(getError(result, "Could not save About page content."));
      if (!isAboutContent(result)) throw new Error("The saved About page content is invalid.");
      setSaved(result);
      setEnglishDraft(result.englishContent);
      setSwahiliDraft(result.swahiliContent);
      onNotice("About page saved. The public page will update automatically.");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not save About page content.");
    } finally {
      setBusy(false);
    }
  };

  const changed = saved
    ? englishDraft !== saved.englishContent || swahiliDraft !== saved.swahiliContent
    : false;

  return <section className="admin-listing-fee-panel admin-user-guide-panel" aria-labelledby="admin-about-heading">
    <div className="admin-page-heading">
      <div>
        <div className="dialog-kicker">PUBLIC WEBSITE CONTENT</div>
        <h1 id="admin-about-heading">About Mazaomarket</h1>
        <p>Edit the English and Kiswahili versions shown on the public About page.</p>
      </div>
      <Link className="button button-outline" href="/about" target="_blank" rel="noreferrer">Preview public page</Link>
    </div>
    <div className="admin-listing-fee-editor admin-user-guide-editor">
      <p>Use Markdown headings with #, ##, or ###, paragraphs, and - bullets. Use **text** for bold.</p>
      <label className="field-label" htmlFor="admin-about-english">English version</label>
      <textarea
        id="admin-about-english"
        className="admin-payment-instructions-textarea admin-user-guide-textarea"
        value={englishDraft}
        maxLength={MAX_CONTENT_LENGTH}
        disabled={!loaded || busy}
        onChange={(event) => setEnglishDraft(event.target.value)}
      />
      <p>{englishDraft.length.toLocaleString()} / {MAX_CONTENT_LENGTH.toLocaleString()} characters</p>
      <label className="field-label" htmlFor="admin-about-swahili">Kiswahili version</label>
      <textarea
        id="admin-about-swahili"
        className="admin-payment-instructions-textarea admin-user-guide-textarea"
        value={swahiliDraft}
        maxLength={MAX_CONTENT_LENGTH}
        disabled={!loaded || busy}
        onChange={(event) => setSwahiliDraft(event.target.value)}
      />
      <p>{swahiliDraft.length.toLocaleString()} / {MAX_CONTENT_LENGTH.toLocaleString()} characters</p>
      <div className="admin-listing-fee-actions">
        <button className="button button-dark" type="button" disabled={!loaded || busy || !changed} onClick={() => void save()}>
          {busy ? "Saving…" : "Save About page"}
        </button>
        <button
          className="button button-outline"
          type="button"
          disabled={!loaded || busy || !changed}
          onClick={() => {
            setEnglishDraft(saved?.englishContent ?? "");
            setSwahiliDraft(saved?.swahiliContent ?? "");
          }}
        >Discard changes</button>
      </div>
      {saved && <small>Last updated {new Date(saved.updatedAt).toLocaleString()}.</small>}
      {!loaded && <div className="admin-user-guide-load-state" role={loadError ? "alert" : "status"}>
        <span>{loadError || "Loading saved About page content…"}</span>
        {loadError && <button className="button button-outline" type="button" onClick={() => void load().catch((error: unknown) => {
          const message = error instanceof Error ? error.message : "Could not load About page content.";
          setLoadError(message);
          onNotice(message);
        })}>Retry</button>}
      </div>}
    </div>
  </section>;
}
