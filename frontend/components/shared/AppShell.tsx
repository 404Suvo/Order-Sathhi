"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  CheckSquare,
  HelpCircle,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  RefreshCw,
  Search,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Sun,
  Users,
  X,
} from "lucide-react";
import { ProductTour } from "@/components/guidance/ProductTour";
import { OrderSathhiLogo } from "@/components/shared/OrderSathhiLogo";
import { PageTransition } from "@/components/ui/motion";
import { useOrderWebSocket } from "@/hooks/useOrderWebSocket";
import { api } from "@/lib/api";
import { useUiI18n, type UiLang } from "@/lib/i18n";
import { useBooleanFlag, writeStorage } from "@/lib/storage";
import { cn } from "@/lib/utils";
import type { DashboardStats, OrderWsEvent } from "@/types";

interface NavItem {
  href: string;
  labelKey: string;
  tourId: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function AppShell({
  title,
  subtitle,
  actions,
  connectionError,
  tourOpenExternal,
  onTourOpenChange,
  onWsEvent,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  connectionError?: string | null;
  tourOpenExternal?: boolean;
  onTourOpenChange?: (open: boolean) => void;
  onWsEvent?: (evt: OrderWsEvent) => void;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const reduced = useReducedMotion();
  const { lang, setLang, t } = useUiI18n();

  const [isDark, setIsDark] = useBooleanFlag("ordersaathi-theme-dark-v2", false);
  const [collapsed, setCollapsed] = useBooleanFlag("ordersaathi-sidebar-collapsed", false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [statusPopoverOpen, setStatusPopoverOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [internalTourOpen, setInternalTourOpen] = useState(false);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [runtimeStats, setRuntimeStats] = useState<DashboardStats | null>(null);
  const [backendOk, setBackendOk] = useState(true);

  const tourOpen = tourOpenExternal ?? internalTourOpen;
  const setTourOpen = (next: boolean) => {
    if (onTourOpenChange) onTourOpenChange(next);
    setInternalTourOpen(next);
  };

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    writeStorage("ordersaathi-theme", isDark ? "dark" : "light");
  }, [isDark]);

  useEffect(() => {
    if (pathname.startsWith("/orders")) {
      writeStorage("ordersaathi_step_viewed_order", "true");
    }
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stats = await api.getDashboardStats();
        if (!cancelled) {
          setRuntimeStats(stats);
          setBackendOk(true);
        }
      } catch {
        if (!cancelled) {
          setBackendOk(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const wsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const liveNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusPopoverRef = useRef<HTMLDivElement | null>(null);
  const notifPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!statusPopoverOpen && !notifPopoverOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        statusPopoverOpen &&
        statusPopoverRef.current &&
        !statusPopoverRef.current.contains(e.target as Node)
      ) {
        setStatusPopoverOpen(false);
      }
      if (
        notifPopoverOpen &&
        notifPopoverRef.current &&
        !notifPopoverRef.current.contains(e.target as Node)
      ) {
        setNotifPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setStatusPopoverOpen(false);
        setNotifPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [statusPopoverOpen, notifPopoverOpen]);

  useEffect(() => {
    return () => {
      if (wsDebounceRef.current) clearTimeout(wsDebounceRef.current);
      if (liveNoticeTimerRef.current) clearTimeout(liveNoticeTimerRef.current);
    };
  }, []);

  const { connected } = useOrderWebSocket((evt) => {
    if (evt.event !== "polling_refresh" && evt.event !== "reconnected") {
      const oid = evt.data?.order_id ? ` · ${String(evt.data.order_id)}` : "";
      setLiveNotice(`Live update: ${evt.event.replaceAll("_", " ")}${oid}`);
      if (liveNoticeTimerRef.current) clearTimeout(liveNoticeTimerRef.current);
      liveNoticeTimerRef.current = setTimeout(() => setLiveNotice(null), 4000);
    }
    if (wsDebounceRef.current) clearTimeout(wsDebounceRef.current);
    wsDebounceRef.current = setTimeout(() => {
      api
        .getDashboardStats()
        .then((stats) => {
          setRuntimeStats(stats);
          setBackendOk(true);
        })
        .catch(() => {
          setBackendOk(false);
        });
      onWsEvent?.(evt);
    }, 150);
  });

  const pendingCount = (runtimeStats?.pending_approvals ?? 0) + (runtimeStats?.orders_on_hold ?? 0);
  const clarifyCount = runtimeStats?.needs_clarification ?? 0;
  const alertTotal = pendingCount + clarifyCount;

  const navGroups: Array<{ code: string; groupLabel: string; items: NavItem[] }> = [
    {
      code: "01",
      groupLabel: t("navGroupDaily"),
      items: [
        { href: "/dashboard", labelKey: "navOverview", tourId: "nav-overview", icon: LayoutDashboard },
        { href: "/inbox", labelKey: "navInbox", tourId: "nav-inbox", icon: MessageSquare },
        { href: "/orders", labelKey: "navOrders", tourId: "nav-orders", icon: ShoppingCart },
        {
          href: "/approvals",
          labelKey: "navApprovals",
          tourId: "nav-approvals",
          icon: CheckSquare,
          badge: pendingCount > 0 ? pendingCount : undefined,
        },
      ],
    },
    {
      code: "02",
      groupLabel: t("navGroupSetup"),
      items: [
        { href: "/catalogue", labelKey: "navCatalogue", tourId: "nav-catalogue", icon: Package },
        { href: "/retailers", labelKey: "navRetailers", tourId: "nav-retailers", icon: Users },
      ],
    },
    {
      code: "03",
      groupLabel: t("navGroupUnderHood"),
      items: [
        { href: "/agent-activity", labelKey: "navAgentActivity", tourId: "nav-activity", icon: Activity },
        { href: "/simulator", labelKey: "navSimulator", tourId: "nav-simulator", icon: Smartphone },
      ],
    },
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      router.push("/orders");
    } else {
      router.push(`/orders?search=${encodeURIComponent(q)}`);
    }
  };

  const caps = runtimeStats?.system_capabilities;

  const mobileTabs = [
    { href: "/dashboard", label: t("navTabOverview"), icon: LayoutDashboard },
    { href: "/inbox", label: t("navTabInbox"), icon: MessageSquare },
    {
      href: "/approvals",
      label: t("navTabApprovals"),
      icon: CheckSquare,
      badge: pendingCount > 0 ? pendingCount : undefined,
    },
    { href: "/simulator", label: t("navTabSimulator"), icon: Smartphone },
  ];

  const renderSidebarBody = (isMobile = false) => {
    const showLabels = isMobile || !collapsed;
    return (
      <>
        {/* Brand Header */}
        <div
          className={cn(
            "flex h-[68px] items-center border-b border-[#DDD6C9] px-3.5 dark:border-[#2A2A26]",
            showLabels ? "justify-between" : "justify-center",
          )}
        >
          <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            title="Return to OrderSathhi homepage"
            className="group flex min-w-0 items-center rounded-[5px] focus-visible:outline-2 focus-visible:outline-[#FF4D00]"
          >
            {showLabels ? (
              <OrderSathhiLogo
                variant="brand"
                size="md"
                showTagline
                tagline={t("brandSubtitle")}
              />
            ) : (
              <OrderSathhiLogo variant="icon" size="md" />
            )}
          </Link>

          {isMobile ? (
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-[5px] border border-[#DDD6C9] text-[#6E6A62] hover:border-[#111111] hover:text-[#111111] dark:border-[#2A2A26] dark:hover:text-[#F5F2EC]"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            showLabels && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="hidden h-8 w-8 items-center justify-center rounded-[5px] text-[#6E6A62] transition-colors hover:bg-[#FAF8F4] hover:text-[#111111] lg:inline-flex dark:text-[#8A857B] dark:hover:bg-[#1E1E1B] dark:hover:text-[#F5F2EC]"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {/* Expand button when collapsed on desktop */}
        {!isMobile && !showLabels && (
          <div className="flex justify-center border-b border-[#DDD6C9] py-2 dark:border-[#2A2A26]">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[#6E6A62] transition-colors hover:bg-[#FAF8F4] hover:text-[#111111] dark:text-[#8A857B] dark:hover:bg-[#1E1E1B] dark:hover:text-[#F5F2EC]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Nav Groups */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {navGroups.map((group, groupIdx) => (
            <div
              key={group.groupLabel}
              className={cn(
                groupIdx > 0 && "border-t border-[#DDD6C9] pt-4 dark:border-[#2A2A26]",
              )}
            >
              {showLabels && (
                <p className="font-code mb-2 flex items-center justify-between px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#6E6A62] dark:text-[#8A857B]">
                  <span>{group.groupLabel}</span>
                  <span className="opacity-60">{group.code}</span>
                </p>
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const active =
                    pathname === item.href ||
                    (item.href !== "/dashboard" && pathname.startsWith(item.href));
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      data-tour={item.tourId}
                      title={!showLabels ? t(item.labelKey) : undefined}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        "group relative flex min-h-[38px] items-center rounded-[5px] px-2.5 py-2 text-[13.5px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#FF4D00]",
                        showLabels ? "justify-between gap-2.5" : "justify-center",
                        active
                          ? "font-semibold text-[#F5F2EC] dark:text-[#111111]"
                          : "font-medium text-[#45423C] hover:bg-[#FAF8F4] hover:text-[#111111] dark:text-[#B8B3A8] dark:hover:bg-[#1E1E1B] dark:hover:text-[#F5F2EC]",
                      )}
                    >
                      {active && (
                        <motion.span
                          initial={false}
                          layoutId={isMobile ? "sidebar-active-pill-mobile" : "sidebar-active-pill"}
                          transition={{ type: "spring", stiffness: 460, damping: 36 }}
                          className="absolute inset-0 rounded-[5px] bg-[#111111] dark:bg-[#F5F2EC]"
                        />
                      )}
                      {active && showLabels && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 bottom-2 left-0 z-10 w-[3px] rounded-r-[2px] bg-[#FF4D00]"
                        />
                      )}
                      <span className="relative z-10 flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105",
                            active
                              ? "text-[#C9F230] dark:text-[#FF4D00]"
                              : "text-[#6E6A62] group-hover:text-[#111111] dark:text-[#8A857B] dark:group-hover:text-[#F5F2EC]",
                          )}
                        />
                        {showLabels && <span className="truncate">{t(item.labelKey)}</span>}
                      </span>
                      {item.badge !== undefined && showLabels && (
                        <span
                          className={cn(
                            "relative z-10 inline-flex min-w-[20px] items-center justify-center rounded-[3px] px-1.5 py-0.5 font-code text-[11px] font-bold tabular-nums",
                            active
                              ? "bg-[#C9F230] text-[#111111]"
                              : "bg-[#FF4D00] text-[#111111]",
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                      {item.badge !== undefined && !showLabels && (
                        <span
                          aria-label={`${item.badge} waiting`}
                          className="absolute top-1.5 right-1.5 z-10 h-2 w-2 rounded-full bg-[#FF4D00]"
                        />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Profile & Account Section */}
        <div className="border-t border-[#DDD6C9] p-3 dark:border-[#2A2A26]">
          {showLabels ? (
            <div className="space-y-2.5">
              <div className="rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] px-3 py-2 text-[11.5px] leading-relaxed text-[#45423C] dark:border-[#2A2A26] dark:bg-[#181816] dark:text-[#B8B3A8]">
                {t("trustLine")}
              </div>
              <div className="flex items-center justify-between gap-2 px-1 pt-0.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-[#111111] font-code text-[11px] font-bold text-[#C9F230] dark:bg-[#F5F2EC] dark:text-[#111111]">
                    WD
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                      Wholesaler Desk
                    </p>
                    <p className="truncate text-[11px] text-[#6E6A62] dark:text-[#8A857B]">
                      Human approval lock
                    </p>
                  </div>
                </div>
                <Link
                  href="/"
                  title="Landing page"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border border-[#DDD6C9] text-[#6E6A62] transition-colors hover:border-[#111111] hover:text-[#111111] dark:border-[#2A2A26] dark:hover:text-[#F5F2EC]"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2" title="Wholesaler Desk · Human approval required">
              <div className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#111111] font-code text-[11px] font-bold text-[#C9F230] dark:bg-[#F5F2EC] dark:text-[#111111]">
                WD
              </div>
            </div>
          )}
        </div>
      </>
    );
  };

  return (
    <div className="flex min-h-screen bg-[#F5F2EC] text-[#111111] dark:bg-[#0B0B0A] dark:text-[#F5F2EC]">
      {/* Desktop Architectural Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[#DDD6C9] bg-white transition-[width] duration-200 ease-out lg:flex dark:border-[#2A2A26] dark:bg-[#111110]",
          collapsed ? "w-[72px]" : "w-[254px]",
        )}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Collapsible Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduced ? undefined : { opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-[#111111]/45 backdrop-blur-[2px]"
            />
            <motion.aside
              aria-label="Mobile navigation drawer"
              initial={reduced ? false : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={reduced ? undefined : { x: "-100%" }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex h-full w-[272px] flex-col border-r border-[#111111] bg-white shadow-2xl dark:border-[#2A2A26] dark:bg-[#111110]"
            >
              {renderSidebarBody(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        {/* Crisp Editorial Top Header */}
        <header className="sticky top-0 z-30 border-b border-[#DDD6C9] bg-[#F5F2EC]/94 px-4 backdrop-blur-md lg:px-8 dark:border-[#2A2A26] dark:bg-[#0B0B0A]/94">
          <div className="flex min-h-[68px] flex-wrap items-center justify-between gap-3 py-2">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] border border-[#DDD6C9] bg-white text-[#111111] hover:border-[#111111] lg:hidden dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC]"
              >
                <Menu className="h-4 w-4" />
              </button>
              <Link
                href="/"
                aria-label="OrderSathhi Home"
                className="shrink-0 rounded-[5px] lg:hidden focus-visible:outline-2 focus-visible:outline-[#FF4D00]"
              >
                <OrderSathhiLogo variant="icon" size="sm" />
              </Link>
              <div className="min-w-0">
                <h1 className="font-display truncate text-[19px] font-bold leading-tight tracking-[-0.025em] text-[#111111] sm:text-[21px] dark:text-[#F5F2EC]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="hidden truncate text-[12.5px] text-[#6E6A62] md:block dark:text-[#8A857B]">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <form onSubmit={handleSearchSubmit} className="relative hidden lg:block">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#6E6A62]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("searchPlaceholder")}
                  aria-label="Search orders"
                  className="h-9 w-44 rounded-[5px] border border-[#DDD6C9] bg-white py-1.5 pr-3 pl-8.5 text-[13px] text-[#111111] placeholder:text-[#6E6A62] transition-colors focus:border-[#111111] focus:outline-none xl:w-56 dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC] dark:focus:border-[#FF5A1F]"
                />
              </form>
              <Link
                href="/orders"
                aria-label="Search orders"
                className="flex h-9 w-9 items-center justify-center rounded-[5px] border border-[#DDD6C9] bg-white text-[#45423C] transition-colors hover:border-[#111111] hover:text-[#111111] lg:hidden dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#B8B3A8]"
              >
                <Search className="h-4 w-4" />
              </Link>

              {/* Language Switcher */}
              <div
                role="group"
                aria-label="Switch interface language"
                className="flex h-9 items-center rounded-[5px] border border-[#DDD6C9] bg-white p-0.5 dark:border-[#2A2A26] dark:bg-[#141413]"
              >
                {(
                  [
                    { code: "en", label: "EN" },
                    { code: "bn", label: "বাংলা" },
                    { code: "hi", label: "हिन्दी" },
                  ] as Array<{ code: UiLang; label: string }>
                ).map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLang(item.code)}
                    className={cn(
                      "h-7 rounded-[3px] px-2 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#FF4D00]",
                      lang === item.code
                        ? "bg-[#111111] text-[#C9F230] dark:bg-[#FF5A1F] dark:text-[#111111]"
                        : "text-[#45423C] hover:text-[#111111] dark:text-[#8A857B] dark:hover:text-[#F5F2EC]",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Pending Approval Shortcut */}
              {pendingCount > 0 && pathname !== "/approvals" && (
                <Link
                  href="/approvals"
                  className="hidden h-9 items-center gap-1.5 rounded-[5px] border border-[#FF4D00] bg-[#FF4D00] px-2.5 text-[12.5px] font-semibold text-[#111111] transition-colors hover:bg-[#E04300] sm:inline-flex"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span className="tabular-nums">{pendingCount} pending</span>
                </Link>
              )}

              {/* Notification Popover */}
              <div ref={notifPopoverRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifPopoverOpen((o) => !o);
                    setStatusPopoverOpen(false);
                  }}
                  aria-expanded={notifPopoverOpen}
                  aria-label="Open notifications"
                  className="relative flex h-9 w-9 items-center justify-center rounded-[5px] border border-[#DDD6C9] bg-white text-[#45423C] transition-colors hover:border-[#111111] hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-[#FF4D00] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#B8B3A8] dark:hover:border-[#F5F2EC]/50"
                >
                  <Bell className="h-4 w-4" />
                  {alertTotal > 0 && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#FF4D00]" />
                  )}
                </button>

                <AnimatePresence>
                  {notifPopoverOpen && (
                    <motion.div
                      initial={reduced ? false : { opacity: 0, y: 4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduced ? undefined : { opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-[6px] border border-[#111111] bg-white p-4 text-sm [box-shadow:var(--shadow-elevated)] dark:border-[#3F3E39] dark:bg-[#141413]"
                    >
                      <div className="flex items-center justify-between border-b border-[#DDD6C9] pb-2.5 dark:border-[#2A2A26]">
                        <span className="font-display font-semibold text-[#111111] dark:text-[#F5F2EC]">
                          Action Center
                        </span>
                        <button
                          type="button"
                          onClick={() => setNotifPopoverOpen(false)}
                          aria-label="Close notifications"
                          className="rounded-[4px] p-1 text-[#6E6A62] hover:bg-[#FAF8F4]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-3 space-y-2 text-[13px]">
                        <Link
                          href="/approvals"
                          onClick={() => setNotifPopoverOpen(false)}
                          className="flex items-center justify-between rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] px-3 py-2 transition-colors hover:border-[#111111] dark:border-[#2A2A26] dark:bg-[#0B0B0A]"
                        >
                          <span className="text-[#45423C] dark:text-[#B8B3A8]">Pending approvals</span>
                          <span className="font-semibold tabular-nums text-[#FF4D00]">
                            {pendingCount}
                          </span>
                        </Link>
                        <Link
                          href="/orders?status=NEEDS_CLARIFICATION"
                          onClick={() => setNotifPopoverOpen(false)}
                          className="flex items-center justify-between rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] px-3 py-2 transition-colors hover:border-[#111111] dark:border-[#2A2A26] dark:bg-[#0B0B0A]"
                        >
                          <span className="text-[#45423C] dark:text-[#B8B3A8]">Awaiting clarification</span>
                          <span className="font-semibold tabular-nums text-[#A65B00] dark:text-[#FBBF24]">
                            {clarifyCount}
                          </span>
                        </Link>
                        <Link
                          href="/catalogue"
                          onClick={() => setNotifPopoverOpen(false)}
                          className="flex items-center justify-between rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] px-3 py-2 transition-colors hover:border-[#111111] dark:border-[#2A2A26] dark:bg-[#0B0B0A]"
                        >
                          <span className="text-[#45423C] dark:text-[#B8B3A8]">Low stock SKUs</span>
                          <span className="font-semibold tabular-nums text-[#C92A2A] dark:text-[#F87171]">
                            {runtimeStats?.low_stock_alerts.length ?? 0}
                          </span>
                        </Link>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* System Health Popover Trigger */}
              <div ref={statusPopoverRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setStatusPopoverOpen((o) => !o);
                    setNotifPopoverOpen(false);
                  }}
                  aria-expanded={statusPopoverOpen}
                  aria-label="Inspect system health and AI status"
                  className={cn(
                    "flex h-9 items-center gap-1.5 rounded-[5px] border px-2.5 font-code text-[11.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#FF4D00]",
                    backendOk && !connectionError
                      ? "border-[#111111] bg-[#111111] text-[#C9F230] dark:border-[#3F3E39]"
                      : "border-[#C92A2A] bg-[#FDECEC] text-[#A82020] dark:bg-[#2B1314] dark:text-[#FCA5A5]",
                  )}
                >
                  <Radio className={cn("h-3.5 w-3.5", connected ? "animate-pulse" : "")} />
                  <span className="hidden md:inline">
                    {backendOk && !connectionError ? t("systemHealthy") : t("systemOffline")}
                  </span>
                </button>

                <AnimatePresence>
                  {statusPopoverOpen && (
                    <motion.div
                      initial={reduced ? false : { opacity: 0, y: 4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduced ? undefined : { opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-[6px] border border-[#111111] bg-white p-4 text-sm [box-shadow:var(--shadow-elevated)] dark:border-[#3F3E39] dark:bg-[#141413]"
                    >
                      <div className="flex items-center justify-between border-b border-[#DDD6C9] pb-2.5 dark:border-[#2A2A26]">
                        <span className="font-display font-semibold text-[#111111] dark:text-[#F5F2EC]">
                          System & AI Status
                        </span>
                        <button
                          type="button"
                          onClick={() => setStatusPopoverOpen(false)}
                          aria-label="Close status popover"
                          className="rounded-[4px] p-1 text-[#6E6A62] hover:bg-[#FAF8F4]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-3 space-y-2.5 text-[13px]">
                        <div className="flex items-center justify-between">
                          <span className="text-[#6E6A62] dark:text-[#8A857B]">Live updates</span>
                          <span className="font-medium text-[#111111] dark:text-[#F5F2EC]">
                            {connected ? "Connected (real-time)" : "Polling every 15s"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#6E6A62] dark:text-[#8A857B]">AI message reader</span>
                          <span className="inline-flex items-center gap-1 font-medium text-[#C93800] dark:text-[#FF8A5C]">
                            <Sparkles className="h-3.5 w-3.5" />
                            {caps?.gemini_configured ? "AI active" : "Backup rules"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#6E6A62] dark:text-[#8A857B]">Smart SKU matcher</span>
                          <span className="inline-flex items-center gap-1 font-medium text-[#127A48] dark:text-[#6EE7B7]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {caps?.sie_configured ? "AI-ready (SIE)" : "Backup word matcher"}
                          </span>
                        </div>
                        <p className="border-t border-[#DDD6C9] pt-2 text-[12px] text-[#6E6A62] dark:border-[#2A2A26] dark:text-[#8A857B]">
                          {caps?.synthetic_seed_notice || "Demo wholesaler ledger loaded cleanly."}
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={() => setIsDark(!isDark)}
                aria-label="Toggle light or dark theme"
                className="flex h-9 w-9 items-center justify-center rounded-[5px] border border-[#DDD6C9] bg-white text-[#45423C] transition-colors hover:border-[#111111] hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-[#FF4D00] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#B8B3A8]"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {/* Help / Tour Button */}
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                aria-label="Replay 1-minute guided tour"
                className="flex h-9 items-center gap-1.5 rounded-[5px] border border-[#DDD6C9] bg-white px-2.5 text-[12.5px] font-medium text-[#111111] transition-colors hover:border-[#111111] focus-visible:outline-2 focus-visible:outline-[#FF4D00] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC]"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#FF4D00]" />
                <span className="hidden sm:inline">{t("helpLabel")}</span>
              </button>

              {actions}
            </div>
          </div>

          <AnimatePresence>
            {liveNotice && (
              <motion.div
                initial={reduced ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0, y: -4 }}
                className="mb-2 inline-flex items-center gap-1.5 rounded-[4px] border border-[#111111] bg-[#111111] px-2.5 py-0.5 font-code text-[11.5px] font-medium text-[#C9F230]"
              >
                <CheckCircle2 className="h-3 w-3" />
                {liveNotice}
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6 lg:px-8 lg:py-7">
          {connectionError && (
            <div
              role="alert"
              className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#C92A2A]/35 bg-[#FDECEC] px-4 py-3 text-[13px] text-[#A82020] dark:border-[#F87171]/30 dark:bg-[#2B1314] dark:text-[#FCA5A5]"
            >
              <div className="flex items-start gap-2.5 sm:items-center">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" />
                <span>{connectionError}</span>
              </div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#C92A2A]/30 bg-white px-3 text-xs font-semibold text-[#A82020] transition-colors hover:bg-[#FDECEC] dark:border-[#F87171]/30 dark:bg-[#141413] dark:text-[#FCA5A5]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reconnect
              </button>
            </div>
          )}
          <PageTransition>{children}</PageTransition>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed right-0 bottom-0 left-0 z-40 flex items-center justify-around border-t border-[#DDD6C9] bg-white/95 px-2 py-1.5 backdrop-blur-sm lg:hidden dark:border-[#2A2A26] dark:bg-[#111110]/95"
      >
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active =
            pathname === tab.href ||
            (tab.href !== "/dashboard" && pathname.startsWith(tab.href));
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "relative flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[5px] px-2 py-1 text-[11px] font-medium transition-colors",
                active
                  ? "text-[#FF4D00] font-semibold"
                  : "text-[#6E6A62] dark:text-[#8A857B]",
              )}
            >
              <div className="relative">
                <Icon className="h-4 w-4" />
                {tab.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF4D00] px-1 text-[10px] font-bold text-[#111111]">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="truncate">{tab.label}</span>
            </Link>
          );
        })}
      </nav>

      <ProductTour open={tourOpen} onClose={() => setTourOpen(false)} />
    </div>
  );
}
