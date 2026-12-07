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
        aria-label="How OrderSaathi works"
        className="min-w-0"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <CardContent className="flex h-full min-w-0 flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[#171923] dark:text-[#F1F2F7]">
                {t("aiWorkflowTitle")}
              </h2>
              <p className="mt-0.5 text-[13px] text-[#737789] dark:text-[#8B90A3]">
                {t("aiWorkflowDesc")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E9EAF0] bg-[#F5F6FA] px-2.5 py-0.5 text-[12px] font-medium text-[#52576A] transition-colors hover:border-[#D7DAE5] hover:text-[#171923] dark:border-[#272B3D] dark:bg-[#1E2232] dark:text-[#B6BAC9]"
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  paused || reduced ? "bg-[#E5A33D]" : "animate-pulse bg-[#625BDB]",
                )}
              />
              {paused ? "Paused · Click to resume" : reduced ? "Interactive" : `Stage ${activeIndex + 1} of ${STEPS.length}`}
            </button>
          </div>

          {/* Horizontal Process Timeline */}
          <div className="relative pt-1">
            {/* Connecting track line (sm+) */}
            <div
              aria-hidden="true"
              className="absolute top-[25px] right-10 left-10 hidden h-[2px] rounded-full bg-[#E9EAF0] sm:block dark:bg-[#272B3D]"
            >
              <div
                className="h-full rounded-full bg-[#625BDB] transition-all duration-300 ease-out"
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
                    className="group flex flex-row items-center gap-2 rounded-lg p-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#625BDB] sm:flex-col sm:items-center sm:text-center"
                  >
                    <span
                      className={cn(
                        "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold transition-all duration-200",
                        isCurrent
                          ? "border-[#625BDB] bg-[#625BDB] text-white ring-4 ring-[#625BDB]/15 dark:border-[#837AF4] dark:bg-[#837AF4]"
                          : isDone
                            ? "border-[#16A36A] bg-[#ECFDF5] text-[#16A36A] dark:bg-[#112D22] dark:text-[#6EE7B7]"
                            : "border-[#E9EAF0] bg-white text-[#737789] group-hover:border-[#D7DAE5] group-hover:text-[#171923] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#8B90A3]",
                      )}
                    >
                      {isDone ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                    </span>
                    <span
                      className={cn(
                        "text-[12px] leading-tight transition-colors",
                        isCurrent
                          ? "font-semibold text-[#171923] dark:text-[#F1F2F7]"
                          : isDone
                            ? "font-medium text-[#16A36A] dark:text-[#6EE7B7]"
                            : "font-medium text-[#737789] dark:text-[#8B90A3]",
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
          <div className="min-h-[68px] min-w-0 rounded-lg border border-[#E9EAF0] bg-[#F7F8FC] px-3.5 py-3 sm:px-4 dark:border-[#272B3D] dark:bg-[#0F111A]">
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
                  <span className="max-w-full break-words rounded-lg border border-[#E9EAF0] bg-white px-3 py-1.5 text-[13px] font-medium text-[#171923] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#F1F2F7]">
                    &ldquo;Dada 10 packet Maggi ar 5 litre tel pathaben.&rdquo;
                  </span>
                  <span className="text-[12.5px] text-[#737789] dark:text-[#8B90A3]">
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
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#625BDB]/20 bg-[#F0EFFF] px-2.5 py-0.5 text-[12px] font-medium text-[#4F48C7] dark:bg-[#232145] dark:text-[#B4B0FB]">
                    <Sparkles className="h-3 w-3" /> Banglish / বাংলা
                  </span>
                  <span className="rounded-md border border-[#E9EAF0] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#171923] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#F1F2F7]">
                    Maggi · 10 packet
                  </span>
                  <span className="rounded-md border border-[#E9EAF0] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#171923] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#F1F2F7]">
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
                  <span className="rounded-full border border-[#625BDB]/20 bg-[#F0EFFF] px-2.5 py-0.5 text-[12.5px] font-medium text-[#4F48C7] dark:bg-[#232145] dark:text-[#C5C1FF]">
                    Maggi 70g Packet × 10
                  </span>
                  <span className="rounded-full border border-[#625BDB]/20 bg-[#F0EFFF] px-2.5 py-0.5 text-[12.5px] font-medium text-[#4F48C7] dark:bg-[#232145] dark:text-[#C5C1FF]">
                    Fortune Sunflower Oil 1L × 5
                  </span>
                  <span className="text-[12.5px] text-[#737789] dark:text-[#8B90A3]">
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
                      className="inline-flex items-center gap-1 rounded-md border border-[#E9EAF0] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#171923] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#F1F2F7]"
                    >
                      <Check className="h-3 w-3 text-[#16A36A]" /> {pill}
                    </span>
                  ))}
                  <span className="text-[12.5px] text-[#737789] dark:text-[#8B90A3]">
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
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A36A] px-3 py-1 text-[12.5px] font-semibold text-white">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve & reserve stock
                  </span>
                  <span className="text-[12.5px] text-[#737789] dark:text-[#8B90A3]">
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
