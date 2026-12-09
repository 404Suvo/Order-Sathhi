"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, FileText, Image as ImageIcon, Mic, Radio, ShieldCheck } from "lucide-react";
import { ScrollReveal } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

const SAMPLE_LANGUAGES = [
  {
    code: "bn",
    label: "বাংলা",
    phrase: "“দাদা, ১০ প্যাকেট ম্যাগি আর ৫ লিটার সানলাইট তেল পাঠাবেন।”",
    parsed: "MAGGI-70G-PKT (10) · FORTUNE-SUN-1L (5)",
  },
  {
    code: "hi",
    label: "हिन्दी",
    phrase: "“भैया 5 मैगी 12 वाला बॉक्स और 2 बोरी आशीर्वाद आटा भेजना।”",
    parsed: "MAGGI-70G-BOX12 (5) · AASHIRVAAD-5KG (2)",
  },
  {
    code: "en",
    label: "English",
    phrase: "“Please dispatch 10 packets Maggi & 2 box Parle-G biscuits.”",
    parsed: "MAGGI-70G-PKT (10) · PARLEG-BOX (2)",
  },
];

export function FeaturesEditorial() {
  const [selectedLang, setSelectedLang] = useState(0);
  const currentLang = SAMPLE_LANGUAGES[selectedLang];

  return (
    <section
      id="features"
      className="border-b border-[#DDD6C9] bg-white py-20 sm:py-28 dark:border-[#2A2A26] dark:bg-[#141413]"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <ScrollReveal>
          <div className="mb-12 flex flex-col justify-between gap-6 border-b border-[#111111] pb-8 lg:flex-row lg:items-end dark:border-[#2A2A26]">
            <div>
              <p className="font-code text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF4D00]">
                04 // EDITORIAL CAPABILITIES
              </p>
              <h2 className="font-display mt-3 text-[clamp(2rem,4.5vw,3.8rem)] font-bold leading-[0.98] tracking-[-0.035em] text-[#111111] dark:text-[#F5F2EC]">
                Designed for high-stakes
                <br />
                Indian wholesale commerce.
              </h2>
            </div>
            <p className="max-w-md text-[15px] leading-relaxed text-[#45423C] dark:text-[#B8B3A8]">
              Every capability balances frontier AI comprehension with strict financial and
              inventory guarantees.
            </p>
          </div>
        </ScrollReveal>

        {/* Asymmetric Architectural Bento Grid (1px Borders, Zero Generic Cards) */}
        <div className="grid grid-cols-1 border-t border-l border-[#111111] lg:grid-cols-12 dark:border-[#2A2A26]">
          {/* Feature 01 — Large Interactive Multilingual Block (7 cols) */}
          <div className="group flex flex-col justify-between border-r border-b border-[#111111] bg-[#F5F2EC] p-7 transition-colors sm:p-9 lg:col-span-7 dark:border-[#2A2A26] dark:bg-[#181816]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-display text-4xl font-bold tracking-[-0.04em] text-[#111111] dark:text-[#F5F2EC]">
                  01
                </span>
                <div className="inline-flex rounded-[4px] border border-[#111111] bg-white p-0.5 dark:border-[#3F3E39] dark:bg-[#111110]">
                  {SAMPLE_LANGUAGES.map((lang, idx) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => setSelectedLang(idx)}
                      className={cn(
                        "rounded-[3px] px-2.5 py-1 text-[12px] font-medium transition-colors",
                        selectedLang === idx
                          ? "bg-[#111111] text-[#C9F230] dark:bg-[#FF5A1F] dark:text-[#111111]"
                          : "text-[#45423C] hover:text-[#111111] dark:text-[#8A857B] dark:hover:text-[#F5F2EC]",
                      )}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>

              <h3 className="font-display mt-6 text-2xl font-bold tracking-[-0.025em] text-[#111111] sm:text-3xl dark:text-[#F5F2EC]">
                Multilingual & Code-Mixed Order Comprehension
              </h3>
              <p className="mt-2.5 max-w-xl text-[15px] leading-relaxed text-[#45423C] dark:text-[#B8B3A8]">
                Retailers write in Bengali, Hindi, English, Banglish, or Hinglish. OrderSathhi
                normalizes regional numerals, pack cues, and informal quantities without forcing
                shopkeepers onto rigid forms.
              </p>
            </div>

            <div className="mt-8 rounded-[5px] border border-[#111111] bg-white p-4 dark:border-[#2A2A26] dark:bg-[#111110]">
              <p className="font-indic text-[15.5px] font-medium text-[#111111] dark:text-[#F5F2EC]">
                {currentLang.phrase}
              </p>
              <p className="font-code mt-2.5 border-t border-[#DDD6C9] pt-2.5 text-[12px] font-semibold text-[#FF4D00] dark:border-[#2A2A26]">
                EXTRACTED → {currentLang.parsed}
              </p>
            </div>
          </div>

          {/* Feature 02 — High-Contrast Dark Ink Block (5 cols) */}
          <div className="flex flex-col justify-between border-r border-b border-[#111111] bg-[#111111] p-7 text-[#F5F2EC] sm:p-9 lg:col-span-5 dark:border-[#2A2A26]">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-display text-4xl font-bold tracking-[-0.04em] text-[#C9F230]">
                  02
                </span>
                <span className="font-code rounded-[3px] border border-[#C9F230]/40 px-2 py-0.5 text-[10.5px] text-[#C9F230]">
                  TWO-STAGE RETRIEVAL
                </span>
              </div>

              <h3 className="font-display mt-6 text-2xl font-bold tracking-[-0.025em] text-[#F5F2EC]">
                Two-Stage Semantic SKU Matching
              </h3>
              <p className="mt-2.5 text-[15px] leading-relaxed text-[#B8B3A8]">
                Combines persisted dense vector embeddings with candidate reranking and
                deterministic attribute checks. Vague requests like &ldquo;woh wala tel&rdquo;
                automatically trigger clarification instead of silent wrong guesses.
              </p>
            </div>

            <div className="mt-8 flex items-center justify-between border-t border-white/15 pt-4">
              <span className="font-code text-[11.5px] text-[#8A857B]">
                AUTO-PICK ≥ 90% · CLARIFY &lt; 70%
              </span>
              <Link
                href="/catalogue"
                className="inline-flex items-center gap-1 font-code text-[12px] font-semibold text-[#C9F230] hover:underline"
              >
                Test Phrase <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Feature 03 — Pure White Deterministic Rules Block (5 cols) */}
          <div className="flex flex-col justify-between border-r border-b border-[#111111] bg-white p-7 sm:p-9 lg:col-span-5 dark:border-[#2A2A26] dark:bg-[#141413]">
            <div>
              <span className="font-display text-4xl font-bold tracking-[-0.04em] text-[#111111] dark:text-[#F5F2EC]">
                03
              </span>
              <h3 className="font-display mt-6 text-2xl font-bold tracking-[-0.025em] text-[#111111] dark:text-[#F5F2EC]">
                Zero-Hallucination Financial & Credit Guards
              </h3>
              <p className="mt-2.5 text-[15px] leading-relaxed text-[#45423C] dark:text-[#B8B3A8]">
                Every price, bulk discount, special retailer rate, stock check, and credit ceiling is
                enforced in deterministic Python/SQL—never delegated to an LLM.
              </p>
            </div>

            <div className="mt-7 space-y-2 border-t border-[#DDD6C9] pt-4 text-[13px] dark:border-[#2A2A26]">
              {[
                "Live godown stock validation",
                "Retailer-specific special price tiers",
                "Automatic HOLD when credit limit exceeded",
              ].map((item) => (
                <div key={item} className="flex items-center gap-2 font-medium text-[#111111] dark:text-[#F5F2EC]">
                  <Check className="h-4 w-4 text-[#127A48] dark:text-[#C9F230]" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Feature 04 — Electric Orange Signature Accent Block (7 cols) */}
          <div className="flex flex-col justify-between border-r border-b border-[#111111] bg-[#FF4D00] p-7 text-[#111111] sm:p-9 lg:col-span-7 dark:border-[#2A2A26]">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-display text-4xl font-bold tracking-[-0.04em] text-[#111111]">
                  04
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#111111] px-2.5 py-1 font-code text-[11px] font-semibold text-[#C9F230]">
                  <ShieldCheck className="h-3.5 w-3.5" /> HUMAN APPROVAL REQUIRED
                </span>
              </div>

              <h3 className="font-display mt-6 text-2xl font-bold tracking-[-0.025em] text-[#111111] sm:text-3xl">
                Atomic Human-in-the-Loop Commit
              </h3>
              <p className="mt-2.5 max-w-xl text-[15.5px] leading-relaxed text-[#111111]/90">
                Inspect every matched SKU alongside the retailer’s original chat or slip, adjust
                approved quantities inline, and lock inventory inside a race-condition-safe atomic
                database transaction—with automatic rollback if stock changes mid-approval.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#111111]/20 pt-4">
              <span className="font-code text-[12px] font-semibold uppercase tracking-[0.06em]">
                NO AUTONOMOUS LEDGER MUTATIONS
              </span>
              <Link
                href="/approvals"
                className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#111111] px-3.5 py-2 text-[12.5px] font-semibold text-[#F5F2EC] transition-transform hover:-translate-y-0.5"
              >
                Open Approval Centre <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Feature 05 — Multimodal Ingestion (6 cols) */}
          <div className="flex flex-col justify-between border-r border-b border-[#111111] bg-[#FAF8F4] p-7 sm:p-9 lg:col-span-6 dark:border-[#2A2A26] dark:bg-[#111110]">
            <div>
              <span className="font-display text-4xl font-bold tracking-[-0.04em] text-[#111111] dark:text-[#F5F2EC]">
                05
              </span>
              <h3 className="font-display mt-5 text-xl font-bold tracking-[-0.025em] text-[#111111] sm:text-2xl dark:text-[#F5F2EC]">
                Voice Notes, Handwritten Slips & PDFs
              </h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-[#45423C] dark:text-[#B8B3A8]">
                Unified ingestion accepts `.wav` voice memos, photographed handwritten chits, and
                digital PDF POs—preserving uploads safely and surfacing honest provider state
                without fabricating transcriptions.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-2.5">
              {[
                { icon: Mic, label: "Voice .WAV" },
                { icon: ImageIcon, label: "Slip .PNG" },
                { icon: FileText, label: "PO .PDF" },
              ].map(({ icon: Icon, label }) => (
                <div
                  key={label}
                  className="flex items-center gap-2 rounded-[5px] border border-[#DDD6C9] bg-white px-3 py-2.5 font-code text-[11.5px] font-medium text-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC]"
                >
                  <Icon className="h-3.5 w-3.5 text-[#FF4D00]" />
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Feature 06 — Real-Time Audit & WebSocket Telemetry (6 cols) */}
          <div className="flex flex-col justify-between border-r border-b border-[#111111] bg-white p-7 sm:p-9 lg:col-span-6 dark:border-[#2A2A26] dark:bg-[#141413]">
            <div>
              <span className="font-display text-4xl font-bold tracking-[-0.04em] text-[#111111] dark:text-[#F5F2EC]">
                06
              </span>
              <h3 className="font-display mt-5 text-xl font-bold tracking-[-0.025em] text-[#111111] sm:text-2xl dark:text-[#F5F2EC]">
                Real-Time WebSocket Sync & Full Audit Trace
              </h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-[#45423C] dark:text-[#B8B3A8]">
                Every extraction, rerank score, credit decision, and outbound safety guard check is
                logged and broadcast over `/ws/orders` with automatic REST polling fallback.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#DDD6C9] pt-4 dark:border-[#2A2A26]">
              <span className="inline-flex items-center gap-2 font-code text-[12px] text-[#127A48] dark:text-[#C9F230]">
                <Radio className="h-3.5 w-3.5" /> WS /ws/orders + AUDIT TRACE
              </span>
              <Link
                href="/agent-activity"
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#111111] hover:text-[#FF4D00] dark:text-[#F5F2EC]"
              >
                Inspect Agent Activity <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
