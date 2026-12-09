"use client";

import React from "react";
import { FeaturesEditorial } from "@/components/landing/FeaturesEditorial";
import { FinalCtaSection } from "@/components/landing/FinalCtaSection";
import { HeroSection } from "@/components/landing/HeroSection";
import { HowItWorksStory } from "@/components/landing/HowItWorksStory";
import { LandingNav } from "@/components/landing/LandingNav";
import { ProductShowcase } from "@/components/landing/ProductShowcase";

export function LandingPageView() {
  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#111111] dark:bg-[#0B0B0A] dark:text-[#F5F2EC]">
      <LandingNav />
      <main>
        <HeroSection />
        <ProductShowcase />
        <HowItWorksStory />
        <FeaturesEditorial />
      </main>
      <FinalCtaSection />
    </div>
  );
}
