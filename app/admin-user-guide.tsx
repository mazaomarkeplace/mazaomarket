"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { parseFaqContent } from "@/lib/faq-content";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase";

const MAX_GUIDE_LENGTH = 30000;

type UserGuide = {
  englishContent: string;
  swahiliContent: string;
  englishFaqContent: string;
  swahiliFaqContent: string;
  updatedAt: string;
};

type Section = "guide" | "faq";

function isUserGuide(value: unknown): value is UserGuide {
  if (typeof value !== "object" || value === null) return false;
  const result = value as Record<string, unknown>;
  return typeof result.englishContent === "string" &&
    typeof result.swahiliContent === "string" &&
    typeof result.englishFaqContent === "string" &&
    typeof result.swahiliFaqContent === "string" &&
    typeof result.updatedAt === "string";
}

export default function AdminUserGuide({ section = "guide", onNotice }: { section?: Section; onNotice: (message: string) => void }) {
  const [saved, setSaved] = useState<UserGuide | null>(null);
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

    const response = await fetch("/api/admin/user-guide", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
        ? result.error : "Could not load the user guide.";
      throw new Error(message);
    }
    if (!isUserGuide(result)) throw new Error("Saved user guide content is invalid.");
    setSaved(result);
    setEnglishDraft(section === "faq" ? result.englishFaqContent : result.englishContent);
    setSwahiliDraft(section === "faq" ? result.swahiliFaqContent : result.swahiliContent);
    setLoaded(true);
  }, [section]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void load().catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : section === "faq" ? "Could not load the FAQ." : "Could not load the user guide.";
        setLoadError(message);
        onNotice(message);
      });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [load, onNotice, section]);

  const save = async () => {
    if (!englishDraft.trim() || !swahiliDraft.trim()) {
      onNotice(`Enter both the English and Kiswahili ${section === "faq" ? "FAQ" : "guide"} before saving.`);
      return;
    }
    if (englishDraft.length > MAX_GUIDE_LENGTH || swahiliDraft.length > MAX_GUIDE_LENGTH) {
      onNotice(`Each version must be ${MAX_GUIDE_LENGTH.toLocaleString()} characters or fewer.`);
      return;
    }
    if (section === "faq") {
      try {
        parseFaqContent(englishDraft);
        parseFaqContent(swahiliDraft);
      } catch (error) {
        onNotice(error instanceof Error ? error.message : "Check the FAQ headings and answers.");
        return;
      }
    }

    const body = section === "faq"
      ? { englishFaqContent: englishDraft, swahiliFaqContent: swahiliDraft }
      : { englishContent: englishDraft, swahiliContent: swahiliDraft };
    const successMessage = section === "faq" ? "FAQ saved. Readers will see the updated version automatically." : "User guide saved. Readers will see the updated version automatically.";
    const errorMessage = section === "faq" ? "Could not save the FAQ." : "Could not save the user guide.";
    setBusy(true);
    try {
      const { data: { session }, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
      if (sessionError) throw sessionError;
      if (!session) throw new Error("Admin session expired.");

      const response = await fetch("/api/admin/user-guide", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error : errorMessage;
        throw new Error(message);
      }
      if (!isUserGuide(result)) throw new Error(`The saved ${section === "faq" ? "FAQ" : "user guide"} content is invalid.`);
      setSaved(result);
      setEnglishDraft(section === "faq" ? result.englishFaqContent : result.englishContent);
      setSwahiliDraft(section === "faq" ? result.swahiliFaqContent : result.swahiliContent);
      onNotice(successMessage);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : errorMessage);
    } finally {
      setBusy(false);
    }
  };

  const savedEnglish = section === "faq" ? saved?.englishFaqContent : saved?.englishContent;
  const savedSwahili = section === "faq" ? saved?.swahiliFaqContent : saved?.swahiliContent;
  const title = section === "faq" ? "FAQ editor" : "Buyer & Seller Guide";
  const slug = section === "faq" ? "faq" : "guide";
  const publicPath = section === "faq" ? "/faq" : "/user-guide";
  const helpText = section === "faq"
    ? "Use ## for section titles and ### for each question. Add the answer as plain text below each question; keep both language versions complete."
    : "Use Markdown headings with #, ##, or ###, paragraphs, and - bullets. Use **text** for bold. English appears first and Kiswahili follows it.";

  const changed = Boolean(saved) && (englishDraft !== savedEnglish || swahiliDraft !== savedSwahili);

  return <section className="admin-listing-fee-panel admin-user-guide-panel" aria-labelledby={`admin-${slug}-heading`}>
    <div className="admin-page-heading">
      <div>
        <div className="dialog-kicker">PUBLIC WEBSITE CONTENT</div>
        <h1 id={`admin-${slug}-heading`}>{title}</h1>
        <p>{section === "faq" ? "Edit the frequently asked questions in both languages." : "Edit both language versions here. Saving updates the public guide without a redeploy."}</p>
      </div>
      <Link className="button button-outline" href={publicPath} target="_blank" rel="noreferrer">Preview public {section === "faq" ? "FAQ" : "guide"}</Link>
    </div>
    <div className="admin-listing-fee-editor admin-user-guide-editor admin-user-guide-editor--unboxed">
      <p>{helpText}</p>
      <label className="field-label" htmlFor={`admin-${slug}-english`}>English version</label>
      <textarea id={`admin-${slug}-english`} className="admin-payment-instructions-textarea admin-user-guide-textarea"
        value={englishDraft} maxLength={MAX_GUIDE_LENGTH} disabled={!loaded || busy}
        onChange={(event) => setEnglishDraft(event.target.value)} />
      <p>{englishDraft.length.toLocaleString()} / {MAX_GUIDE_LENGTH.toLocaleString()} characters</p>
      <label className="field-label" htmlFor={`admin-${slug}-swahili`}>Kiswahili version</label>
      <textarea id={`admin-${slug}-swahili`} className="admin-payment-instructions-textarea admin-user-guide-textarea"
        value={swahiliDraft} maxLength={MAX_GUIDE_LENGTH} disabled={!loaded || busy}
        onChange={(event) => setSwahiliDraft(event.target.value)} />
      <p>{swahiliDraft.length.toLocaleString()} / {MAX_GUIDE_LENGTH.toLocaleString()} characters</p>
      <div className="admin-listing-fee-actions">
        <button className="button button-dark" type="button" disabled={!loaded || busy || !changed} onClick={() => void save()}>
          {busy ? "Saving…" : `Save ${section === "faq" ? "FAQ" : "user guide"}`}
        </button>
        <button className="button button-outline" type="button" disabled={!loaded || busy || !changed}
          onClick={() => {
            setEnglishDraft(savedEnglish ?? "");
            setSwahiliDraft(savedSwahili ?? "");
          }}>Discard changes</button>
      </div>
      {saved && <small>Last saved {new Date(saved.updatedAt).toLocaleString()}. Open pages refresh automatically within 30 seconds.</small>}
      {!loaded && <div className="admin-user-guide-load-state" role={loadError ? "alert" : "status"}>
        <span>{loadError || `Loading saved ${section === "faq" ? "FAQ" : "guide"}…`}</span>
        {loadError && <button className="button button-outline" type="button" onClick={() => void load().catch((error: unknown) => {
          const message = error instanceof Error ? error.message : section === "faq" ? "Could not load the FAQ." : "Could not load the user guide.";
          setLoadError(message);
          onNotice(message);
        })}>Retry</button>}
      </div>}
    </div>
  </section>;
}
