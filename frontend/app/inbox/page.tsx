import type { Metadata } from "next";
import { LiveInboxView } from "@/components/chat/LiveInboxView";

export const metadata: Metadata = {
  title: "Live Inbox",
};

export default function InboxPage() {
  return <LiveInboxView />;
}
