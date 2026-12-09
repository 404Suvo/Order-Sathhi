"use client";

import React, { useEffect, useRef } from "react";
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import { cn } from "@/lib/utils";

export function AppMotionRoot({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function PageTransition({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MaskedLineReveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <span className={cn("block overflow-hidden", className)}>
      <motion.span
        className="block"
        initial={reduced ? false : { y: "108%", opacity: 0.01 }}
        animate={{ y: "0%", opacity: 1 }}
        transition={{
          duration: 0.65,
          delay: reduced ? 0 : delay,
          ease: [0.16, 1, 0.3, 1],
        }}
      >
        {children}
      </motion.span>
    </span>
  );
}

export function ScrollReveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{
        duration: 0.55,
        delay: reduced ? 0 : delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerList({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}

export function StaggerItem({
  children,
  index = 0,
  className,
}: {
  children: React.ReactNode;
  index?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.24,
        delay: reduced ? 0 : Math.min(index * 0.04, 0.32),
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedNumber({
  value,
  format = (n) => Math.round(n).toLocaleString("en-IN"),
  className,
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const mv = useMotionValue(0);
  const formatRef = useRef(format);

  useEffect(() => {
    formatRef.current = format;
  }, [format]);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    if (reduced) {
      el.textContent = formatRef.current(value);
      return;
    }
    const controls = animate(mv, value, {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        if (spanRef.current) {
          spanRef.current.textContent = formatRef.current(latest);
        }
      },
    });
    return () => controls.stop();
  }, [value, reduced, mv]);

  return (
    <span ref={spanRef} className={cn("tabular-nums", className)}>
      {format(value)}
    </span>
  );
}

export function ConfidenceBar({
  confidence,
  className,
}: {
  confidence: number;
  className?: string;
}) {
  const pct = Math.max(4, Math.min(100, Math.round(confidence * 100)));
  const color =
    confidence >= 0.9
      ? "bg-[#127A48] dark:bg-[#34D399]"
      : confidence >= 0.7
        ? "bg-[#FF4D00] dark:bg-[#FF5A1F]"
        : "bg-[#C92A2A] dark:bg-[#F87171]";

  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-[2px] bg-[#EAE4D9] dark:bg-[#2A2A26]", className)}>
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
        className={cn("h-full rounded-[2px]", color)}
      />
    </div>
  );
}

export function ApprovalSuccessBurst({ active }: { active: boolean }) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="relative flex flex-col items-center justify-center gap-2 rounded-[6px] border border-[#127A48] bg-[#111111] p-6 text-center text-[#F5F2EC]"
        >
          {!reduced && (
            <motion.span
              initial={{ scale: 0.6, opacity: 0.75 }}
              animate={{ scale: 2.1, opacity: 0 }}
              transition={{ duration: 0.48, ease: "easeOut" }}
              className="pointer-events-none absolute h-12 w-12 rounded-full border-2 border-[#C9F230]"
            />
          )}
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#C9F230] text-[#111111]">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <motion.path
                d="M5 13l4 4L19 7"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={reduced ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.32, ease: "easeOut" }}
              />
            </svg>
          </div>
          <p className="font-display text-base font-semibold text-[#C9F230]">
            Order approved & stock reserved
          </p>
          <p className="text-[13px] text-[#B8B3A8]">
            Safety-checked confirmation sent to the retailer.
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
