import type { Metadata } from "next";

import LegalDocumentsPage from "../legal-documents-page";

export const metadata: Metadata = {
  title: "Terms and Conditions | Mazaomarket",
  description: "Terms and Conditions for using Mazaomarket.",
};

export default function TermsAndConditionsPage() {
  return <LegalDocumentsPage section="terms" />;
}
