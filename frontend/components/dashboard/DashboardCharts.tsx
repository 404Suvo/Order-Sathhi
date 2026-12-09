"use client";

import React, { useMemo, useState } from "react";
import { BarChart3, PieChart as PieChartIcon, TrendingUp } from "lucide-react";
import { EmptyState } from "@/components/guidance/EmptyState";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SkeletonCard,
} from "@/components/ui/primitives";
import { cn, formatINR } from "@/lib/utils";
import type { AuditLog, DashboardStats, OrderSummary } from "@/types";

interface DailyPoint {
  dateKey: string;
  label: string;
  orderCount: number;
  confirmedSales: number;
  totalValue: number;
}

export function OrderActivityChart({
  orders,
  loading,
}: {
  orders: OrderSummary[];
  loading: boolean;
}) {
  const [metric, setMetric] = useState<"count" | "revenue">("count");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const dailyPoints = useMemo<DailyPoint[]>(() => {
    const map = new Map<string, DailyPoint>();
    for (const o of orders) {
      const d = new Date(o.created_at);
      if (Number.isNaN(d.getTime())) continue;
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
      const cur = map.get(dateKey) || {
        dateKey,
        label,
        orderCount: 0,
        confirmedSales: 0,
        totalValue: 0,
      };
      cur.orderCount += 1;
      cur.totalValue += o.total_amount || 0;
      if (["CONFIRMED", "APPROVED", "PARTIALLY_FULFILLED"].includes(o.status)) {
        cur.confirmedSales += o.total_amount || 0;
      }
      map.set(dateKey, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [orders]);

  const width = 560;
  const height = 210;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const values = dailyPoints.map((p) => (metric === "count" ? p.orderCount : p.confirmedSales));
  const rawMax = Math.max(0, ...values);
  const maxVal = metric === "count" ? Math.max(4, Math.ceil(rawMax * 1.25)) : Math.max(1000, Math.ceil(rawMax * 1.2));

  const coords = dailyPoints.map((p, idx) => {
    const x =
      dailyPoints.length === 1
        ? padL + plotW / 2
        : padL + (idx / (dailyPoints.length - 1)) * plotW;
    const val = metric === "count" ? p.orderCount : p.confirmedSales;
    const y = padT + plotH - (val / maxVal) * plotH;
    return { x, y, val, point: p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : "";

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    y: padT + plotH - ratio * plotH,
    label:
      metric === "count"
        ? String(Math.round(ratio * maxVal))
        : ratio === 0
          ? "₹0"
          : `₹${Math.round((ratio * maxVal) / 1000)}k`,
  }));

  const activeCoord = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1] ?? null;

  return (
    <Card className="h-full min-w-0 overflow-hidden">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#FF4D00]" />
            <CardTitle>Order Activity & Sales Overview</CardTitle>
          </div>
          <CardDescription>
            {dailyPoints.length > 0
              ? `Real activity across ${dailyPoints.length} active day${dailyPoints.length === 1 ? "" : "s"} (${orders.length} total orders)`
              : "Live daily order volume and confirmed wholesale sales"}
          </CardDescription>
        </div>

        <div className="inline-flex rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] p-0.5 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
          <button
            type="button"
            onClick={() => setMetric("count")}
            className={cn(
              "h-7 rounded-[3px] px-2.5 text-[12px] font-medium transition-colors",
              metric === "count"
                ? "bg-[#111111] text-[#C9F230] dark:bg-[#FF5A1F] dark:text-[#111111]"
                : "text-[#45423C] hover:text-[#111111] dark:text-[#8A857B]",
            )}
          >
            Order Volume
          </button>
          <button
            type="button"
            onClick={() => setMetric("revenue")}
            className={cn(
              "h-7 rounded-[3px] px-2.5 text-[12px] font-medium transition-colors",
              metric === "revenue"
                ? "bg-[#111111] text-[#C9F230] dark:bg-[#FF5A1F] dark:text-[#111111]"
                : "text-[#45423C] hover:text-[#111111] dark:text-[#8A857B]",
            )}
          >
            Confirmed Sales
          </button>
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <SkeletonCard className="border-0 p-0 shadow-none" />
        ) : dailyPoints.length === 0 ? (
          <EmptyState
            title="No order activity recorded yet"
            description="Send a sample retailer order in the Simulator to plot real order volume and confirmed sales."
            actionLabel="Try a sample message"
            actionHref="/simulator"
          />
        ) : (
          <div className="space-y-3">
            {activeCoord && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] px-3.5 py-2 text-[12.5px] dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                <span className="font-code font-medium text-[#45423C] dark:text-[#B8B3A8]">
                  {activeCoord.point.label}
                </span>
                <div className="flex flex-wrap items-center gap-4 tabular-nums">
                  <span className="text-[#45423C] dark:text-[#B8B3A8]">
                    Orders:{" "}
                    <strong className="font-semibold text-[#111111] dark:text-[#F5F2EC]">
                      {activeCoord.point.orderCount}
                    </strong>
                  </span>
                  <span className="text-[#45423C] dark:text-[#B8B3A8]">
                    Confirmed:{" "}
                    <strong className="font-semibold text-[#127A48] dark:text-[#6EE7B7]">
                      {formatINR(activeCoord.point.confirmedSales)}
                    </strong>
                  </span>
                  <span className="hidden text-[#6E6A62] sm:inline dark:text-[#8A857B]">
                    Total value: {formatINR(activeCoord.point.totalValue)}
                  </span>
                </div>
              </div>
            )}

            <div className="w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="h-auto w-full"
                role="img"
                aria-label="Order activity over time chart"
              >
                <defs>
                  <linearGradient id="saathiAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FF4D00" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#FF4D00" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {yTicks.map((tick) => (
                  <g key={tick.y}>
                    <line
                      x1={padL}
                      y1={tick.y}
                      x2={width - padR}
                      y2={tick.y}
                      stroke="currentColor"
                      strokeDasharray="3 3"
                      className="text-[#DDD6C9] dark:text-[#2A2A26]"
                    />
                    <text
                      x={padL - 8}
                      y={tick.y + 4}
                      textAnchor="end"
                      className="fill-[#6E6A62] text-[10.5px] tabular-nums dark:fill-[#8A857B]"
                    >
                      {tick.label}
                    </text>
                  </g>
                ))}

                {coords.length === 1 ? (
                  <rect
                    x={coords[0].x - 24}
                    y={coords[0].y}
                    width={48}
                    height={Math.max(4, padT + plotH - coords[0].y)}
                    rx={3}
                    fill="#FF4D00"
                    fillOpacity={0.9}
                  />
                ) : (
                  <>
                    <path d={areaPath} fill="url(#saathiAreaGrad)" />
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#FF4D00"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                )}

                {coords.map((c, idx) => {
                  const isHovered = hoverIdx === idx || (hoverIdx === null && idx === coords.length - 1);
                  return (
                    <g
                      key={c.point.dateKey}
                      onMouseEnter={() => setHoverIdx(idx)}
                      onMouseLeave={() => setHoverIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={c.x - 24}
                        y={padT}
                        width={48}
                        height={plotH + padB}
                        fill="transparent"
                      />
                      {isHovered && (
                        <line
                          x1={c.x}
                          y1={padT}
                          x2={c.x}
                          y2={padT + plotH}
                          stroke="#111111"
                          strokeOpacity={0.25}
                          strokeDasharray="2 2"
                        />
                      )}
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={isHovered ? 5.5 : 3.5}
                        fill={isHovered ? "#111111" : "#FFFFFF"}
                        stroke="#FF4D00"
                        strokeWidth={2}
                      />
                      <text
                        x={c.x}
                        y={height - 10}
                        textAnchor="middle"
                        className="fill-[#6E6A62] text-[11px] font-medium dark:fill-[#8A857B]"
                      >
                        {c.point.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function OrderStatusDonut({
  stats,
  loading,
}: {
  stats: DashboardStats | null;
  loading: boolean;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const segments = useMemo(() => {
    return [
      { key: "confirmed", label: "Confirmed", count: stats?.confirmed_orders ?? 0, color: "#127A48" },
      { key: "pending", label: "Waiting approval", count: stats?.pending_approvals ?? 0, color: "#FF4D00" },
      { key: "clarify", label: "Needs reply", count: stats?.needs_clarification ?? 0, color: "#D97706" },
      { key: "held", label: "On hold", count: stats?.orders_on_hold ?? 0, color: "#C92A2A" },
      { key: "rejected", label: "Rejected", count: stats?.rejected_orders ?? 0, color: "#6E6A62" },
    ];
  }, [stats]);

  const total = segments.reduce((sum, s) => sum + s.count, 0);
  const r = 48;
  const c = 2 * Math.PI * r;

  const arcs = useMemo(() => {
    if (total === 0) return [];
    let offset = 0;
    return segments
      .filter((s) => s.count > 0)
      .map((s) => {
        const length = (s.count / total) * c;
        const gap = segments.filter((x) => x.count > 0).length > 1 ? 3 : 0;
        const seg = {
          ...s,
          dashArray: `${Math.max(2, length - gap)} ${c}`,
          dashOffset: -offset,
          pct: Math.round((s.count / total) * 100),
        };
        offset += length;
        return seg;
      });
  }, [segments, total, c]);

  const activeSegment = arcs.find((a) => a.key === hoveredKey) || null;

  return (
    <Card className="h-full min-w-0 overflow-hidden">
      <CardHeader>
        <div className="flex items-center gap-2">
          <PieChartIcon className="h-4 w-4 text-[#FF4D00]" />
          <CardTitle>Order Status Distribution</CardTitle>
        </div>
        <CardDescription>Real-time breakdown across current order lifecycle</CardDescription>
      </CardHeader>

      <CardContent>
        {loading ? (
          <SkeletonCard className="border-0 p-0 shadow-none" />
        ) : total === 0 ? (
          <EmptyState
            title="No orders to chart yet"
            description="Once orders arrive, their approval, clarification, and confirmation mix appears here."
          />
        ) : (
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg viewBox="0 0 124 124" className="h-36 w-36 -rotate-90" role="img" aria-label="Order status distribution donut">
                <circle
                  cx="62"
                  cy="62"
                  r={r}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="14"
                  className="text-[#FAF8F4] dark:text-[#1E1E1B]"
                />
                {arcs.map((arc) => (
                  <circle
                    key={arc.key}
                    cx="62"
                    cy="62"
                    r={r}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth={hoveredKey === arc.key ? 17 : 14}
                    strokeDasharray={arc.dashArray}
                    strokeDashoffset={arc.dashOffset}
                    strokeLinecap="butt"
                    onMouseEnter={() => setHoveredKey(arc.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    className="cursor-pointer transition-all duration-150"
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-2xl font-bold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                  {activeSegment ? activeSegment.count : total}
                </span>
                <span className="text-[11px] font-medium text-[#6E6A62] dark:text-[#8A857B]">
                  {activeSegment ? activeSegment.label : "Total orders"}
                </span>
              </div>
            </div>

            <div className="w-full min-w-0 flex-1 space-y-2">
              {segments.map((s) => {
                const pct = total > 0 ? Math.round((s.count / total) * 100) : 0;
                return (
                  <div
                    key={s.key}
                    onMouseEnter={() => setHoveredKey(s.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-[4px] px-2.5 py-1.5 text-[12.5px] transition-colors",
                      hoveredKey === s.key && "bg-[#FAF8F4] dark:bg-[#1E1E1B]",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: s.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-[#45423C] dark:text-[#B8B3A8]">
                        {s.label}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 tabular-nums">
                      <span className="font-semibold text-[#111111] dark:text-[#F5F2EC]">
                        {s.count}
                      </span>
                      <span className="font-code w-9 text-right text-[11px] text-[#6E6A62] dark:text-[#8A857B]">
                        {pct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function OrderProcessingFunnel({
  activityLogs,
  stats,
  loading,
}: {
  activityLogs: AuditLog[];
  stats: DashboardStats | null;
  loading: boolean;
}) {
  const stages = useMemo(() => {
    const countStep = (stepName: string) =>
      activityLogs.filter((l) => l.step_name === stepName).length;
    const received = countStep("MESSAGE_RECEIVED");
    const understood = countStep("EXTRACTION_COMPLETED");
    const matched = countStep("CATALOGUE_SEARCHED");
    const checked = countStep("BUSINESS_RULES_EVALUATED");
    const approved = Math.max(countStep("ORDER_APPROVED"), stats?.confirmed_orders ?? 0);

    return [
      { key: "received", label: "Messages received", count: received, color: "bg-[#111111] dark:bg-[#F5F2EC]" },
      { key: "understood", label: "Orders understood", count: understood, color: "bg-[#FF4D00]" },
      { key: "matched", label: "Products matched", count: matched, color: "bg-[#FF703B]" },
      { key: "checked", label: "Orders verified", count: checked, color: "bg-[#1E4ED8]" },
      { key: "approved", label: "Orders approved", count: approved, color: "bg-[#127A48]" },
    ];
  }, [activityLogs, stats]);

  const maxCount = Math.max(1, ...stages.map((s) => s.count));
  const hasAny = stages.some((s) => s.count > 0);

  return (
    <Card className="h-full min-w-0 overflow-hidden">
      <CardHeader>
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#FF4D00]" />
          <CardTitle>Order Processing Activity</CardTitle>
        </div>
        <CardDescription>Pipeline throughput recorded from backend audit logs</CardDescription>
      </CardHeader>

      <CardContent>
        {loading ? (
          <SkeletonCard className="border-0 p-0 shadow-none" />
        ) : !hasAny ? (
          <EmptyState
            title="No pipeline activity yet"
            description="Send a message to watch each AI and rule-check stage record real activity."
          />
        ) : (
          <div className="space-y-3.5">
            {stages.map((stage) => {
              const pct = Math.round((stage.count / maxCount) * 100);
              return (
                <div key={stage.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-medium text-[#45423C] dark:text-[#B8B3A8]">
                      {stage.label}
                    </span>
                    <span className="font-code font-semibold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                      {stage.count}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[#EAE4D9] dark:bg-[#2A2A26]">
                    <div
                      className={cn("h-full rounded-[2px] transition-all duration-300", stage.color)}
                      style={{ width: `${stage.count === 0 ? 0 : Math.max(6, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
