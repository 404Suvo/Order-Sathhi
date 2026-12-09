"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Check,
  CheckCircle2,
  MessageSquareText,
  PackageCheck,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/primitives";
import { useUiI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    id: "message",
    num: 1,
    label: "Message Received",
    icon: MessageSquareText,
  },
  {
    id: "understood",
    num: 2,
    label: "Message Understood",
    icon: Sparkles,
  },
  {
    id: "matched",
    num: 3,
    label: "Products Matched",
    icon: PackageCheck,
  },
  {
    id: "checked",
    num: 4,
    label: "Rules & Stock Checked",
    icon: ShieldCheck,
  },
  {
    id: "approved",
    num: 5,
    label: "Order Approved",
    icon: CheckCircle2,
  },
];

export function HowItWorksStrip() {
  const { t } = useUiI18n();
  const reduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduced || paused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % STEPS.length);
    }, 2600);
    return () => clearInterval(timer);
  }, [reduced, paused]);

  const progressPct = (activeIndex / (STEPS.length - 1)) * 100;

  return (
    <Card className="h-full overflow-hidden">
      <section
        aria-label="How OrderSathhi works"
        className="min-w-0"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <CardContent className="flex h-full min-w-0 flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[15px] font-semibold tracking-[-0.02em] text-[#111111] dark:text-[#F5F2EC]">
                {t("aiWorkflowTitle")}
              </h2>
              <p className="mt-0.5 text-[13px] text-[#6E6A62] dark:text-[#8A857B]">
                {t("aiWorkflowDesc")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#DDD6C9] bg-[#FAF8F4] px-2.5 py-0.5 font-code text-[11px] font-medium text-[#45423C] transition-colors hover:border-[#111111] hover:text-[#111111] dark:border-[#2A2A26] dark:bg-[#1E1E1B] dark:text-[#B8B3A8]"
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  paused || reduced ? "bg-[#A65B00]" : "animate-pulse bg-[#FF4D00]",
                )}
              />
              {paused ? "Paused · Resume" : reduced ? "Interactive" : `Stage ${activeIndex + 1} / ${STEPS.length}`}
            </button>
          </div>

          {/* Horizontal Process Timeline */}
          <div className="relative pt-1">
            <div
              aria-hidden="true"
              className="absolute top-[25px] right-10 left-10 hidden h-[2px] bg-[#DDD6C9] sm:block dark:bg-[#2A2A26]"
            >
              <div
                className="h-full bg-[#FF4D00] transition-all duration-300 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="relative grid grid-cols-2 gap-2.5 sm:grid-cols-5 sm:gap-2">
              {STEPS.map((st, idx) => {
                const Icon = st.icon;
                const isCurrent = idx === activeIndex;
                const isDone = idx < activeIndex;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setPaused(true);
                      setActiveIndex(idx);
                    }}
                    className="group flex flex-row items-center gap-2 rounded-[5px] p-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#FF4D00] sm:flex-col sm:items-center sm:text-center"
                  >
                    <span
                      className={cn(
                        "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border text-[12px] font-semibold transition-all duration-200",
                        isCurrent
                          ? "border-[#111111] bg-[#111111] text-[#C9F230] ring-4 ring-[#FF4D00]/15 dark:border-[#FF5A1F] dark:bg-[#FF5A1F] dark:text-[#111111]"
                          : isDone
                            ? "border-[#127A48] bg-[#E7F6EE] text-[#127A48] dark:bg-[#0F291E] dark:text-[#6EE7B7]"
                            : "border-[#DDD6C9] bg-white text-[#6E6A62] group-hover:border-[#111111] group-hover:text-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#8A857B]",
                      )}
                    >
                      {isDone ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                    </span>
                    <span
                      className={cn(
                        "text-[12px] leading-tight transition-colors",
                        isCurrent
                          ? "font-semibold text-[#111111] dark:text-[#F5F2EC]"
                          : isDone
                            ? "font-medium text-[#127A48] dark:text-[#6EE7B7]"
                            : "font-medium text-[#6E6A62] dark:text-[#8A857B]",
                      )}
                    >
                      {st.num}. {st.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stage Detail Preview */}
          <div className="min-h-[68px] min-w-0 rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] px-3.5 py-3 sm:px-4 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
            <AnimatePresence mode="wait">
              {activeIndex === 0 && (
                <motion.div
                  key="step-0"
                  initial={reduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="flex flex-wrap items-center justify-between gap-2.5"
                >
                  <span className="max-w-full break-words rounded-[4px] border border-[#DDD6C9] bg-white px-3 py-1.5 text-[13px] font-medium text-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC]">
                    &ldquo;Dada 10 packet Maggi ar 5 litre tel pathaben.&rdquo;
                  </span>
                  <span className="text-[12.5px] text-[#6E6A62] dark:text-[#8A857B]">
                    Text, voice note, handwritten slip, or PDF PO arrives
                  </span>
                </motion.div>
              )}

              {activeIndex === 1 && (
                <motion.div
                  key="step-1"
                  initial={reduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#FF4D00]/30 bg-[#FFF0E8] px-2.5 py-0.5 text-[12px] font-medium text-[#C93800] dark:bg-[#2A180F] dark:text-[#FF8A5C]">
                    <Sparkles className="h-3 w-3" /> Banglish / বাংলা
                  </span>
                  <span className="rounded-[4px] border border-[#DDD6C9] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC]">
                    Maggi · 10 packet
                  </span>
                  <span className="rounded-[4px] border border-[#DDD6C9] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC]">
                    tel · 5 litre
                  </span>
                </motion.div>
              )}

              {activeIndex === 2 && (
                <motion.div
                  key="step-2"
                  initial={reduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <span className="rounded-[4px] border border-[#FF4D00]/30 bg-[#FFF0E8] px-2.5 py-0.5 text-[12.5px] font-medium text-[#C93800] dark:bg-[#2A180F] dark:text-[#FF8A5C]">
                    Maggi 70g Packet × 10
                  </span>
                  <span className="rounded-[4px] border border-[#FF4D00]/30 bg-[#FFF0E8] px-2.5 py-0.5 text-[12.5px] font-medium text-[#C93800] dark:bg-[#2A180F] dark:text-[#FF8A5C]">
                    Fortune Sunflower Oil 1L × 5
                  </span>
                  <span className="text-[12.5px] text-[#6E6A62] dark:text-[#8A857B]">
                    Maps local nicknames to SKUs or asks to clarify
                  </span>
                </motion.div>
              )}

              {activeIndex === 3 && (
                <motion.div
                  key="step-3"
                  initial={reduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="flex flex-wrap items-center gap-2"
                >
                  {["Stock ✓", "Credit ✓", "Pricing verified ✓"].map((pill) => (
                    <span
                      key={pill}
                      className="inline-flex items-center gap-1 rounded-[4px] border border-[#DDD6C9] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC]"
                    >
                      <Check className="h-3 w-3 text-[#127A48]" /> {pill}
                    </span>
                  ))}
                  <span className="text-[12.5px] text-[#6E6A62] dark:text-[#8A857B]">
                    Deterministic rules verify inventory & credit limit
                  </span>
                </motion.div>
              )}

              {activeIndex === 4 && (
                <motion.div
                  key="step-4"
                  initial={reduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="flex flex-wrap items-center justify-between gap-2.5"
                >
                  <span className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#127A48] px-3 py-1 text-[12.5px] font-semibold text-white">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve & reserve stock
                  </span>
                  <span className="text-[12.5px] text-[#6E6A62] dark:text-[#8A857B]">
                    Nothing commits until you click Approve
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </CardContent>
      </section>
    </Card>
  );
}
