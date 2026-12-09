"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { ArrowUpRight, Menu, Moon, Play, Sun, X } from "lucide-react";
import { OrderSathhiLogo } from "@/components/shared/OrderSathhiLogo";
import { buttonClasses } from "@/components/ui/primitives";
import { useBooleanFlag, writeStorage } from "@/lib/storage";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "#ecosystem", label: "Ecosystem" },
  { href: "#showcase", label: "Product" },
  { href: "#workflow", label: "How It Works" },
  { href: "#features", label: "Capabilities" },
];

const WORKSPACE_ROUTES = [
  { href: "/dashboard", label: "Wholesale Overview", code: "01" },
  { href: "/inbox", label: "Live Multilingual Inbox", code: "02" },
  { href: "/orders", label: "Order Ledger", code: "03" },
  { href: "/approvals", label: "Approval Centre", code: "04" },
  { href: "/catalogue", label: "Catalogue & Nicknames", code: "05" },
  { href: "/retailers", label: "Retailer Credit", code: "06" },
  { href: "/simulator", label: "Retailer Simulator", code: "07" },
];

export function LandingNav() {
  const reduced = useReducedMotion();
  const { scrollY } = useScroll();
  const [hidden, setHidden] = useState(false);
  const [elevated, setElevated] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDark, setIsDark] = useBooleanFlag("ordersaathi-theme-dark-v2", false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    writeStorage("ordersaathi-theme", isDark ? "dark" : "light");
  }, [isDark]);

  useMotionValueEvent(scrollY, "change", (latest) => {
    const prev = scrollY.getPrevious() ?? 0;
    setElevated(latest > 24);
    if (mobileOpen) {
      setHidden(false);
      return;
    }
    if (latest > 160 && latest > prev + 6) {
      setHidden(true);
    } else if (latest < prev - 6 || latest < 120) {
      setHidden(false);
    }
  });

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  return (
    <>
      <motion.header
        initial={false}
        animate={reduced ? { y: 0 } : { y: hidden ? "-100%" : "0%" }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "fixed top-0 right-0 left-0 z-50 transition-colors duration-200",
          elevated
            ? "border-b border-[#DDD6C9] bg-[#F5F2EC]/92 backdrop-blur-md dark:border-[#2A2A26] dark:bg-[#0B0B0A]/92"
            : "border-b border-transparent bg-transparent",
        )}
      >
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-4 sm:px-8 lg:px-12">
          {/* Left Wordmark */}
          <Link
            href="/"
            aria-label="OrderSathhi Home"
            className="group flex min-w-0 items-center gap-3 rounded-[5px] focus-visible:outline-2 focus-visible:outline-[#FF4D00]"
          >
            <OrderSathhiLogo variant="brand" size="lg" />
            <span className="font-code hidden rounded-[3px] border border-[#DDD6C9] bg-white px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-[#6E6A62] md:inline-block dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#8A857B]">
              B2B {"//"} IN
            </span>
          </Link>

          {/* Center Editorial Nav */}
          <nav aria-label="Primary sections" className="hidden items-center gap-8 lg:flex">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="group relative py-1 text-[13.5px] font-medium text-[#45423C] transition-colors hover:text-[#111111] dark:text-[#B8B3A8] dark:hover:text-[#F5F2EC]"
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className="absolute right-0 bottom-0 left-0 h-[1.5px] origin-left scale-x-0 bg-[#FF4D00] transition-transform duration-200 group-hover:scale-x-100"
                />
              </a>
            ))}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setIsDark(!isDark)}
              aria-label="Toggle color theme"
              className="flex h-9 w-9 items-center justify-center rounded-[5px] border border-[#DDD6C9] bg-white/80 text-[#111111] transition-colors hover:border-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC] dark:hover:border-[#F5F2EC]/50"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Link
              href="/simulator"
              className={buttonClasses({
                variant: "outline",
                size: "sm",
                className: "hidden sm:inline-flex",
              })}
            >
              <Play className="h-3.5 w-3.5 text-[#FF4D00]" />
              Live Simulator
            </Link>

            <Link
              href="/dashboard"
              className={buttonClasses({
                variant: "primary",
                size: "sm",
                className: "hidden sm:inline-flex",
              })}
            >
              Open Workspace
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-9 items-center gap-1.5 rounded-[5px] border border-[#111111] bg-[#111111] px-3 text-[12.5px] font-medium text-[#F5F2EC] lg:hidden dark:border-[#F5F2EC]/25 dark:bg-[#F5F2EC] dark:text-[#111111]"
            >
              <Menu className="h-4 w-4" />
              <span>Menu</span>
            </button>
          </div>
        </div>
      </motion.header>

      {/* Editorial Fullscreen Menu Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.22 }}
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation menu"
            className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-[#111111] p-6 text-[#F5F2EC]"
          >
            <div className="flex items-center justify-between border-b border-white/15 pb-4">
              <Link href="/" onClick={() => setMobileOpen(false)} aria-label="OrderSathhi Home">
                <OrderSathhiLogo variant="lockup" size="sm" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-[5px] border border-white/20 text-[#F5F2EC] hover:border-[#FF4D00] hover:text-[#FF4D00]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-8 space-y-6">
              <div>
                <p className="font-code mb-3 text-[11px] uppercase tracking-[0.14em] text-[#8A857B]">
                  01 // Overview Sections
                </p>
                <div className="space-y-2">
                  {NAV_LINKS.map((item, idx) => (
                    <motion.a
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      initial={reduced ? false : { opacity: 0, x: -16 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.05, duration: 0.28 }}
                      className="font-display flex items-baseline justify-between border-b border-white/10 py-2.5 text-3xl font-bold tracking-[-0.03em] text-[#F5F2EC] transition-colors hover:text-[#FF4D00]"
                    >
                      <span>{item.label}</span>
                      <span className="font-code text-xs text-[#C9F230]">0{idx + 1}</span>
                    </motion.a>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-code mb-3 text-[11px] uppercase tracking-[0.14em] text-[#8A857B]">
                  02 // Live Application Routes
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {WORKSPACE_ROUTES.map((route) => (
                    <Link
                      key={route.href}
                      href={route.href}
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center justify-between rounded-[5px] border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm font-medium text-[#F5F2EC] transition-colors hover:border-[#C9F230] hover:text-[#C9F230]"
                    >
                      <span>{route.label}</span>
                      <span className="font-code text-[11px] text-[#8A857B]">{route.code}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-white/15 pt-5 sm:flex-row">
              <Link
                href="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="flex flex-1 items-center justify-center gap-2 rounded-[5px] bg-[#FF4D00] px-5 py-3 text-sm font-semibold text-[#111111]"
              >
                Open Wholesaler Desk
                <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Link
                href="/simulator"
                onClick={() => setMobileOpen(false)}
                className="flex flex-1 items-center justify-center gap-2 rounded-[5px] border border-white/25 px-5 py-3 text-sm font-semibold text-[#F5F2EC]"
              >
                <Play className="h-4 w-4 text-[#C9F230]" />
                Launch Simulator
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
