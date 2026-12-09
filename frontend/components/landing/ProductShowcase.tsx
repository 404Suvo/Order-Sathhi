"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  MessageSquare,
  Package,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
} from "lucide-react";
import { ScrollReveal } from "@/components/ui/motion";
import { buttonClasses } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

interface ShowcaseModule {
  id: string;
  index: string;
  title: string;
  headline: string;
  description: string;
  route: string;
  routeLabel: string;
  windowUrl: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MODULES: ShowcaseModule[] = [
  {
    id: "orders",
    index: "01",
    title: "Order Management",
    headline: "Every unstructured request normalized into an auditable order ledger.",
    description:
      "Triage incoming orders automatically across Pending Approval, Needs Clarification, Confirmed, and Credit Hold states with full line-item breakdown.",
    route: "/orders",
    routeLabel: "Open Order Ledger",
    windowUrl: "ordersathhi.desk/orders",
    icon: ShoppingCart,
  },
  {
    id: "connectivity",
    index: "02",
    title: "Retailer & Wholesaler Connectivity",
    headline: "One live inbox across Bengali, Hindi, English, voice, and photos.",
    description:
      "Retailers order the way they speak. OrderSathhi detects language, handles clarification loops automatically, and protects replies with an outbound safety guard.",
    route: "/inbox",
    routeLabel: "Open Live Inbox",
    windowUrl: "ordersathhi.desk/inbox",
    icon: MessageSquare,
  },
  {
    id: "inventory",
    index: "03",
    title: "Inventory & Nickname Visibility",
    headline: "Teach your catalogue local slang once — match every phrasing instantly.",
    description:
      "Track live godown availability, bulk tier discounts, and multilingual retailer nicknames tested directly against the semantic matching engine.",
    route: "/catalogue",
    routeLabel: "Explore Catalogue",
    windowUrl: "ordersathhi.desk/catalogue",
    icon: Package,
  },
  {
    id: "tracking",
    index: "04",
    title: "Order Tracking & Human Sign-Off",
    headline: "AI never commits stock or bills on its own.",
    description:
      "Review matched SKUs side-by-side with the original message, adjust approved quantities inline, and commit atomic stock reservations with one click.",
    route: "/approvals",
    routeLabel: "Open Approval Centre",
    windowUrl: "ordersathhi.desk/approvals",
    icon: ShieldCheck,
  },
  {
    id: "insights",
    index: "05",
    title: "Business Insights & Credit Control",
    headline: "Real-time revenue, pipeline telemetry, and per-shop credit ceilings.",
    description:
      "Monitor confirmed wholesale sales, pending pipeline value, low-stock SKUs, and retailer credit exposure in real time over WebSockets.",
    route: "/dashboard",
    routeLabel: "View Live Dashboard",
    windowUrl: "ordersathhi.desk/dashboard",
    icon: BarChart3,
  },
];

export function ProductShowcase() {
  const reduced = useReducedMotion();
  const [activeId, setActiveId] = useState<string>("orders");
  const [simQty, setSimQty] = useState(5);
  const active = MODULES.find((m) => m.id === activeId) ?? MODULES[0];

  return (
    <section
      id="showcase"
      className="border-b border-[#DDD6C9] bg-[#FAF8F4] py-20 sm:py-28 dark:border-[#2A2A26] dark:bg-[#111110]"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <ScrollReveal>
          <div className="mb-12 flex flex-col justify-between gap-6 border-b border-[#DDD6C9] pb-8 lg:flex-row lg:items-end dark:border-[#2A2A26]">
            <div>
              <p className="font-code text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF4D00]">
                02 // PRODUCT ARCHITECTURE
              </p>
              <h2 className="font-display mt-3 text-[clamp(2rem,4.5vw,3.8rem)] font-bold leading-[0.98] tracking-[-0.035em] text-[#111111] dark:text-[#F5F2EC]">
                Built like a fintech terminal.
                <br />
                Simple enough for morning dispatch.
              </h2>
            </div>
            <p className="max-w-md text-[15px] leading-relaxed text-[#45423C] dark:text-[#B8B3A8]">
              Switch modules below to inspect how OrderSathhi handles order triage, multilingual
              conversations, inventory matching, human approval locks, and credit visibility.
            </p>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Module Switcher Rail */}
          <div className="space-y-2 lg:col-span-5">
            {MODULES.map((mod) => {
              const Icon = mod.icon;
              const isSelected = mod.id === active.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setActiveId(mod.id)}
                  className={cn(
                    "group relative flex w-full items-start gap-4 rounded-[6px] border p-4 text-left transition-all duration-200",
                    isSelected
                      ? "border-[#111111] bg-[#111111] text-[#F5F2EC] dark:border-[#FF5A1F] dark:bg-[#1C1C19]"
                      : "border-[#DDD6C9] bg-white text-[#111111] hover:border-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC] dark:hover:border-[#F5F2EC]/40",
                  )}
                >
                  <div
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border font-code text-[11px] font-bold transition-colors",
                      isSelected
                        ? "border-[#FF4D00] bg-[#FF4D00] text-[#111111]"
                        : "border-[#DDD6C9] bg-[#FAF8F4] text-[#6E6A62] group-hover:border-[#111111] group-hover:text-[#111111] dark:border-[#2A2A26] dark:bg-[#1E1E1B] dark:text-[#8A857B]",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-[15px] font-semibold tracking-[-0.015em]">
                        {mod.title}
                      </span>
                      <span
                        className={cn(
                          "font-code text-[11px]",
                          isSelected ? "text-[#C9F230]" : "text-[#6E6A62] dark:text-[#8A857B]",
                        )}
                      >
                        {mod.index}
                      </span>
                    </div>
                    {isSelected && (
                      <motion.p
                        initial={reduced ? false : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mt-1.5 text-[13px] leading-relaxed text-[#B8B3A8]"
                      >
                        {mod.description}
                      </motion.p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Interactive Product Workbench Frame */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-[8px] border border-[#111111] bg-white shadow-xl dark:border-[#3F3E39] dark:bg-[#141413]">
              {/* Pseudo-OS Top Window Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#111111] bg-[#111111] px-4 py-3 text-[#F5F2EC] dark:border-[#2A2A26]">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FF4D00]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#C9F230]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                  <span className="font-code ml-2 text-[11.5px] text-[#B8B3A8]">
                    {active.windowUrl}
                  </span>
                </div>
                <Link
                  href={active.route}
                  className="inline-flex items-center gap-1 rounded-[4px] bg-[#C9F230] px-2.5 py-1 font-code text-[11px] font-semibold text-[#111111] transition-colors hover:bg-[#FF4D00]"
                >
                  {active.routeLabel}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {/* Interactive Module Stage */}
              <div className="p-5 sm:p-7">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={active.id}
                    initial={reduced ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, y: -10 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-5"
                  >
                    <div>
                      <span className="font-code text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FF4D00]">
                        MODULE {active.index} {"//"} INTERACTIVE PREVIEW
                      </span>
                      <h3 className="font-display mt-1.5 text-xl font-bold tracking-[-0.025em] text-[#111111] sm:text-2xl dark:text-[#F5F2EC]">
                        {active.headline}
                      </h3>
                    </div>

                    {/* Context-Specific Interactive UI Composition */}
                    {active.id === "orders" && (
                      <div className="space-y-2.5 rounded-[6px] border border-[#DDD6C9] bg-[#FAF8F4] p-4 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                        {[
                          {
                            id: "ORD-1042",
                            shop: "Ma Tara Enterprise",
                            lang: "বাংলা",
                            items: "2 SKUs · Maggi + Fortune Oil",
                            amount: "₹865.00",
                            badge: "Waiting approval",
                            tone: "bg-[#ECF2FF] text-[#1E4ED8] border-[#1E4ED8]/25",
                          },
                          {
                            id: "ORD-1041",
                            shop: "Gupta Kirana Store",
                            lang: "हिन्दी",
                            items: "1 SKU · Ambiguous oil brand",
                            amount: "Price pending",
                            badge: "Needs reply",
                            tone: "bg-[#FEF3DC] text-[#A65B00] border-[#A65B00]/25",
                          },
                          {
                            id: "ORD-1040",
                            shop: "Bhowmik Provisions",
                            lang: "PDF",
                            items: "4 SKUs · Exceeds ₹50k ceiling",
                            amount: "₹22,200.00",
                            badge: "On hold (Credit)",
                            tone: "bg-[#FDECEC] text-[#C92A2A] border-[#C92A2A]/25",
                          },
                        ].map((row) => (
                          <div
                            key={row.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-[#DDD6C9] bg-white px-3.5 py-3 dark:border-[#2A2A26] dark:bg-[#141413]"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[13.5px] text-[#111111] dark:text-[#F5F2EC]">
                                  {row.shop}
                                </span>
                                <span className="font-code rounded-[3px] border border-[#DDD6C9] px-1.5 py-0.5 text-[10px] text-[#6E6A62] dark:border-[#2A2A26]">
                                  {row.lang}
                                </span>
                              </div>
                              <p className="font-code mt-0.5 text-[11.5px] text-[#6E6A62] dark:text-[#8A857B]">
                                {row.id} · {row.items}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-semibold text-[13.5px] tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                                {row.amount}
                              </span>
                              <span
                                className={cn(
                                  "rounded-[4px] border px-2 py-0.5 text-[11px] font-medium",
                                  row.tone,
                                )}
                              >
                                {row.badge}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {active.id === "connectivity" && (
                      <div className="space-y-3 rounded-[6px] border border-[#DDD6C9] bg-[#FAF8F4] p-4 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                        <div className="max-w-[85%] rounded-[6px] border border-[#DDD6C9] bg-white p-3.5 dark:border-[#2A2A26] dark:bg-[#141413]">
                          <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold text-[#6E6A62]">
                            <span>Ma Tara Enterprise · Bengali</span>
                          </div>
                          <p className="font-indic text-[14px] text-[#111111] dark:text-[#F5F2EC]">
                            &ldquo;দাদা, ১০ প্যাকেট ম্যাগি আর ৫ লিটার ফরচুন তেল পাঠাবেন।&rdquo;
                          </p>
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#FF4D00]/30 bg-[#FFF0E8] px-2 py-0.5 text-[11px] font-medium text-[#C93800]">
                              <Sparkles className="h-3 w-3" /> Maggi 70g × 10
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#FF4D00]/30 bg-[#FFF0E8] px-2 py-0.5 text-[11px] font-medium text-[#C93800]">
                              <Sparkles className="h-3 w-3" /> Fortune Oil 1L × 5
                            </span>
                          </div>
                        </div>
                        <div className="ml-auto max-w-[85%] rounded-[6px] border border-[#111111] bg-[#111111] p-3.5 text-[#F5F2EC]">
                          <div className="mb-1 flex items-center gap-1.5 font-code text-[10.5px] text-[#C9F230]">
                            <ShieldCheck className="h-3.5 w-3.5" /> GUARD VERIFIED OUTBOUND REPLY
                          </div>
                          <p className="font-indic text-[13.5px] leading-relaxed">
                            আপনার অর্ডারটি নোট করা হয়েছে (মোট ₹865.00)। হোলসেলার অনুমোদনের পর ডেলিভারি কনফার্ম করা হবে।
                          </p>
                        </div>
                      </div>
                    )}

                    {active.id === "inventory" && (
                      <div className="space-y-3 rounded-[6px] border border-[#DDD6C9] bg-[#FAF8F4] p-4 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-[#111111] bg-white px-3.5 py-2.5 dark:border-[#3F3E39] dark:bg-[#141413]">
                          <span className="font-code text-[12px] text-[#6E6A62]">
                            QUERY: <strong className="text-[#111111] dark:text-[#F5F2EC]">&ldquo;Maggi 12 wala box&rdquo;</strong>
                          </span>
                          <span className="rounded-[3px] bg-[#C9F230] px-2 py-0.5 font-code text-[11px] font-bold text-[#111111]">
                            94% EXACT MATCH
                          </span>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="rounded-[5px] border border-[#DDD6C9] bg-white p-3.5 dark:border-[#2A2A26] dark:bg-[#141413]">
                            <p className="font-code text-[11px] text-[#FF4D00]">MAGGI-70G-BOX12</p>
                            <p className="mt-0.5 font-semibold text-[14px] text-[#111111] dark:text-[#F5F2EC]">
                              Maggi 70g × 12 Box
                            </p>
                            <p className="mt-2 font-code text-[12px] text-[#6E6A62]">
                              Stock: 120 boxes · ₹160/box
                            </p>
                          </div>
                          <div className="rounded-[5px] border border-[#DDD6C9] bg-white p-3.5 dark:border-[#2A2A26] dark:bg-[#141413]">
                            <p className="font-code text-[11px] text-[#6E6A62]">NICKNAMES INDEXED</p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {["Maggi 12 wala box", "Maggi chota box", "12 wala Maggi"].map((nick) => (
                                <span
                                  key={nick}
                                  className="rounded-[3px] border border-[#DDD6C9] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#111111] dark:border-[#2A2A26] dark:bg-[#1E1E1B] dark:text-[#F5F2EC]"
                                >
                                  {nick}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {active.id === "tracking" && (
                      <div className="space-y-4 rounded-[6px] border border-[#DDD6C9] bg-[#FAF8F4] p-4 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-[#DDD6C9] bg-white p-4 dark:border-[#2A2A26] dark:bg-[#141413]">
                          <div>
                            <p className="text-[13.5px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                              Maggi 70g × 12 Box
                            </p>
                            <p className="font-code text-[11.5px] text-[#6E6A62]">
                              Rate ₹160.00 · Stock 120 available
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="inline-flex items-center rounded-[4px] border border-[#111111] bg-[#FAF8F4] p-0.5 dark:border-[#3F3E39] dark:bg-[#0B0B0A]">
                              <button
                                type="button"
                                onClick={() => setSimQty((q) => Math.max(1, q - 1))}
                                className="h-7 w-7 font-bold text-[#111111] hover:bg-white dark:text-[#F5F2EC] dark:hover:bg-[#1E1E1B]"
                              >
                                −
                              </button>
                              <span className="w-9 text-center font-code text-[13px] font-bold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                                {simQty}
                              </span>
                              <button
                                type="button"
                                onClick={() => setSimQty((q) => Math.min(20, q + 1))}
                                className="h-7 w-7 font-bold text-[#111111] hover:bg-white dark:text-[#F5F2EC] dark:hover:bg-[#1E1E1B]"
                              >
                                +
                              </button>
                            </div>
                            <span className="min-w-[78px] text-right font-display text-base font-bold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                              ₹{(simQty * 160).toLocaleString("en-IN")}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[5px] bg-[#111111] px-4 py-3 text-[#F5F2EC]">
                          <span className="flex items-center gap-2 text-[12.5px]">
                            <CheckCircle2 className="h-4 w-4 text-[#C9F230]" />
                            Atomic SQL transaction rechecks stock & credit on click
                          </span>
                          <Link
                            href="/approvals"
                            className="rounded-[4px] bg-[#C9F230] px-3 py-1 text-[12px] font-semibold text-[#111111]"
                          >
                            Test in Approval Centre →
                          </Link>
                        </div>
                      </div>
                    )}

                    {active.id === "insights" && (
                      <div className="grid grid-cols-1 gap-3 rounded-[6px] border border-[#DDD6C9] bg-[#FAF8F4] p-4 sm:grid-cols-3 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                        <div className="rounded-[5px] border border-[#DDD6C9] bg-white p-3.5 dark:border-[#2A2A26] dark:bg-[#141413]">
                          <p className="font-code text-[10.5px] uppercase text-[#6E6A62]">LIVE ANALYTICS</p>
                          <p className="font-display mt-1.5 text-lg font-bold text-[#111111] dark:text-[#F5F2EC]">
                            Activity & Revenue
                          </p>
                          <p className="mt-1 text-[12px] text-[#6E6A62]">
                            Aggregated strictly from confirmed SQL orders.
                          </p>
                        </div>
                        <div className="rounded-[5px] border border-[#DDD6C9] bg-white p-3.5 dark:border-[#2A2A26] dark:bg-[#141413]">
                          <p className="font-code text-[10.5px] uppercase text-[#6E6A62]">CREDIT EXPOSURE</p>
                          <p className="font-display mt-1.5 text-lg font-bold text-[#FF4D00]">
                            Per-Shop Rings
                          </p>
                          <p className="mt-1 text-[12px] text-[#6E6A62]">
                            Instant flags at 80%+ utilization or blocked accounts.
                          </p>
                        </div>
                        <div className="rounded-[5px] border border-[#111111] bg-[#111111] p-3.5 text-[#F5F2EC]">
                          <p className="font-code text-[10.5px] uppercase text-[#C9F230]">WS TELEMETRY</p>
                          <div className="mt-1.5 flex items-center gap-1.5 font-display text-lg font-bold">
                            <Activity className="h-4 w-4 text-[#C9F230]" />
                            Real-Time Sync
                          </div>
                          <p className="mt-1 text-[12px] text-[#B8B3A8]">
                            WebSocket `/ws/orders` + automatic polling fallback.
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DDD6C9] pt-4 dark:border-[#2A2A26]">
                      <span className="font-code text-[11.5px] text-[#6E6A62] dark:text-[#8A857B]">
                        100% wired to live FastAPI endpoints
                      </span>
                      <Link
                        href={active.route}
                        className={buttonClasses({ variant: "primary", size: "sm" })}
                      >
                        {active.routeLabel}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
