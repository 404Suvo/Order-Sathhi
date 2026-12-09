"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, Play } from "lucide-react";
import { OrderSathhiLogo } from "@/components/shared/OrderSathhiLogo";
import { ScrollReveal } from "@/components/ui/motion";

const FOOTER_WORKSPACE_LINKS = [
  { href: "/dashboard", label: "Wholesale Overview" },
  { href: "/inbox", label: "Live Multilingual Inbox" },
  { href: "/orders", label: "Orders Ledger" },
  { href: "/approvals", label: "Approval Centre" },
];

const FOOTER_OPERATIONS_LINKS = [
  { href: "/catalogue", label: "Catalogue & Nicknames" },
  { href: "/retailers", label: "Retailer Credit Accounts" },
  { href: "/agent-activity", label: "Agent Activity Trace" },
  { href: "/simulator", label: "Retailer Simulator (Demos 1–5)" },
];

export function FinalCtaSection() {
  return (
    <footer className="relative overflow-hidden bg-[#111111] text-[#F5F2EC]">
      <div className="swiss-grid-dark pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />

      <div className="relative z-10 mx-auto max-w-[1440px] px-4 pt-20 pb-12 sm:px-8 sm:pt-28 lg:px-12">
        {/* Bold Closing CTA */}
        <ScrollReveal>
          <div className="border-b border-white/15 pb-16 sm:pb-20">
            <p className="font-code text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C9F230]">
              05 // ENTER THE PLATFORM
            </p>
            <h2 className="font-display mt-4 text-[clamp(2.8rem,7vw,6.4rem)] font-bold leading-[0.94] tracking-[-0.04em] text-[#F5F2EC]">
              Better Connections.
              <br />
              <span className="text-[#FF4D00]">Smarter Business.</span>
            </h2>

            <div className="mt-10 flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
              <p className="max-w-xl text-[16px] leading-relaxed text-[#B8B3A8]">
                Step directly into the live wholesaler command desk, or fire all five multilingual
                demo scenarios in the Retailer Simulator—backed by real FastAPI persistence and
                atomic transaction guards.
              </p>

              <div className="flex w-full flex-wrap gap-3 sm:w-auto">
                <Link
                  href="/dashboard"
                  className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-[5px] bg-[#C9F230] px-7 py-3 text-[14px] font-bold text-[#111111] transition-transform hover:-translate-y-0.5 hover:bg-[#FF4D00] sm:flex-initial"
                >
                  Get Started — Open Desk
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/simulator"
                  className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-[5px] border border-white/25 bg-white/5 px-6 py-3 text-[14px] font-semibold text-[#F5F2EC] transition-colors hover:border-[#FF4D00] hover:text-[#FF4D00] sm:flex-initial"
                >
                  <Play className="h-4 w-4 text-[#C9F230]" />
                  Run Demo Scenarios
                </Link>
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* Structured Footer Grid */}
        <div className="grid grid-cols-1 gap-10 py-12 sm:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <Link href="/" className="inline-block rounded-[5px] focus-visible:outline-2 focus-visible:outline-[#FF4D00]">
              <OrderSathhiLogo variant="lockup" size="lg" />
            </Link>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-[#8A857B]">
              AI reads informal multilingual messages. Deterministic rules verify stock, prices, and
              credit limits. Wholesalers approve every order atomically.
            </p>
          </div>

          <div className="lg:col-span-3">
            <p className="font-code mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A857B]">
              Daily Workspace
            </p>
            <ul className="space-y-2.5 text-[14px]">
              {FOOTER_WORKSPACE_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1.5 text-[#D8D3C9] transition-colors hover:text-[#C9F230]"
                  >
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-4">
            <p className="font-code mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A857B]">
              Operations & Diagnostics
            </p>
            <ul className="space-y-2.5 text-[14px]">
              {FOOTER_OPERATIONS_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1.5 text-[#D8D3C9] transition-colors hover:text-[#FF4D00]"
                  >
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/12 pt-6 font-code text-[11.5px] text-[#8A857B]">
          <span>ORDERSATHHI // CONNECT • ORDER • GROW</span>
          <span>NEXT.JS 16 + FASTAPI + DETERMINISTIC LEDGER</span>
        </div>
      </div>
    </footer>
  );
}
