import type { Metadata } from "next";
import { AgentActivityView } from "@/components/activity/AgentActivityView";

export const metadata: Metadata = {
  title: "Agent Activity",
};

export default function AgentActivityPage() {
  return <AgentActivityView />;
}
