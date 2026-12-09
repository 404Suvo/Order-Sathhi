import type { Metadata } from "next";
import { RetailerSimulatorView } from "@/components/chat/RetailerSimulatorView";

export const metadata: Metadata = {
  title: "Retailer Simulator",
};

export default function SimulatorPage() {
  return <RetailerSimulatorView />;
}
