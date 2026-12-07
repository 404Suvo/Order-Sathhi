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
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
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
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.2,
        delay: reduced ? 0 : Math.min(index * 0.035, 0.28),
        ease: "easeOut",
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
      duration: 0.42,
      ease: "easeOut",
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
      ? "bg-[#16A36A]"
      : confidence >= 0.7
        ? "bg-[#E5A33D]"
        : "bg-[#E45B66]";

  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-[#ECEEF4] dark:bg-[#272B3D]", className)}>
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className={cn("h-full rounded-full", color)}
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
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="relative flex flex-col items-center justify-center gap-2 rounded-xl border border-[#16A36A]/25 bg-[#ECFDF5] p-6 text-center dark:bg-[#112D22]"
        >
          {!reduced && (
            <motion.span
              initial={{ scale: 0.6, opacity: 0.7 }}
              animate={{ scale: 2.0, opacity: 0 }}
              transition={{ duration: 0.45, ease: "easeOut" }}
              className="pointer-events-none absolute h-12 w-12 rounded-full border-2 border-[#16A36A]"
            />
          )}
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#16A36A] text-white">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <motion.path
                d="M5 13l4 4L19 7"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={reduced ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
              />
            </svg>
          </div>
          <p className="font-display text-base font-semibold text-[#0F7A50] dark:text-[#6EE7B7]">
            Order approved & stock reserved
          </p>
          <p className="text-[13px] text-[#52576A] dark:text-[#B6BAC9]">
            Safety-checked confirmation sent to the retailer.
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
