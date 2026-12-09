"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Play, Radio } from "lucide-react";
import { EcosystemConstellation } from "@/components/landing/EcosystemConstellation";
import { MaskedLineReveal } from "@/components/ui/motion";
import { buttonClasses } from "@/components/ui/primitives";
import { api } from "@/lib/api";

const MARQUEE_ITEMS = [
  "BENGALI বাংলা",
  "HINDI हिन्दी",
  "ENGLISH",
  "VOICE NOTE ASR",
  "HANDWRITTEN OCR",
  "PDF PURCHASE ORDERS",
  "SEMANTIC SKU MATCHING",
  "DETERMINISTIC CREDIT GUARD",
  "ATOMIC STOCK RESERVATION",
  "HUMAN-APPROVED COMMITS",
];

export function HeroSection() {
  const [apiLive, setApiLive] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getHealth()
      .then(() => {
        if (!cancelled) setApiLive(true);
      })
      .catch(() => {
        if (!cancelled) setApiLive(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section
      id="ecosystem"
      className="swiss-grid-bg relative overflow-hidden border-b border-[#DDD6C9] pt-[92px] dark:border-[#2A2A26]"
    >
      {/* Editorial Registration Marks */}
      <div className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-8 sm:pb-20 lg:px-12 lg:pb-24">
        {/* Top Metadata Bar */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD6C9] pb-4 dark:border-[#2A2A26]">
          <div className="flex items-center gap-3">
            <span className="font-code text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6E6A62] dark:text-[#8A857B]">
              01 // CONNECTED WHOLESALE INFRASTRUCTURE
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#DDD6C9] bg-white px-2.5 py-1 font-code text-[11px] font-medium text-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC]"
            >
              <Radio
                className={
                  apiLive === true
                    ? "h-3 w-3 animate-pulse text-[#127A48] dark:text-[#C9F230]"
                    : "h-3 w-3 text-[#FF4D00]"
                }
              />
              {apiLive === true
                ? "BACKEND CONNECTED // LIVE WS"
                : apiLive === false
                  ? "PLATFORM READY // DEMO MODE"
                  : "CHECKING LEDGER STATUS..."}
            </span>
          </div>
        </div>

        {/* Asymmetric Editorial Hero Grid */}
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left: Oversized Kinetic Typography + CTA */}
          <div className="lg:col-span-7">
            <h1 className="font-display text-[clamp(2.9rem,6.8vw,6.15rem)] font-bold leading-[0.92] tracking-[-0.04em] text-[#111111] dark:text-[#F5F2EC]">
              <MaskedLineReveal delay={0.04}>Every Order.</MaskedLineReveal>
              <MaskedLineReveal delay={0.14}>
                One{" "}
                <span className="relative inline-block text-[#FF4D00] dark:text-[#FF5A1F]">
                  Connected
                  <span
                    aria-hidden="true"
                    className="absolute right-0 -bottom-1 left-0 h-[4px] bg-[#111111] dark:bg-[#C9F230]"
                  />
                </span>
              </MaskedLineReveal>
              <MaskedLineReveal delay={0.24}>Ecosystem.</MaskedLineReveal>
            </h1>

            <div className="mt-8 grid grid-cols-1 gap-6 border-t border-[#DDD6C9] pt-7 sm:grid-cols-12 dark:border-[#2A2A26]">
              <div className="sm:col-span-7">
                <p className="text-[16.5px] leading-[1.6] text-[#45423C] sm:text-[18px] dark:text-[#B8B3A8]">
                  Bringing retailers, wholesalers and businesses together through smarter ordering
                  and seamless management. Convert multilingual chats, voice notes, handwritten
                  slips, and purchase orders into verified wholesale fulfilment.
                </p>
              </div>

              <div className="flex flex-col justify-between gap-4 sm:col-span-5">
                <div className="flex flex-col gap-2.5">
                  <Link
                    href="/dashboard"
                    className={buttonClasses({
                      variant: "primary",
                      size: "lg",
                      className: "w-full justify-between",
                    })}
                  >
                    <span>Open Wholesaler Desk</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/simulator"
                    className={buttonClasses({
                      variant: "accent",
                      size: "lg",
                      className: "w-full justify-between",
                    })}
                  >
                    <span>Launch Live Simulator</span>
                    <Play className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Precision Principles Strip */}
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-[5px] border border-[#DDD6C9] bg-white/80 p-3.5 dark:border-[#2A2A26] dark:bg-[#141413]">
                <p className="font-code text-[10.5px] uppercase tracking-[0.12em] text-[#6E6A62] dark:text-[#8A857B]">
                  INPUT LANGUAGES
                </p>
                <p className="font-display mt-1 text-[17px] font-bold tracking-[-0.02em] text-[#111111] dark:text-[#F5F2EC]">
                  বাংলা · हिन्दी · EN
                </p>
              </div>
              <div className="rounded-[5px] border border-[#DDD6C9] bg-white/80 p-3.5 dark:border-[#2A2A26] dark:bg-[#141413]">
                <p className="font-code text-[10.5px] uppercase tracking-[0.12em] text-[#6E6A62] dark:text-[#8A857B]">
                  PRICING & CREDIT
                </p>
                <p className="font-display mt-1 text-[17px] font-bold tracking-[-0.02em] text-[#111111] dark:text-[#F5F2EC]">
                  100% Rule-Locked
                </p>
              </div>
              <div className="col-span-2 rounded-[5px] border border-[#DDD6C9] bg-white/80 p-3.5 sm:col-span-1 dark:border-[#2A2A26] dark:bg-[#141413]">
                <p className="font-code text-[10.5px] uppercase tracking-[0.12em] text-[#6E6A62] dark:text-[#8A857B]">
                  STOCK RESERVATION
                </p>
                <p className="font-display mt-1 text-[17px] font-bold tracking-[-0.02em] text-[#111111] dark:text-[#F5F2EC]">
                  Human Sign-Off
                </p>
              </div>
            </div>
          </div>

          {/* Right: Interactive OrderSathhi Ecosystem Matrix */}
          <div className="lg:col-span-5 lg:pt-2">
            <EcosystemConstellation />
          </div>
        </div>
      </div>

      {/* Signal Ticker Marquee */}
      <div className="overflow-hidden border-t border-[#111111] bg-[#111111] py-3 text-[#F5F2EC] dark:border-[#2A2A26]">
        <div className="animate-saathi-marquee items-center gap-8 whitespace-nowrap">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span key={`${item}-${idx}`} className="inline-flex items-center gap-6">
              <span className="font-code text-[12px] font-medium tracking-[0.12em] text-[#F5F2EC]">
                {item}
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-[#C9F230]" aria-hidden="true" />
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
