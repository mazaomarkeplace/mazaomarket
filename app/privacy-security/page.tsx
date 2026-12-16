import type { Metadata } from "next";

import LegalDocumentsPage from "../legal-documents-page";

export const metadata: Metadata = {
  title: "Privacy and Security | Mazaomarket",
  description: "Privacy and Security information for Mazaomarket users.",
};

export default function PrivacyAndSecurityPage() {
  return <LegalDocumentsPage section="privacySecurity" />;
}
