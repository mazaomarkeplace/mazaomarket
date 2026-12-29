"use client";

import { useCallback, useEffect, useState } from "react";

import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase";

type FooterContact = {
  phone: string;
  email: string;
  updatedAt: string | null;
};

function isFooterContact(value: unknown): value is FooterContact {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const contact = value as Record<string, unknown>;
  return typeof contact.phone === "string" &&
    typeof contact.email === "string" &&
    (contact.updatedAt === null || typeof contact.updatedAt === "string");
}

export default function AdminFooterContact({ onNotice, onSaved }: {
  onNotice: (message: string) => void;
  onSaved: (contact: { phone: string; email: string }) => void;
}) {
  const [savedContact, setSavedContact] = useState<FooterContact>({ phone: "", email: "", updatedAt: null });
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError("");
    if (!isSupabaseConfigured) throw new Error("The admin service is not connected.");
    const { data: { session }, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
    if (sessionError) throw sessionError;
    if (!session) throw new Error("Admin session expired.");
    const response = await fetch("/api/footer-contact", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Could not load footer contact details.");
    const contact = { ...result, updatedAt: result.updatedAt ?? null };
    if (!isFooterContact(contact)) {
      throw new Error("Saved footer contact details are invalid.");
    }
    setSavedContact(contact);
    setPhone(contact.phone);
    setEmail(contact.email);
    setLoaded(true);
  }, []);

  useEffect(() => {
    let active = true;
    const initialLoad = window.setTimeout(() => {
      void load().catch((error: unknown) => {
        if (active) {
          const message = error instanceof Error ? error.message : "Could not load footer contact details.";
          setLoadError(message);
          onNotice(message);
        }
      });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(initialLoad);
    };
  }, [load, onNotice]);

  const changed = phone.trim() !== savedContact.phone || email.trim() !== savedContact.email;

  const save = async () => {
    const nextPhone = phone.trim();
    const nextEmail = email.trim();
    if (nextPhone.length > 40 || (nextPhone && !/^[0-9+().\-\s]+$/.test(nextPhone))) {
      onNotice("Enter a valid phone number of 40 characters or fewer.");
      return;
    }
    if (nextEmail.length > 254 || (nextEmail && !/^\S+@\S+\.\S+$/.test(nextEmail))) {
      onNotice("Enter a valid email address of 254 characters or fewer.");
      return;
    }

    setBusy(true);
    try {
      const { data: { session }, error: sessionError } = await getSupabaseBrowserClient().auth.getSession();
      if (sessionError) throw sessionError;
      if (!session) throw new Error("Admin session expired.");
      const response = await fetch("/api/footer-contact", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone: nextPhone, email: nextEmail }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save footer contact details.");
      if (!isFooterContact(result)) throw new Error("The saved footer contact details are invalid.");
      setSavedContact(result);
      setPhone(result.phone);
      setEmail(result.email);
      onSaved({ phone: result.phone, email: result.email });
      onNotice("Footer contact details saved.");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Could not save footer contact details.");
    } finally {
      setBusy(false);
    }
  };

  return <section className="admin-listing-fee-panel" aria-labelledby="admin-footer-contact-heading">
    <div className="admin-page-heading">
      <div><div className="dialog-kicker">MARKETPLACE SETTINGS</div><h1 id="admin-footer-contact-heading">Footer contact</h1>
        <p>These details appear below the footer links on the public marketplace.</p></div>
    </div>
    <div className="admin-listing-fee-editor">
      <label className="field-label" htmlFor="footer-contact-phone">Contact phone number
        <input id="footer-contact-phone" className="text-input" type="tel" autoComplete="tel" maxLength={40}
          value={phone} disabled={!loaded || busy} onChange={(event) => setPhone(event.target.value)} />
      </label>
      <label className="field-label" htmlFor="footer-contact-email">Contact email address
        <input id="footer-contact-email" className="text-input" type="email" autoComplete="email" maxLength={254}
          value={email} disabled={!loaded || busy} onChange={(event) => setEmail(event.target.value)} />
      </label>
      <p>Leave either field blank to omit it from the public footer. WhatsApp chat requires the phone number to include its country calling code.</p>
      <div className="admin-listing-fee-actions">
        <button className="button button-dark" type="button" disabled={!loaded || busy || !changed} onClick={() => void save()}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button className="button button-outline" type="button" disabled={!loaded || busy || !changed}
          onClick={() => { setPhone(savedContact.phone); setEmail(savedContact.email); }}>Cancel</button>
      </div>
      {loadError && <button className="button button-outline" type="button" disabled={busy} onClick={() => void load().catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Could not load footer contact details.";
        setLoadError(message);
        onNotice(message);
      })}>Retry loading saved settings</button>}
      {loaded && <small>{savedContact.updatedAt
        ? `Updated on ${new Date(savedContact.updatedAt).toLocaleString()}`
        : savedContact.phone || savedContact.email
          ? "Footer contact details are saved."
          : "No footer contact details have been saved yet."}</small>}
    </div>
  </section>;
}
