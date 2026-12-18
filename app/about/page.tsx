import type { Metadata } from "next";

import AboutPage from "../about-page";

export const metadata: Metadata = {
  title: "About | Mazaomarket",
  description: "About Mazaomarket, an online marketplace for agricultural produce in Tanzania.",
};

export default function PublicAboutPage() {
  return <AboutPage />;
}
