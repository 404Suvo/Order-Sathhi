"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { CheckCircle2, FileText, Image as ImageIcon, Lock, MessageSquare, Mic, ShieldCheck, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface EcosystemNode {
  id: string;
  tag: string;
  channel: string;
  shop: string;
  city: string;
  rawInput: string;
  langBadge: string;
  matchedSku: string;
  matchedName: string;
  confidence: number;
  ruleStatus: string;
  ruleTone: "lime" | "orange" | "amber";
  outputAction: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ECOSYSTEM_NODES: EcosystemNode[] = [
  {
    id: "bengali",
    tag: "CH-01",
    channel: "Retailer Chat",
    shop: "Ma Tara Enterprise",
    city: "Kolkata",
    rawInput: "“Dada, 10 packet Maggi ar 5 litre tel pathaben.”",
    langBadge: "বাংলা / Banglish",
    matchedSku: "MAGGI-70G-PKT × 10 + FORTUNE-SUN-1L × 5",
    matchedName: "2 SKUs verified via SIE semantic + attribute lock",
    confidence: 96,
    ruleStatus: "Credit OK · Stock Available",
    ruleTone: "lime",
    outputAction: "Queued for Wholesaler Sign-Off",
    icon: MessageSquare,
  },
  {
    id: "hindi-slang",
    tag: "CH-02",
    channel: "Vernacular Slang",
    shop: "Gupta Kirana Store",
    city: "Patna",
    rawInput: "“Bhaiya 5 Maggi 12 wala box bhejna kal subah.”",
    langBadge: "हिन्दी / Hinglish",
    matchedSku: "MAGGI-70G-BOX12 × 5",
    matchedName: "Resolved ‘12 wala box’ → 70g × 12 Box SKU",
    confidence: 94,
    ruleStatus: "Bulk Tier Verified · ₹800",
    ruleTone: "lime",
    outputAction: "Ready for Human Approval",
    icon: Sparkles,
  },
  {
    id: "voice-note",
    tag: "CH-03",
    channel: "Voice Note",
    shop: "Gupta Kirana Store",
    city: "Patna",
    rawInput: "“Bhai, woh wala tel ke 5 carton bhej dena.”",
    langBadge: "Audio .WAV",
    matchedSku: "AMBIGUOUS BRAND DETECTED",
    matchedName: "2 oil brands in catalogue — never guesses",
    confidence: 62,
    ruleStatus: "Safety Guard: Clarify Brand",
    ruleTone: "amber",
    outputAction: "Asked Retailer in Hindi",
    icon: Mic,
  },
  {
    id: "handwritten",
    tag: "CH-04",
    channel: "Handwritten Slip",
    shop: "Ma Tara Enterprise",
    city: "Kolkata",
    rawInput: "Handwritten Bengali chits photographed on counter",
    langBadge: "Vision OCR .PNG",
    matchedSku: "MINIKET-25KG + MASOOR-1KG",
    matchedName: "Optical read + pack-size validation",
    confidence: 91,
    ruleStatus: "Ledger Ready · Stock Checked",
    ruleTone: "lime",
    outputAction: "Awaiting Confirmation",
    icon: ImageIcon,
  },
  {
    id: "pdf-credit",
    tag: "CH-05",
    channel: "Purchase Order",
    shop: "Bhowmik Provisions",
    city: "Siliguri",
    rawInput: "Formal PDF Purchase Order exceeding ₹50k limit",
    langBadge: "PDF Document",
    matchedSku: "CREDIT CEILING BREACH",
    matchedName: "Deterministic rule blocked auto-confirm",
    confidence: 98,
    ruleStatus: "Auto-HELD · Credit +₹14,200 over",
    ruleTone: "orange",
    outputAction: "Escalated to Approval Centre",
    icon: FileText,
  },
];

export function EcosystemConstellation() {
  const reduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [userPinned, setUserPinned] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const smoothX = useSpring(mx, { stiffness: 180, damping: 24 });
  const smoothY = useSpring(my, { stiffness: 180, damping: 24 });
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-3.2, 3.2]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [3.2, -3.2]);

  useEffect(() => {
    if (reduced || userPinned) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % ECOSYSTEM_NODES.length);
    }, 3600);
    return () => clearInterval(timer);
  }, [reduced, userPinned]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    mx.set((e.clientX - rect.left) / rect.width - 0.5);
    my.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handlePointerLeave = () => {
    setUserPinned(false);
    mx.set(0);
    my.set(0);
  };

  const active = ECOSYSTEM_NODES[activeIndex];

  return (
    <div style={{ perspective: 1200 }}>
      <motion.div
        ref={cardRef}
        style={reduced ? undefined : { rotateX, rotateY, transformStyle: "preserve-3d" }}
        onPointerMove={handlePointerMove}
        onMouseEnter={() => setUserPinned(true)}
        onMouseLeave={handlePointerLeave}
        className="relative overflow-hidden rounded-[8px] border border-[#111111] bg-[#111111] text-[#F5F2EC] shadow-2xl dark:border-[#2A2A26]"
      >
      {/* Architectural Grid Texture */}
      <div className="swiss-grid-dark pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />

      {/* Top Terminal Telemetry Strip */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-white/12 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#C9F230]" />
          <span className="font-code text-[11px] uppercase tracking-[0.12em] text-[#C9F230]">
            ECOSYSTEM // LIVE ENGINE MATRIX
          </span>
        </div>
        <span className="font-code text-[11px] text-[#8A857B]">
          CLICK NODE TO INSPECT
        </span>
      </div>

      {/* Node Selector Orbit Pills */}
      <div className="relative z-10 border-b border-white/10 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap gap-1.5">
          {ECOSYSTEM_NODES.map((node, idx) => {
            const Icon = node.icon;
            const isSelected = idx === activeIndex;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => {
                  setUserPinned(true);
                  setActiveIndex(idx);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1.5 text-[11.5px] font-medium transition-all",
                  isSelected
                    ? "border-[#FF4D00] bg-[#FF4D00] text-[#111111] font-semibold"
                    : "border-white/15 bg-white/5 text-[#B8B3A8] hover:border-white/35 hover:text-white",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="font-code text-[10.5px] opacity-75">{node.tag}</span>
                <span>{node.channel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Connected Node Diagram + Telemetry Readout */}
      <div className="relative z-10 p-4 sm:p-6">
        {/* Visual Orbital Pipeline Connector */}
        <div className="mb-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-white/20 bg-white/10 text-[11px] font-bold text-[#F5F2EC] font-code">
              RET
            </div>
            <div className="h-[1px] w-6 bg-white/25 sm:w-12" />
          </div>

          <div className="relative flex items-center gap-2 rounded-full border border-[#FF4D00]/50 bg-[#FF4D00]/15 px-3 py-1">
            {!reduced && (
              <motion.span
                animate={{ scale: [1, 1.35, 1], opacity: [0.9, 0.3, 0.9] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                className="h-2 w-2 rounded-full bg-[#FF4D00]"
              />
            )}
            <span className="font-code text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#FF8A5C]">
              AI + RULE CORE
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="h-[1px] w-6 bg-white/25 sm:w-12" />
            <div className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#C9F230]/50 bg-[#C9F230]/15 text-[11px] font-bold text-[#C9F230] font-code">
              DESK
            </div>
          </div>
        </div>

        {/* Animated Stage Content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            {/* Step 1: Inbound Shop Signal */}
            <div className="rounded-[5px] border border-white/12 bg-white/[0.04] p-3.5">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="font-code text-[10.5px] uppercase tracking-[0.1em] text-[#8A857B]">
                  01 / INBOUND · {active.shop} ({active.city})
                </span>
                <span className="rounded-[3px] border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-medium text-[#F5F2EC]">
                  {active.langBadge}
                </span>
              </div>
              <p className="font-indic text-[15px] font-medium leading-snug text-[#F5F2EC]">
                {active.rawInput}
              </p>
            </div>

            {/* Step 2: Semantic SKU & Confidence */}
            <div className="rounded-[5px] border border-white/12 bg-white/[0.04] p-3.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="font-code text-[10.5px] uppercase tracking-[0.1em] text-[#8A857B]">
                  02 / MATCHING & ENTITY RESOLUTION
                </span>
                <span className="font-code text-[11.5px] font-semibold text-[#C9F230] tabular-nums">
                  {active.confidence}% CONFIDENCE
                </span>
              </div>
              <p className="font-code text-[12.5px] font-semibold text-[#FF7A47]">
                {active.matchedSku}
              </p>
              <p className="mt-1 text-[12.5px] text-[#B8B3A8]">{active.matchedName}</p>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-[2px] bg-white/10">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${active.confidence}%` }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                  className={cn(
                    "h-full",
                    active.confidence >= 90 ? "bg-[#C9F230]" : "bg-[#FF4D00]",
                  )}
                />
              </div>
            </div>

            {/* Step 3: Deterministic Rule & Human Lock */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-white/15 bg-[#191917] px-3.5 py-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active.ruleTone === "lime"
                      ? "text-[#C9F230]"
                      : active.ruleTone === "orange"
                        ? "text-[#FF4D00]"
                        : "text-[#FBBF24]",
                  )}
                />
                <div>
                  <p className="text-[12.5px] font-semibold text-[#F5F2EC]">{active.ruleStatus}</p>
                  <p className="text-[11.5px] text-[#8A857B]">{active.outputAction}</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-[3px] border border-[#C9F230]/35 bg-[#C9F230]/10 px-2 py-0.5 font-code text-[10.5px] font-semibold text-[#C9F230]">
                {active.ruleTone === "lime" ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <Lock className="h-3 w-3" />
                )}
                HUMAN LOCK
              </span>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
    </div>
  );
}
