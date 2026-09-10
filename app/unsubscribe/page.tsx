import type { Metadata } from "next";
import { UnsubscribePanel } from "../components/unsubscribe-panel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Unsubscribe",
  description: "Stop receiving Aura Nord campaigns.",
  robots: { index: false, follow: false },
};

export default function UnsubscribePage() {
  return <UnsubscribePanel />;
}
