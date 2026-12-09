"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { EmptyState } from "@/components/guidance/EmptyState";
import { PageHintBanner } from "@/components/guidance/PageHintBanner";
import { AppShell } from "@/components/shared/AppShell";
import {
  Badge,
  Card,
  CardContent,
  Input,
  SkeletonRow,
} from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { getLanguageChip, getStatusLabel, formatPlainCurrencyText } from "@/lib/labels";
import { cn, formatDateTime, formatOrderTotal } from "@/lib/utils";
import type { OrderSummary } from "@/types";

const TABS = [
  { key: "ALL", label: "All orders" },
  { key: "NEEDS_CLARIFICATION", label: "Needs reply" },
  { key: "PENDING_APPROVAL", label: "Waiting approval" },
  { key: "CONFIRMED_GROUP", label: "Confirmed" },
  { key: "HELD", label: "On hold" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export function OrdersView() {
  const [allOrders, setAllOrders] = useState<OrderSummary[]>([]);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<TabKey>("ALL");
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.listOrders();
      setAllOrders(data);
      setConnectionError(null);
    } catch (err) {
      setConnectionError(err instanceof Error ? err.message : "Failed to load orders");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.listOrders();
        if (!cancelled) {
          setAllOrders(data);
          if (typeof window !== "undefined") {
            const params = new URLSearchParams(window.location.search);
            const q = params.get("search");
            const st = params.get("status");
            if (q) setSearch(q);
            if (st && TABS.some((item) => item.key === st)) {
              setTab(st as TabKey);
            }
          }
          setConnectionError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setConnectionError(err instanceof Error ? err.message : "Failed to load orders");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => {
    const map: Record<TabKey, number> = {
      ALL: allOrders.length,
      NEEDS_CLARIFICATION: 0,
      PENDING_APPROVAL: 0,
      CONFIRMED_GROUP: 0,
      HELD: 0,
    };
    for (const o of allOrders) {
      if (o.status === "NEEDS_CLARIFICATION") map.NEEDS_CLARIFICATION += 1;
      else if (o.status === "PENDING_APPROVAL") map.PENDING_APPROVAL += 1;
      else if (o.status === "CONFIRMED" || o.status === "APPROVED" || o.status === "PARTIALLY_FULFILLED") {
        map.CONFIRMED_GROUP += 1;
      } else if (o.status === "HELD") map.HELD += 1;
    }
    return map;
  }, [allOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allOrders.filter((o) => {
      if (tab === "NEEDS_CLARIFICATION" && o.status !== "NEEDS_CLARIFICATION") return false;
      if (tab === "PENDING_APPROVAL" && o.status !== "PENDING_APPROVAL") return false;
      if (
        tab === "CONFIRMED_GROUP" &&
        !["CONFIRMED", "APPROVED", "PARTIALLY_FULFILLED"].includes(o.status)
      ) {
        return false;
      }
      if (tab === "HELD" && o.status !== "HELD") return false;

      if (!q) return true;
      return (
        o.order_id.toLowerCase().includes(q) ||
        (o.shop_name || "").toLowerCase().includes(q) ||
        (o.retailer_name || "").toLowerCase().includes(q)
      );
    });
  }, [allOrders, tab, search]);

  return (
    <AppShell
      title="Orders"
      subtitle="Track every wholesale order grouped by what needs your attention next"
      connectionError={connectionError}
      onWsEvent={() => void load()}
    >
      <PageHintBanner
        pageKey="orders"
        hint="Switch tabs to focus on orders waiting for approval, needing retailer clarification, or paused on credit hold."
      />

      <Card className="overflow-hidden">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DDD6C9] dark:border-[#2A2A26]">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter orders by status">
            {TABS.map((tItem) => {
              const active = tab === tItem.key;
              return (
                <button
                  key={tItem.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(tItem.key)}
                  className={cn(
                    "inline-flex h-9 items-center gap-2 rounded-[5px] border px-3 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#FF4D00]",
                    active
                      ? "border-[#111111] bg-[#111111] text-[#C9F230] dark:border-[#FF5A1F] dark:bg-[#FF5A1F] dark:text-[#111111]"
                      : "border-[#DDD6C9] bg-[#FAF8F4] text-[#45423C] hover:border-[#111111] hover:text-[#111111] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#B8B3A8]",
                  )}
                >
                  <span>{tItem.label}</span>
                  <span
                    className={cn(
                      "rounded-[3px] px-1.5 py-0.5 font-code text-[11px] font-semibold tabular-nums",
                      active
                        ? "bg-white/15 text-[#F5F2EC] dark:bg-[#111111]/15 dark:text-[#111111]"
                        : "bg-white text-[#111111] dark:bg-[#141413] dark:text-[#F5F2EC]",
                    )}
                  >
                    {counts[tItem.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-3 left-3 h-3.5 w-3.5 text-[#6E6A62]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order ID or shop..."
              className="pl-9 text-[13px]"
            />
          </div>
        </CardContent>

        {loading ? (
          <div className="p-5">
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No matching orders"
              description={
                allOrders.length === 0
                  ? "Send a sample retailer message from the simulator to create your first wholesale order."
                  : "No orders matched that tab or search term. Try clearing your filter."
              }
              actionLabel={allOrders.length === 0 ? "Try a sample message" : "Show all orders"}
              actionHref={allOrders.length === 0 ? "/simulator" : undefined}
              onAction={
                allOrders.length > 0
                  ? () => {
                      setTab("ALL");
                      setSearch("");
                    }
                  : undefined
              }
            />
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#DDD6C9] bg-[#FAF8F4] font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6E6A62] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#8A857B]">
                  <tr>
                    <th className="px-5 py-3">Shop & Order ID</th>
                    <th className="px-5 py-3">Items</th>
                    <th className="px-5 py-3">Order Value</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Created</th>
                    <th className="px-5 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD6C9] dark:divide-[#2A2A26]">
                  {filteredOrders.map((ord) => {
                    const statusInfo = getStatusLabel(ord.status);
                    const totalInfo = formatOrderTotal(ord.total_amount, ord.status);
                    const langChip = getLanguageChip(ord.preferred_language);
                    return (
                      <tr key={ord.order_id} className="transition-colors hover:bg-[#FAF8F4] dark:hover:bg-[#1E1E1B]">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#111111] dark:text-[#F5F2EC]">
                              {ord.shop_name || ord.retailer_name}
                            </span>
                            <Badge variant="neutral">{langChip.short}</Badge>
                          </div>
                          <div className="font-code mt-0.5 text-[12px] text-[#6E6A62] dark:text-[#8A857B]">
                            {ord.order_id}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-[13.5px] text-[#45423C] tabular-nums dark:text-[#B8B3A8]">
                          {ord.item_count} item(s)
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={cn(
                              "font-semibold tabular-nums",
                              totalInfo.isPending ? "text-[#A65B00]" : "text-[#111111] dark:text-[#F5F2EC]",
                            )}
                          >
                            {totalInfo.text}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <Badge variant={statusInfo.tone} dot>{statusInfo.label}</Badge>
                          {ord.hold_reason && (
                            <p className="mt-1 max-w-xs text-[12px] text-[#C92A2A] dark:text-[#FCA5A5]">
                              {formatPlainCurrencyText(ord.hold_reason)}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-[12.5px] text-[#6E6A62] dark:text-[#8A857B]">
                          {formatDateTime(ord.created_at)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Link
                            href={`/orders/${ord.order_id}`}
                            className="inline-flex h-8 items-center gap-1 rounded-[4px] border border-[#DDD6C9] bg-white px-3 text-[12.5px] font-semibold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#111111] hover:text-[#C9F230] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC] dark:hover:border-[#FF5A1F]"
                          >
                            Open <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-[#DDD6C9] md:hidden dark:divide-[#2A2A26]">
              {filteredOrders.map((ord) => {
                const statusInfo = getStatusLabel(ord.status);
                const totalInfo = formatOrderTotal(ord.total_amount, ord.status);
                return (
                  <Link
                    key={ord.order_id}
                    href={`/orders/${ord.order_id}`}
                    className="block space-y-2 p-4 transition-colors hover:bg-[#FAF8F4] dark:hover:bg-[#1E1E1B]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[15px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                          {ord.shop_name || ord.retailer_name}
                        </p>
                        <p className="font-code text-[12px] text-[#6E6A62] dark:text-[#8A857B]">
                          {ord.order_id}
                        </p>
                      </div>
                      <Badge variant={statusInfo.tone} dot>{statusInfo.label}</Badge>
                    </div>
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="text-[#6E6A62] dark:text-[#8A857B]">
                        {ord.item_count} item(s) · {formatDateTime(ord.created_at)}
                      </span>
                      <span className={cn("font-semibold tabular-nums", totalInfo.isPending && "text-[#A65B00]")}>
                        {totalInfo.text}
                      </span>
                    </div>
                    {ord.hold_reason && (
                      <p className="text-[12px] text-[#C92A2A] dark:text-[#FCA5A5]">
                        {formatPlainCurrencyText(ord.hold_reason)}
                      </p>
                    )}
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </Card>
    </AppShell>
  );
}
