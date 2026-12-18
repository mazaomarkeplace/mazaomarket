"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import UserGuideContent from "./user-guide-content";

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

export default function AboutPage() {
  const [content, setContent] = useState<AboutContent | null>(null);
  const [error, setError] = useState("");

  const loadContent = useCallback(async () => {
    try {
      const response = await fetch("/api/about", { cache: "no-store" });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error : "Could not load About page content.";
        throw new Error(message);
      }
      if (!isAboutContent(result)) throw new Error("Saved About page content is invalid.");
      setContent(result);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load About page content.");
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void loadContent(), 0);
    return () => window.clearTimeout(initialLoad);
  }, [loadContent]);

  return <main className="user-guide-page">
    <div className="user-guide-topbar">
      <Link href="/" className="user-guide-back">Back to marketplace</Link>
      <span>MAZAOMARKET · ABOUT</span>
    </div>
    <header className="user-guide-header">
      <p className="dialog-kicker">MAZAOMARKET</p>
      <h1>About Mazaomarket</h1>
      <p>Learn about Mazaomarket in English and Kiswahili.</p>
      <nav className="user-guide-contents" aria-label="About page languages">
        <a href="#english-about">English</a>
        <a href="#swahili-about">Kiswahili</a>
      </nav>
    </header>

    {content ? <>
      <article id="english-about" className="user-guide-language">
        <UserGuideContent content={content.englishContent} />
      </article>
      <article id="swahili-about" className="user-guide-language user-guide-swahili">
        <UserGuideContent content={content.swahiliContent} />
      </article>
      <p className="user-guide-updated">Last updated {new Date(content.updatedAt).toLocaleString()}.</p>
      {error && <p className="user-guide-refresh-note" role="status">{error} Showing the last loaded version.</p>}
    </> : error
      ? <div className="user-guide-load-error" role="alert">
        <p>{error}</p>
        <button className="button button-dark" type="button" onClick={() => void loadContent()}>Try again</button>
      </div>
      : <p className="user-guide-loading" role="status">Loading the latest version…</p>}
  </main>;
}
