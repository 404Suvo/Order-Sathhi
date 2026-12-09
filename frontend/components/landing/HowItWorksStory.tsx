"use client";

import React, { useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useSpring } from "motion/react";
import {
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Store,
  Warehouse,
} from "lucide-react";
import { ScrollReveal } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

const STORY_NODES = [
  {
    num: "01",
    entity: "Retailers",
    title: "Informal demand arrives in the shopkeeper’s own voice.",
    body: "Kirana and retail partners send orders in Bengali, Hindi, English, Banglish, or Hinglish—via text messages, voice notes, photographed handwritten slips, or PDF purchase orders.",
    badge: "Text · Voice · Photo · PDF",
    diagramLabel: "RET-001 // Ma Tara Enterprise",
    diagramDetail: "“Dada 10 packet Maggi ar 5 litre tel pathaben.”",
    icon: Store,
  },
  {
    num: "02",
    entity: "Wholesalers",
    title: "One connected command desk absorbs the noise.",
    body: "Instead of losing orders across scattered WhatsApp threads or unreadable paper slips, OrderSathhi preserves every original artifact, detects the language, and normalizes regional units.",
    badge: "Zero Lost Messages",
    diagramLabel: "INGEST // Language & Media Guard",
    diagramDetail: "Original attachment stored · Auto-detected: Bengali (bn)",
    icon: Warehouse,
  },
  {
    num: "03",
    entity: "Orders",
    title: "Two-stage semantic matching connects slang to exact SKUs.",
    body: "Dense vector retrieval paired with candidate reranking and deterministic attribute verification (brand, variant, pack size, unit) maps colloquial phrasing cleanly—or asks to clarify when ambiguous.",
    badge: "Never Guesses Ambiguity",
    diagramLabel: "MATCH // ≥90% Auto · <70% Clarify",
    diagramDetail: "‘12 wala box’ → MAGGI-70G-BOX12 (94% confidence)",
    icon: ClipboardCheck,
  },
  {
    num: "04",
    entity: "Inventory",
    title: "Fixed deterministic math checks stock, rates, and credit.",
    body: "AI never invents prices or alters balances. Pure deterministic rules verify live godown stock, retailer special pricing, bulk volume discounts, and credit ceiling exposure.",
    badge: "Deterministic Rule Engine",
    diagramLabel: "RULES // Stock + Pricing + Credit",
    diagramDetail: "Credit headroom checked · Bulk discount calculated",
    icon: Boxes,
  },
  {
    num: "05",
    entity: "Fulfilment",
    title: "Human approval commits stock inside an atomic transaction.",
    body: "Wholesalers review matched SKUs beside the original message, adjust approved quantities if needed, and click Approve—reserving inventory, updating ledgers, and dispatching a safety-checked reply.",
    badge: "Atomic SQL Commit",
    diagramLabel: "LOCK // Human-in-the-Loop",
    diagramDetail: "Stock reserved · Ledger updated · Guard-checked reply sent",
    icon: CheckCircle2,
  },
];

export function HowItWorksStory() {
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [focusedIdx, setFocusedIdx] = useState(0);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 0.7", "end 0.65"],
  });
  const scaleY = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <section
      id="workflow"
      ref={containerRef}
      className="border-b border-[#DDD6C9] bg-[#F5F2EC] py-20 sm:py-28 dark:border-[#2A2A26] dark:bg-[#0B0B0A]"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <ScrollReveal>
          <div className="mb-14 grid grid-cols-1 gap-6 border-b border-[#DDD6C9] pb-8 lg:grid-cols-12 dark:border-[#2A2A26]">
            <div className="lg:col-span-7">
              <p className="font-code text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF4D00]">
                03 // CONNECTED FLOW
              </p>
              <h2 className="font-display mt-3 text-[clamp(2rem,4.5vw,3.9rem)] font-bold leading-[0.98] tracking-[-0.035em] text-[#111111] dark:text-[#F5F2EC]">
                From informal shop chat
                <br />
                to verified godown dispatch.
              </h2>
            </div>
            <div className="flex flex-col justify-end lg:col-span-5">
              <p className="text-[15px] leading-relaxed text-[#45423C] dark:text-[#B8B3A8]">
                Five tightly linked stages ensure speed where AI excels—understanding messy human
                language—and mathematical certainty where your business demands it.
              </p>
            </div>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Left Sticky Story Topology Diagram */}
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-24">
              <div className="overflow-hidden rounded-[8px] border border-[#111111] bg-[#111111] p-6 text-[#F5F2EC] dark:border-[#2A2A26]">
                <div className="mb-5 flex items-center justify-between border-b border-white/12 pb-3">
                  <span className="font-code text-[11px] uppercase tracking-[0.12em] text-[#C9F230]">
                    CONNECTED TOPOLOGY
                  </span>
                  <span className="font-code text-[11px] text-[#8A857B]">
                    STAGE {STORY_NODES[focusedIdx].num} / 05
                  </span>
                </div>

                {/* Vertical Connected Node Chain */}
                <div className="space-y-2">
                  {STORY_NODES.map((node, idx) => {
                    const Icon = node.icon;
                    const active = idx === focusedIdx;
                    const passed = idx < focusedIdx;
                    return (
                      <button
                        key={node.num}
                        type="button"
                        onClick={() => setFocusedIdx(idx)}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-[5px] border px-3.5 py-2.5 text-left transition-all",
                          active
                            ? "border-[#FF4D00] bg-[#FF4D00] text-[#111111]"
                            : passed
                              ? "border-[#C9F230]/35 bg-[#C9F230]/10 text-[#F5F2EC]"
                              : "border-white/12 bg-white/[0.03] text-[#B8B3A8] hover:border-white/30",
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0",
                              active ? "text-[#111111]" : passed ? "text-[#C9F230]" : "text-[#8A857B]",
                            )}
                          />
                          <div>
                            <span className="font-code block text-[10px] uppercase tracking-[0.1em] opacity-80">
                              {node.num} {"//"} {node.entity}
                            </span>
                            <span className="font-display text-[13.5px] font-semibold">
                              {node.badge}
                            </span>
                          </div>
                        </div>
                        <span
                          className={cn(
                            "h-2 w-2 rounded-full",
                            active ? "bg-[#111111]" : passed ? "bg-[#C9F230]" : "bg-white/20",
                          )}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Active Stage Telemetry Box */}
                <div className="mt-5 rounded-[5px] border border-white/15 bg-[#1B1B19] p-4">
                  <p className="font-code text-[10.5px] uppercase tracking-[0.1em] text-[#C9F230]">
                    {STORY_NODES[focusedIdx].diagramLabel}
                  </p>
                  <p className="font-indic mt-1.5 text-[14px] font-medium text-[#F5F2EC]">
                    {STORY_NODES[focusedIdx].diagramDetail}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Scroll-Linked Storytelling Steps */}
          <div className="relative pl-6 sm:pl-10 lg:col-span-7">
            {/* Scroll-linked Vertical Spine */}
            <div
              aria-hidden="true"
              className="absolute top-3 bottom-3 left-2 w-[2px] bg-[#DDD6C9] sm:left-3 dark:bg-[#2A2A26]"
            >
              <motion.div
                style={reduced ? { scaleY: 1 } : { scaleY }}
                className="h-full w-full origin-top bg-[#FF4D00]"
              />
            </div>

            <div className="space-y-6">
              {STORY_NODES.map((node, idx) => {
                const Icon = node.icon;
                const isActive = idx === focusedIdx;
                return (
                  <motion.article
                    key={node.num}
                    onViewportEnter={() => setFocusedIdx(idx)}
                    viewport={{ amount: 0.55 }}
                    onMouseEnter={() => setFocusedIdx(idx)}
                    onClick={() => setFocusedIdx(idx)}
                    className={cn(
                      "group relative cursor-pointer rounded-[6px] border p-6 transition-all duration-200 sm:p-7",
                      isActive
                        ? "border-[#111111] bg-white [box-shadow:var(--shadow-elevated)] dark:border-[#FF5A1F] dark:bg-[#141413]"
                        : "border-[#DDD6C9] bg-[#FAF8F4] hover:border-[#111111] dark:border-[#2A2A26] dark:bg-[#141413]/70",
                    )}
                  >
                    {/* Node Dot on Spine */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute top-8 -left-[23px] flex h-4 w-4 items-center justify-center rounded-full border-2 sm:-left-[35px]",
                        isActive
                          ? "border-[#111111] bg-[#FF4D00]"
                          : "border-[#DDD6C9] bg-[#F5F2EC] dark:border-[#2A2A26] dark:bg-[#0B0B0A]",
                      )}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="font-display text-3xl font-bold tracking-[-0.04em] text-[#FF4D00]">
                          {node.num}
                        </span>
                        <span className="font-code rounded-[4px] border border-[#DDD6C9] bg-[#F5F2EC] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#111111] dark:border-[#2A2A26] dark:bg-[#1E1E1B] dark:text-[#F5F2EC]">
                          {node.entity}
                        </span>
                      </div>
                      <Icon className="h-5 w-5 text-[#6E6A62] transition-colors group-hover:text-[#FF4D00] dark:text-[#8A857B]" />
                    </div>

                    <h3 className="font-display mt-4 text-xl font-bold tracking-[-0.025em] text-[#111111] sm:text-2xl dark:text-[#F5F2EC]">
                      {node.title}
                    </h3>
                    <p className="mt-2.5 text-[15px] leading-relaxed text-[#45423C] dark:text-[#B8B3A8]">
                      {node.body}
                    </p>
                  </motion.article>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
