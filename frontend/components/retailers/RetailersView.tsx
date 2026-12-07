"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  ShoppingBag,
  User,
} from "lucide-react";
import { EmptyState } from "@/components/guidance/EmptyState";
import { PageHintBanner } from "@/components/guidance/PageHintBanner";
import { AppShell } from "@/components/shared/AppShell";
import { AnimatedNumber, StaggerItem, StaggerList } from "@/components/ui/motion";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  SkeletonCard,
  TooltipInfo,
  buttonClasses,
} from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useUiI18n } from "@/lib/i18n";
import {
  TECHNICAL_TOOLTIPS,
  getLanguageChip,
  getStatusLabel,
} from "@/lib/labels";
import { cn, formatINR, formatOrderTotal, formatRelativeTime } from "@/lib/utils";
import type { RetailerDetail } from "@/types";

function CreditUsageRing({ usedPct }: { usedPct: number }) {
  const clamped = Math.max(0, Math.min(100, usedPct));
  const r = 22;
  const c = 2 * Math.PI * r;
  const dash = (clamped / 100) * c;
  const color = clamped >= 85 ? "#E45B66" : clamped >= 60 ? "#E5A33D" : "#16A36A";

  return (
    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
      <svg className="h-14 w-14 -rotate-90" viewBox="0 0 54 54" aria-hidden="true">
        <circle
          cx="27"
          cy="27"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          className="text-[#E9EAF0] dark:text-[#272B3D]"
        />
        <circle
          cx="27"
          cy="27"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
        />
      </svg>
      <span className="font-code absolute text-[11px] font-bold text-[#171923] dark:text-[#F1F2F7]">
        {Math.round(clamped)}%
      </span>
    </div>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SH";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function RetailersView() {
  const { t } = useUiI18n();
  const [retailerDetails, setRetailerDetails] = useState<RetailerDetail[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "NEAR_LIMIT">("ALL");
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const list = await api.listRetailers();
      const details = await Promise.all(list.map((r) => api.getRetailer(r.id)));
      setRetailerDetails(details);
      setSelectedId((prev) => {
        if (prev && details.some((d) => d.id === prev)) return prev;
        return details[0]?.id ?? null;
      });
      setConnectionError(null);
    } catch (err) {
      setConnectionError(err instanceof Error ? err.message : "Could not load retailers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await api.listRetailers();
        const details = await Promise.all(list.map((r) => api.getRetailer(r.id)));
        if (!cancelled) {
          setRetailerDetails(details);
          setSelectedId((prev) => {
            if (prev && details.some((d) => d.id === prev)) return prev;
            return details[0]?.id ?? null;
          });
          setConnectionError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setConnectionError(err instanceof Error ? err.message : "Could not load retailers");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const metrics = useMemo(() => {
    const total = retailerDetails.length;
    const active = retailerDetails.filter(
      (r) => String(r.account_status).toUpperCase() === "ACTIVE",
    ).length;
    const nearLimit = retailerDetails.filter((r) => {
      const limit = r.credit_limit || 1;
      return (r.outstanding_amount / limit) * 100 >= 80;
    }).length;
    const totalBalance = retailerDetails.reduce(
      (sum, r) => sum + (r.outstanding_amount || 0),
      0,
    );
    return { total, active, nearLimit, totalBalance };
  }, [retailerDetails]);

  const filteredRetailers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return retailerDetails.filter((r) => {
      if (statusFilter === "ACTIVE" && String(r.account_status).toUpperCase() !== "ACTIVE") {
        return false;
      }
      if (statusFilter === "NEAR_LIMIT") {
        const usedPct = (r.outstanding_amount / (r.credit_limit || 1)) * 100;
        if (usedPct < 80) return false;
      }
      if (!q) return true;
      return (
        r.shop_name.toLowerCase().includes(q) ||
        (r.name || "").toLowerCase().includes(q) ||
        (r.city || "").toLowerCase().includes(q) ||
        (r.phone || "").toLowerCase().includes(q) ||
        (r.gstin || "").toLowerCase().includes(q)
      );
    });
  }, [retailerDetails, search, statusFilter]);

  const selectedDetail = useMemo(() => {
    return (
      filteredRetailers.find((r) => r.id === selectedId) ||
      retailerDetails.find((r) => r.id === selectedId) ||
      filteredRetailers[0] ||
      null
    );
  }, [retailerDetails, filteredRetailers, selectedId]);

  const selectedUsedPct = selectedDetail
    ? Math.min(
        100,
        (selectedDetail.outstanding_amount / (selectedDetail.credit_limit || 1)) * 100,
      )
    : 0;

  return (
    <AppShell
      title={t("navRetailers")}
      subtitle="Monitor retail partners, credit exposure, preferred languages, and order history"
      connectionError={connectionError}
      onWsEvent={() => void loadAll()}
      actions={
        <Button variant="outline" size="sm" onClick={() => void loadAll()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      }
    >
      <PageHintBanner
        pageKey="retailers"
        hint="Every shopkeeper has a credit ceiling. If a new chat order pushes them past their available limit, OrderSaathi automatically holds the order in Approval Centre for your review."
      />

      {/* Compact Directory Summary */}
      {!loading && retailerDetails.length > 0 && (
        <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-[12.5px] font-medium text-[#737789] dark:text-[#8B90A3]">
                Connected shops
              </p>
              <p className="font-display mt-1.5 text-[26px] leading-none font-semibold tabular-nums text-[#171923] dark:text-[#F1F2F7]">
                <AnimatedNumber value={metrics.total} />
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[12.5px] font-medium text-[#737789] dark:text-[#8B90A3]">
                Active accounts
              </p>
              <p className="font-display mt-1.5 text-[26px] leading-none font-semibold tabular-nums text-[#16A36A] dark:text-[#6EE7B7]">
                <AnimatedNumber value={metrics.active} />
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[12.5px] font-medium text-[#737789] dark:text-[#8B90A3]">
                Near credit limit (80%+)
              </p>
              <p
                className={cn(
                  "font-display mt-1.5 text-[26px] leading-none font-semibold tabular-nums",
                  metrics.nearLimit > 0
                    ? "text-[#9C6610] dark:text-[#FCD34D]"
                    : "text-[#171923] dark:text-[#F1F2F7]",
                )}
              >
                <AnimatedNumber value={metrics.nearLimit} />
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[12.5px] font-medium text-[#737789] dark:text-[#8B90A3]">
                Total credit in use
              </p>
              <p className="font-display mt-1.5 text-[26px] leading-none font-semibold tabular-nums text-[#171923] dark:text-[#F1F2F7]">
                {formatINR(metrics.totalBalance)}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute top-3 left-3 h-3.5 w-3.5 text-[#737789]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search shop, owner, city, GSTIN, or phone..."
            className="pl-9 text-[13px]"
            aria-label="Search retailers"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "ALL", label: "All shops" },
              { key: "ACTIVE", label: "Active" },
              { key: "NEAR_LIMIT", label: "Near limit" },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                statusFilter === f.key
                  ? "border-[#625BDB] bg-[#625BDB] text-white dark:border-[#837AF4] dark:bg-[#837AF4]"
                  : "border-[#E9EAF0] bg-white text-[#52576A] hover:bg-[#F5F6FA] hover:text-[#171923] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#B6BAC9]",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <div className="lg:col-span-5">
            <SkeletonCard />
          </div>
        </div>
      ) : filteredRetailers.length === 0 ? (
        <EmptyState
          title="No matching shops found"
          description="Adjust your search or status filter to see registered retail partners."
          actionLabel={search || statusFilter !== "ALL" ? "Reset filters" : undefined}
          onAction={
            search || statusFilter !== "ALL"
              ? () => {
                  setSearch("");
                  setStatusFilter("ALL");
                }
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Retailer Directory Cards */}
          <StaggerList className="space-y-3.5 lg:col-span-7">
            {filteredRetailers.map((r, idx) => {
              const langChip = getLanguageChip(r.preferred_language);
              const accountStatus = getStatusLabel(r.account_status);
              const usedPct =
                r.credit_limit > 0 ? (r.outstanding_amount / r.credit_limit) * 100 : 0;
              const isSelected = selectedDetail?.id === r.id;
              const lastOrder = r.orders?.[0];

              return (
                <StaggerItem key={r.id} index={idx}>
                  <Card
                    className={cn(
                      "transition-all",
                      isSelected
                        ? "border-[#625BDB] ring-2 ring-[#625BDB]/12 dark:border-[#837AF4] dark:ring-[#837AF4]/20"
                        : "hover:border-[#D7DAE5] dark:hover:border-[#353B52]",
                    )}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedId(r.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(r.id);
                        }
                      }}
                      className="cursor-pointer p-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#625BDB]"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 flex-1 items-start gap-3.5">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F0EFFF] font-display text-sm font-bold text-[#625BDB] dark:bg-[#232145] dark:text-[#A29BFA]">
                            {getInitials(r.shop_name)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-[15.5px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                                {r.shop_name}
                              </h3>
                              <Badge variant="neutral">{langChip.short}</Badge>
                              <Badge variant={accountStatus.tone} dot>
                                {accountStatus.label}
                              </Badge>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12.5px] text-[#52576A] dark:text-[#B6BAC9]">
                              <span className="inline-flex items-center gap-1">
                                <User className="h-3.5 w-3.5 text-[#737789]" />
                                {r.name}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-[#737789]" />
                                {r.city}
                              </span>
                              <span className="font-code inline-flex items-center gap-1 text-[12px]">
                                <Phone className="h-3.5 w-3.5 text-[#737789]" />
                                {r.phone}
                              </span>
                            </div>
                            {r.gstin && (
                              <p className="font-code mt-1 text-[11.5px] text-[#737789] dark:text-[#8B90A3]">
                                GSTIN: {r.gstin}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <CreditUsageRing usedPct={usedPct} />
                          <div>
                            <div className="flex items-center gap-1 text-[11.5px] text-[#737789] dark:text-[#8B90A3]">
                              <span>Available credit</span>
                              <TooltipInfo
                                text={TECHNICAL_TOOLTIPS.creditLimit}
                                label="Credit limit info"
                              />
                            </div>
                            <p className="font-display text-base font-semibold tabular-nums text-[#171923] dark:text-[#F1F2F7]">
                              {formatINR(r.available_credit)}
                            </p>
                            <p className="text-[11.5px] tabular-nums text-[#737789] dark:text-[#8B90A3]">
                              of {formatINR(r.credit_limit)} limit
                            </p>
                          </div>
                        </div>
                      </div>

                      <div
                        className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E9EAF0] pt-3 dark:border-[#272B3D]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="text-[12.5px] text-[#52576A] dark:text-[#B6BAC9]">
                          {lastOrder ? (
                            <span>
                              Last order:{" "}
                              <Link
                                href={`/orders/${lastOrder.order_id}`}
                                className="font-code font-semibold text-[#625BDB] hover:underline dark:text-[#A29BFA]"
                              >
                                {lastOrder.order_id}
                              </Link>{" "}
                              ({formatOrderTotal(lastOrder.total_amount, lastOrder.status).text})
                            </span>
                          ) : (
                            <span>No orders placed yet</span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedId(r.id)}
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            History ({r.orders.length})
                          </Button>
                          <Link
                            href={`/inbox?retailer=${encodeURIComponent(r.id)}`}
                            className={buttonClasses({ variant: "primary", size: "sm" })}
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            {t("openChat")}
                          </Link>
                        </div>
                      </div>
                    </div>
                  </Card>
                </StaggerItem>
              );
            })}
          </StaggerList>

          {/* Right: Sticky Shop Credit & Order History Panel */}
          <div className="lg:col-span-5">
            {selectedDetail && (
              <Card className="lg:sticky lg:top-20">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#737789] dark:text-[#8B90A3]">
                        Shop ledger & order history
                      </p>
                      <CardTitle className="mt-0.5 text-[17px]">
                        {selectedDetail.shop_name}
                      </CardTitle>
                      <CardDescription>
                        {selectedDetail.name} · {selectedDetail.city} ·{" "}
                        {getLanguageChip(selectedDetail.preferred_language).full}
                      </CardDescription>
                    </div>
                    <Link
                      href={`/inbox?retailer=${encodeURIComponent(selectedDetail.id)}`}
                      className={buttonClasses({ variant: "outline", size: "sm" })}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Inbox
                    </Link>
                  </div>

                  {/* Credit breakdown bar */}
                  <div className="mt-4 rounded-xl border border-[#E9EAF0] bg-[#F7F8FC] p-3.5 dark:border-[#272B3D] dark:bg-[#0F111A]">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="text-[#52576A] dark:text-[#B6BAC9]">
                        Balance used:{" "}
                        <strong className="font-semibold tabular-nums text-[#171923] dark:text-[#F1F2F7]">
                          {formatINR(selectedDetail.outstanding_amount)}
                        </strong>
                      </span>
                      <span className="text-[#737789] tabular-nums dark:text-[#8B90A3]">
                        Limit {formatINR(selectedDetail.credit_limit)}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E9EAF0] dark:bg-[#272B3D]">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          selectedUsedPct >= 85
                            ? "bg-[#E45B66]"
                            : selectedUsedPct >= 60
                              ? "bg-[#E5A33D]"
                              : "bg-[#16A36A]",
                        )}
                        style={{ width: `${selectedUsedPct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11.5px] text-[#737789] dark:text-[#8B90A3]">
                      <span>Available credit: {formatINR(selectedDetail.available_credit)}</span>
                      {selectedDetail.gstin && (
                        <span className="font-code">{selectedDetail.gstin}</span>
                      )}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#737789] dark:text-[#8B90A3]">
                      Order history ({selectedDetail.orders.length})
                    </h4>
                    <Link
                      href={`/orders?search=${encodeURIComponent(selectedDetail.shop_name)}`}
                      className="text-[12px] font-medium text-[#625BDB] hover:underline dark:text-[#A29BFA]"
                    >
                      Filter in Orders
                    </Link>
                  </div>

                  {selectedDetail.orders.length === 0 ? (
                    <p className="rounded-xl border border-[#E9EAF0] bg-[#F7F8FC] px-4 py-6 text-center text-[13px] text-[#737789] dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#8B90A3]">
                      This shop has not placed any orders yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedDetail.orders.map((ord) => {
                        const st = getStatusLabel(ord.status);
                        const totalDisplay = formatOrderTotal(ord.total_amount, ord.status);
                        return (
                          <Link
                            key={ord.order_id}
                            href={`/orders/${ord.order_id}`}
                            className="group flex items-center justify-between gap-2 rounded-xl border border-[#E9EAF0] bg-[#F7F8FC]/75 px-3.5 py-2.5 transition-colors hover:border-[#625BDB]/40 hover:bg-white dark:border-[#272B3D] dark:bg-[#0F111A] dark:hover:bg-[#1E2232]"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-code text-[12.5px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                                  {ord.order_id}
                                </span>
                                <Badge variant={st.tone} dot>
                                  {st.label}
                                </Badge>
                              </div>
                              <p className="mt-1 text-[11.5px] text-[#737789] dark:text-[#8B90A3]">
                                {formatRelativeTime(ord.created_at)}
                                {ord.delivery_date ? ` · Delivery ${ord.delivery_date}` : ""}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span
                                className={cn(
                                  "text-[13px] font-semibold tabular-nums",
                                  totalDisplay.isPending
                                    ? "text-[#9C6610] dark:text-[#FCD34D]"
                                    : "text-[#171923] dark:text-[#F1F2F7]",
                                )}
                              >
                                {totalDisplay.text}
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 text-[#737789] transition-transform group-hover:translate-x-0.5" />
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
