import type { Metadata } from "next";
import { LandingPageView } from "@/components/landing/LandingPageView";

export const metadata: Metadata = {
  title: "OrderSathhi — Connect · Order · Grow",
};

export default function HomePage() {
  return <LandingPageView />;
}
