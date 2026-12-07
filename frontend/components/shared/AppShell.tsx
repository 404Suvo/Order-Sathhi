"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Activity,
  AlertTriangle,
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

function BrandMark() {
  return (
    <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#625BDB] text-white shadow-2xs dark:bg-[#6D66E8]">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 7.5C5 6.12 6.12 5 7.5 5H14.5C15.88 5 17 6.12 17 7.5V10"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M5 12V16.5C5 17.88 6.12 19 7.5 19H15.5C16.88 19 18 17.88 18 16.5V14"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M9 12.2L11.3 14.5L16.5 9.2"
          stroke="#FFFFFF"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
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

  const navGroups: Array<{ groupLabel: string; items: NavItem[] }> = [
    {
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
      groupLabel: t("navGroupSetup"),
      items: [
        { href: "/catalogue", labelKey: "navCatalogue", tourId: "nav-catalogue", icon: Package },
        { href: "/retailers", labelKey: "navRetailers", tourId: "nav-retailers", icon: Users },
      ],
    },
    {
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
            "flex h-[60px] items-center border-b border-[#E9EAF0] px-3.5 dark:border-[#272B3D]",
            showLabels ? "justify-between" : "justify-center",
          )}
        >
          <Link
            href="/dashboard"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-[#625BDB]"
          >
            <BrandMark />
            {showLabels && (
              <div className="min-w-0">
                <p className="font-display truncate text-[15px] font-bold tracking-[-0.02em] text-[#171923] dark:text-[#F1F2F7]">
                  OrderSaathi
                </p>
                <p className="truncate text-[11px] font-medium text-[#737789] dark:text-[#8B90A3]">
                  {t("brandSubtitle")}
                </p>
              </div>
            )}
          </Link>

          {isMobile ? (
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#737789] hover:bg-[#F5F6FA] hover:text-[#171923] dark:hover:bg-[#1E2232]"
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
                className="hidden h-8 w-8 items-center justify-center rounded-lg text-[#737789] transition-colors hover:bg-[#F5F6FA] hover:text-[#171923] lg:inline-flex dark:text-[#8B90A3] dark:hover:bg-[#1E2232]"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {/* Expand button when collapsed on desktop */}
        {!isMobile && !showLabels && (
          <div className="flex justify-center border-b border-[#E9EAF0] py-2 dark:border-[#272B3D]">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#737789] transition-colors hover:bg-[#F5F6FA] hover:text-[#171923] dark:text-[#8B90A3] dark:hover:bg-[#1E2232]"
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
                groupIdx > 0 && "border-t border-[#E9EAF0] pt-4 dark:border-[#272B3D]",
              )}
            >
              {showLabels && (
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-[#737789] dark:text-[#8B90A3]">
                  {group.groupLabel}
                </p>
              )}
              <div className="space-y-0.5">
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
                        "group relative flex min-h-[36px] items-center rounded-lg px-2.5 py-2 text-[13.5px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#625BDB]",
                        showLabels ? "justify-between gap-2.5" : "justify-center",
                        active
                          ? "font-semibold text-[#625BDB] dark:text-[#A29BFA]"
                          : "font-medium text-[#52576A] hover:bg-[#F5F6FA] hover:text-[#171923] dark:text-[#8B90A3] dark:hover:bg-[#1E2232] dark:hover:text-[#F1F2F7]",
                      )}
                    >
                      {active && (
                        <motion.span
                          initial={false}
                          layoutId={isMobile ? "sidebar-active-pill-mobile" : "sidebar-active-pill"}
                          transition={{ type: "spring", stiffness: 460, damping: 36 }}
                          className="absolute inset-0 rounded-lg border border-[#625BDB]/15 bg-[#F0EFFF] dark:border-[#837AF4]/25 dark:bg-[#232145]"
                        />
                      )}
                      {active && showLabels && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 bottom-2 left-0 z-10 w-[2.5px] rounded-r-full bg-[#625BDB] dark:bg-[#837AF4]"
                        />
                      )}
                      <span className="relative z-10 flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105",
                            active
                              ? "text-[#625BDB] dark:text-[#A29BFA]"
                              : "text-[#737789] group-hover:text-[#171923] dark:text-[#8B90A3] dark:group-hover:text-[#F1F2F7]",
                          )}
                        />
                        {showLabels && <span className="truncate">{t(item.labelKey)}</span>}
                      </span>
                      {item.badge !== undefined && showLabels && (
                        <span className="relative z-10 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#625BDB] px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                          {item.badge}
                        </span>
                      )}
                      {item.badge !== undefined && !showLabels && (
                        <span
                          aria-label={`${item.badge} waiting`}
                          className="absolute top-1.5 right-1.5 z-10 h-2 w-2 rounded-full bg-[#625BDB]"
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
        <div className="border-t border-[#E9EAF0] p-3 dark:border-[#272B3D]">
          {showLabels ? (
            <div className="space-y-2.5">
              <div className="rounded-lg border border-[#E9EAF0] bg-[#F5F6FA] px-3 py-2 text-[11.5px] leading-relaxed text-[#52576A] dark:border-[#272B3D] dark:bg-[#1E2232] dark:text-[#B6BAC9]">
                {t("trustLine")}
              </div>
              <div className="flex items-center gap-2.5 px-1 pt-0.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F0EFFF] text-[11px] font-bold text-[#625BDB] dark:bg-[#232145] dark:text-[#A29BFA]">
                  WD
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                    Wholesaler Desk
                  </p>
                  <p className="truncate text-[11px] text-[#737789] dark:text-[#8B90A3]">
                    Human approval required
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex justify-center" title="Wholesaler Desk · Human approval required">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F0EFFF] text-[11px] font-bold text-[#625BDB] dark:bg-[#232145] dark:text-[#A29BFA]">
                WD
              </div>
            </div>
          )}
        </div>
      </>
    );
  };

  return (
    <div className="flex min-h-screen bg-[#F7F8FC] text-[#171923] dark:bg-[#0F111A] dark:text-[#F1F2F7]">
      {/* Desktop Clean White Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[#E9EAF0] bg-white transition-[width] duration-200 ease-out lg:flex dark:border-[#272B3D] dark:bg-[#131622]",
          collapsed ? "w-[72px]" : "w-[248px]",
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
              className="fixed inset-0 bg-[#171923]/35 backdrop-blur-[2px]"
            />
            <motion.aside
              aria-label="Mobile navigation drawer"
              initial={reduced ? false : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={reduced ? undefined : { x: "-100%" }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="relative z-10 flex h-full w-[264px] flex-col border-r border-[#E9EAF0] bg-white shadow-xl dark:border-[#272B3D] dark:bg-[#131622]"
            >
              {renderSidebarBody(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        {/* Compact Fintech Top Header */}
        <header className="sticky top-0 z-30 border-b border-[#E9EAF0] bg-white/95 px-4 backdrop-blur-sm lg:px-7 dark:border-[#272B3D] dark:bg-[#161925]/95">
          <div className="flex min-h-[60px] flex-wrap items-center justify-between gap-3 py-2">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E9EAF0] text-[#171923] hover:bg-[#F5F6FA] lg:hidden dark:border-[#272B3D] dark:text-[#F1F2F7]"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display truncate text-[18px] font-semibold leading-tight tracking-[-0.02em] text-[#171923] sm:text-[19px] dark:text-[#F1F2F7]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="hidden truncate text-[12.5px] text-[#737789] md:block dark:text-[#8B90A3]">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <form onSubmit={handleSearchSubmit} className="relative hidden lg:block">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#737789]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("searchPlaceholder")}
                  aria-label="Search orders"
                  className="h-9 w-44 rounded-lg border border-[#E9EAF0] bg-[#F5F6FA] py-1.5 pr-3 pl-8.5 text-[13px] text-[#171923] placeholder:text-[#737789] transition-colors focus:border-[#625BDB] focus:bg-white focus:outline-none xl:w-56 dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#F1F2F7] dark:focus:bg-[#161925]"
                />
              </form>
              <Link
                href="/orders"
                aria-label="Search orders"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E9EAF0] bg-white text-[#52576A] transition-colors hover:bg-[#F5F6FA] hover:text-[#171923] lg:hidden dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#B6BAC9]"
              >
                <Search className="h-4 w-4" />
              </Link>

              {/* Language Switcher */}
              <div
                role="group"
                aria-label="Switch interface language"
                className="flex h-9 items-center rounded-lg border border-[#E9EAF0] bg-[#F5F6FA] p-0.5 dark:border-[#272B3D] dark:bg-[#0F111A]"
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
                      "h-7 rounded-md px-2 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#625BDB]",
                      lang === item.code
                        ? "bg-white text-[#625BDB] shadow-2xs dark:bg-[#232145] dark:text-[#C5C1FF]"
                        : "text-[#52576A] hover:text-[#171923] dark:text-[#8B90A3] dark:hover:text-white",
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
                  className="hidden h-9 items-center gap-1.5 rounded-lg border border-[#625BDB]/20 bg-[#F0EFFF] px-2.5 text-[12.5px] font-semibold text-[#4F48C7] transition-colors hover:bg-[#E5E3FE] sm:inline-flex dark:border-[#837AF4]/30 dark:bg-[#232145] dark:text-[#C5C1FF]"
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
                  className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E9EAF0] bg-white text-[#52576A] transition-colors hover:bg-[#F5F6FA] hover:text-[#171923] focus-visible:outline-2 focus-visible:outline-[#625BDB] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#B6BAC9] dark:hover:bg-[#1E2232]"
                >
                  <Bell className="h-4 w-4" />
                  {alertTotal > 0 && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#625BDB]" />
                  )}
                </button>

                <AnimatePresence>
                  {notifPopoverOpen && (
                    <motion.div
                      initial={reduced ? false : { opacity: 0, y: 4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduced ? undefined : { opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[#E9EAF0] bg-white p-4 text-sm [box-shadow:var(--shadow-elevated)] dark:border-[#272B3D] dark:bg-[#161925]"
                    >
                      <div className="flex items-center justify-between border-b border-[#E9EAF0] pb-2.5 dark:border-[#272B3D]">
                        <span className="font-display font-semibold text-[#171923] dark:text-[#F1F2F7]">
                          Action Center
                        </span>
                        <button
                          type="button"
                          onClick={() => setNotifPopoverOpen(false)}
                          aria-label="Close notifications"
                          className="rounded-md p-1 text-[#737789] hover:bg-[#F5F6FA]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-3 space-y-2 text-[13px]">
                        <Link
                          href="/approvals"
                          onClick={() => setNotifPopoverOpen(false)}
                          className="flex items-center justify-between rounded-lg border border-[#E9EAF0] bg-[#F7F8FC] px-3 py-2 transition-colors hover:border-[#625BDB]/30 dark:border-[#272B3D] dark:bg-[#0F111A]"
                        >
                          <span className="text-[#52576A] dark:text-[#B6BAC9]">Pending approvals</span>
                          <span className="font-semibold tabular-nums text-[#625BDB] dark:text-[#A29BFA]">
                            {pendingCount}
                          </span>
                        </Link>
                        <Link
                          href="/orders?status=NEEDS_CLARIFICATION"
                          onClick={() => setNotifPopoverOpen(false)}
                          className="flex items-center justify-between rounded-lg border border-[#E9EAF0] bg-[#F7F8FC] px-3 py-2 transition-colors hover:border-[#625BDB]/30 dark:border-[#272B3D] dark:bg-[#0F111A]"
                        >
                          <span className="text-[#52576A] dark:text-[#B6BAC9]">Awaiting clarification</span>
                          <span className="font-semibold tabular-nums text-[#9C6610] dark:text-[#FCD34D]">
                            {clarifyCount}
                          </span>
                        </Link>
                        <Link
                          href="/catalogue"
                          onClick={() => setNotifPopoverOpen(false)}
                          className="flex items-center justify-between rounded-lg border border-[#E9EAF0] bg-[#F7F8FC] px-3 py-2 transition-colors hover:border-[#625BDB]/30 dark:border-[#272B3D] dark:bg-[#0F111A]"
                        >
                          <span className="text-[#52576A] dark:text-[#B6BAC9]">Low stock SKUs</span>
                          <span className="font-semibold tabular-nums text-[#B9323E] dark:text-[#FCA5A5]">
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
                    "flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#625BDB]",
                    backendOk && !connectionError
                      ? "border-[#16A36A]/25 bg-[#ECFDF5] text-[#0F7A50] dark:border-[#34D399]/30 dark:bg-[#112D22] dark:text-[#6EE7B7]"
                      : "border-[#E45B66]/25 bg-[#FEF1F2] text-[#B9323E] dark:bg-[#2F161B] dark:text-[#FCA5A5]",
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
                      className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[#E9EAF0] bg-white p-4 text-sm [box-shadow:var(--shadow-elevated)] dark:border-[#272B3D] dark:bg-[#161925]"
                    >
                      <div className="flex items-center justify-between border-b border-[#E9EAF0] pb-2.5 dark:border-[#272B3D]">
                        <span className="font-display font-semibold text-[#171923] dark:text-[#F1F2F7]">
                          System & AI Status
                        </span>
                        <button
                          type="button"
                          onClick={() => setStatusPopoverOpen(false)}
                          aria-label="Close status popover"
                          className="rounded-md p-1 text-[#737789] hover:bg-[#F5F6FA]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-3 space-y-2.5 text-[13px]">
                        <div className="flex items-center justify-between">
                          <span className="text-[#737789] dark:text-[#8B90A3]">Live updates</span>
                          <span className="font-medium text-[#171923] dark:text-[#F1F2F7]">
                            {connected ? "Connected (real-time)" : "Polling every 15s"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#737789] dark:text-[#8B90A3]">AI message reader</span>
                          <span className="inline-flex items-center gap-1 font-medium text-[#625BDB] dark:text-[#A29BFA]">
                            <Sparkles className="h-3.5 w-3.5" />
                            {caps?.gemini_configured ? "AI active" : "Backup rules"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#737789] dark:text-[#8B90A3]">Smart SKU matcher</span>
                          <span className="inline-flex items-center gap-1 font-medium text-[#16A36A] dark:text-[#6EE7B7]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {caps?.sie_configured ? "AI-ready (SIE)" : "Backup word matcher"}
                          </span>
                        </div>
                        <p className="border-t border-[#E9EAF0] pt-2 text-[12px] text-[#737789] dark:border-[#272B3D] dark:text-[#8B90A3]">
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
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E9EAF0] bg-white text-[#52576A] transition-colors hover:bg-[#F5F6FA] hover:text-[#171923] focus-visible:outline-2 focus-visible:outline-[#625BDB] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#B6BAC9] dark:hover:bg-[#1E2232]"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {/* Help / Tour Button */}
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                aria-label="Replay 1-minute guided tour"
                className="flex h-9 items-center gap-1.5 rounded-lg border border-[#E9EAF0] bg-white px-2.5 text-[12.5px] font-medium text-[#171923] transition-colors hover:bg-[#F5F6FA] focus-visible:outline-2 focus-visible:outline-[#625BDB] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#F1F2F7] dark:hover:bg-[#1E2232]"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#625BDB]" />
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
                className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#625BDB]/20 bg-[#F0EFFF] px-2.5 py-0.5 text-[12px] font-medium text-[#4F48C7] dark:bg-[#232145] dark:text-[#C5C1FF]"
              >
                <CheckCircle2 className="h-3 w-3" />
                {liveNotice}
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <main className="mx-auto w-full max-w-[1380px] flex-1 p-4 sm:p-6 lg:px-7 lg:py-6">
          {connectionError && (
            <div
              role="alert"
              className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E45B66]/25 bg-[#FEF1F2] px-4 py-3 text-[13px] text-[#B9323E] dark:border-[#F87171]/30 dark:bg-[#2F161B] dark:text-[#FCA5A5]"
            >
              <div className="flex items-start gap-2.5 sm:items-center">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" />
                <span>{connectionError}</span>
              </div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E45B66]/25 bg-white px-3 text-xs font-semibold text-[#B9323E] transition-colors hover:bg-[#FEF1F2] dark:border-[#F87171]/30 dark:bg-[#161925] dark:text-[#FCA5A5]"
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
        className="fixed right-0 bottom-0 left-0 z-40 flex items-center justify-around border-t border-[#E9EAF0] bg-white/95 px-2 py-1.5 backdrop-blur-sm lg:hidden dark:border-[#272B3D] dark:bg-[#161925]/95"
      >
        {mobileTabs.map((tab) => {
          const active = pathname === tab.href || (tab.href !== "/dashboard" && pathname.startsWith(tab.href));
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "relative flex min-h-[44px] min-w-[60px] flex-col items-center justify-center rounded-lg px-2 py-1 text-[11px] font-medium focus-visible:outline-2 focus-visible:outline-[#625BDB]",
                active ? "text-[#625BDB] dark:text-[#A29BFA]" : "text-[#737789] dark:text-[#8B90A3]",
              )}
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {tab.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#625BDB] px-1 text-[10px] font-bold text-white">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="mt-0.5 max-w-[78px] truncate">{tab.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="More pages"
          className="flex min-h-[44px] min-w-[60px] flex-col items-center justify-center rounded-lg px-2 py-1 text-[11px] font-medium text-[#737789] dark:text-[#8B90A3]"
        >
          <Menu className="h-5 w-5" />
          <span className="mt-0.5">More</span>
        </button>
      </nav>

      <ProductTour open={tourOpen} onClose={() => setTourOpen(false)} />
    </div>
  );
}
