"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { writeStorage } from "@/lib/storage";

export const TOUR_DONE_STORAGE_KEY = "ordersaathi_tour_done";

const TOUR_STEPS = [
  {
    target: "nav-overview",
    title: "Overview",
    description:
      "Your morning wholesale command center: track orders received, confirmed sales, status distribution, and pending approvals.",
  },
  {
    target: "nav-inbox",
    title: "Live Inbox",
    description:
      "Messaging workspace with retailers. Read or send Bengali, Hindi, and English texts, voice notes, handwritten slips, or PDFs.",
  },
  {
    target: "nav-orders",
    title: "Orders",
    description:
      "Every wholesale order organized cleanly by status — Needs reply, Waiting approval, Confirmed, and On hold.",
  },
  {
    target: "nav-approvals",
    title: "Approval Centre",
    description:
      "AI never commits bills or reserves stock on its own. Review verified prices, adjust quantities, and click Approve.",
  },
  {
    target: "nav-catalogue",
    title: "Catalogue",
    description:
      "Search SKUs, test how informal shop phrases match, and add local nicknames so future orders match accurately.",
  },
  {
    target: "nav-simulator",
    title: "Retailer Simulator",
    description:
      "Test the full AI extraction and rule verification experience using 1-click scenarios or custom messages.",
  },
];

interface SpotRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function ProductTour({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<SpotRect | null>(null);

  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];

  useEffect(() => {
    if (!open) return;

    const measure = () => {
      const el = document.querySelector(`[data-tour="${step.target}"]`);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
          return;
        }
      }
      setRect(null);
    };

    const raf = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
    };
  }, [open, step.target]);

  const finishTour = () => {
    writeStorage(TOUR_DONE_STORAGE_KEY, "true");
    setStepIdx(0);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        writeStorage(TOUR_DONE_STORAGE_KEY, "true");
        setStepIdx(0);
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="OrderSathhi quick product tour"
          className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
        >
          <motion.div
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            onClick={finishTour}
            className="fixed inset-0 bg-[#111111]/55 backdrop-blur-[2px]"
          />

          {rect && (
            <motion.div
              aria-hidden="true"
              animate={{
                top: rect.top - 4,
                left: rect.left - 4,
                width: rect.width + 8,
                height: rect.height + 8,
              }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="pointer-events-none fixed z-10 rounded-[6px] border-2 border-[#FF4D00] bg-white/10 shadow-[0_0_0_9999px_rgba(17,17,17,0.42)]"
            />
          )}

          <motion.div
            key={step.target}
            initial={reduced ? false : { opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, y: 6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-20 w-full max-w-md rounded-[6px] border border-[#111111] bg-white p-6 [box-shadow:var(--shadow-elevated)] dark:border-[#3F3E39] dark:bg-[#141413]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#FF4D00]/30 bg-[#FFF0E8] px-2.5 py-0.5 font-code text-[11.5px] font-semibold text-[#C93800] dark:bg-[#2A180F] dark:text-[#FF8A5C]">
                <Sparkles className="h-3 w-3" />
                Step {stepIdx + 1} of {TOUR_STEPS.length}
              </div>
              <button
                type="button"
                aria-label="Skip product tour"
                onClick={finishTour}
                className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[#6E6A62] hover:bg-[#FAF8F4] dark:hover:bg-[#1E1E1B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3 className="font-display mt-3 text-lg font-bold tracking-[-0.02em] text-[#111111] dark:text-[#F5F2EC]">
              {step.title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#45423C] dark:text-[#B8B3A8]">
              {step.description}
            </p>

            <div className="mt-4 flex items-center gap-1.5">
              {TOUR_STEPS.map((s, idx) => (
                <span
                  key={s.target}
                  className={
                    idx === stepIdx
                      ? "h-1.5 w-6 rounded-[2px] bg-[#FF4D00]"
                      : "h-1.5 w-1.5 rounded-[2px] bg-[#DDD6C9] dark:bg-[#2A2A26]"
                  }
                />
              ))}
            </div>

            <div className="mt-6 flex items-center justify-between gap-2">
              <Button variant="ghost" size="sm" onClick={finishTour}>
                Skip tour
              </Button>
              <div className="flex items-center gap-2">
                {stepIdx > 0 && (
                  <Button variant="outline" size="sm" onClick={() => setStepIdx((i) => Math.max(0, i - 1))}>
                    <ArrowLeft className="h-3.5 w-3.5" /> Back
                  </Button>
                )}
                {stepIdx < TOUR_STEPS.length - 1 ? (
                  <Button variant="primary" size="sm" onClick={() => setStepIdx((i) => i + 1)}>
                    Next <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" onClick={finishTour}>
                    Finish tour
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
