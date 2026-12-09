import type { Metadata } from "next";
import { ApprovalCentreView } from "@/components/approvals/ApprovalCentreView";

export const metadata: Metadata = {
  title: "Approval Centre",
};

export default function ApprovalsPage() {
  return <ApprovalCentreView />;
}
