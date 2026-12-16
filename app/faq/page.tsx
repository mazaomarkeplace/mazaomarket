import type { Metadata } from "next";

import FaqPage from "../faq-page";

export const metadata: Metadata = {
  title: "Frequently Asked Questions | Mazaomarket",
  description: "Quick answers about Mazaomarket direct trades, contact visibility, subscriptions, and older orders.",
};

export default function Page() {
  return <FaqPage />;
}
