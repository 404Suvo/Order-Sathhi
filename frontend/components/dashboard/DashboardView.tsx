"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  IndianRupee,
  MessageSquare,
  PackageOpen,
  Play,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  OrderActivityChart,
  OrderProcessingFunnel,
  OrderStatusDonut,
} from "@/components/dashboard/DashboardCharts";
import { EmptyState } from "@/components/guidance/EmptyState";
import { GettingStartedChecklist } from "@/components/guidance/GettingStartedChecklist";
import { HowItWorksStrip } from "@/components/guidance/HowItWorksStrip";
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
  SkeletonCard,
  SkeletonRow,
  buttonClasses,
} from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useUiI18n } from "@/lib/i18n";
import {
  getLanguageChip,
  getStatusLabel,
} from "@/lib/labels";
import {
  cn,
  formatDateTime,
  formatINR,
  formatOrderTotal,
  getMessageDisplayText,
  hasIndicScript,
} from "@/lib/utils";
import type { AuditLog, DashboardStats, OrderSummary } from "@/types";

export function DashboardView() {
  const { t } = useUiI18n();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [allOrders, setAllOrders] = useState<OrderSummary[]>([]);
  const [activityLogs, setActivityLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [statsRes, ordersRes, activityRes] = await Promise.all([
        api.getDashboardStats(),
        api.listOrders(),
        api.getAgentActivity(),
      ]);
      setStats(statsRes);
      setAllOrders(ordersRes);
      setActivityLogs(activityRes);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [statsRes, ordersRes, activityRes] = await Promise.all([
          api.getDashboardStats(),
          api.listOrders(),
          api.getAgentActivity(),
        ]);
        if (!cancelled) {
          setStats(statsRes);
          setAllOrders(ordersRes);
          setActivityLogs(activityRes);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load dashboard");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const waitingCount = (stats?.pending_approvals ?? 0) + (stats?.orders_on_hold ?? 0);
  const lowStockCount = stats?.low_stock_alerts.length ?? 0;
  const attentionOrders = allOrders.filter(
    (o) => o.status === "PENDING_APPROVAL" || o.status === "HELD",
  );

  return (
    <AppShell
      title={t("navOverview")}
      subtitle="Wholesale order volume, pending approvals, confirmed sales, and inventory health"
      connectionError={error}
      tourOpenExternal={tourOpen}
      onTourOpenChange={setTourOpen}
      onWsEvent={() => void load()}
      actions={
        <Link
          href="/approvals"
          className={buttonClasses({
            size: "sm",
            variant: waitingCount > 0 ? "primary" : "outline",
          })}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Review approvals ({waitingCount})
        </Link>
      }
    >
      <PageHintBanner
        pageKey="overview"
        hint="Start here each morning to track order volume, inspect pending approvals, monitor low-stock SKUs, and review live shop messages."
      />

      {/* A. Compact Fintech Welcome Section */}
      <Card className="mb-6 overflow-hidden border-l-[3px] border-l-[#625BDB] dark:border-l-[#837AF4]">
        <CardContent className="flex flex-col justify-between gap-4 py-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#625BDB]/20 bg-[#F0EFFF] px-2.5 py-0.5 text-[12px] font-medium text-[#4F48C7] dark:bg-[#232145] dark:text-[#C5C1FF]">
              <Sparkles className="h-3 w-3" />
              <span>{t("trustLine")}</span>
            </div>
            <h2 className="font-display text-xl font-semibold tracking-[-0.02em] text-[#171923] sm:text-[22px] dark:text-[#F1F2F7]">
              {t("heroGreeting")}
            </h2>
            <p className="text-[13.5px] leading-relaxed text-[#52576A] dark:text-[#B6BAC9]">
              {t("heroDesc")}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <Link
              href="/simulator"
              className={buttonClasses({ variant: "primary", size: "md" })}
            >
              <Play className="h-3.5 w-3.5" />
              {t("trySampleBtn")}
            </Link>
            <Button
              variant="outline"
              size="md"
              onClick={() => setTourOpen(true)}
            >
              {t("takeTourBtn")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* B. 4 Business Metric Cards */}
      {loading ? (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <StaggerList className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StaggerItem index={0}>
            <Link href="/orders" className="block h-full rounded-[10px] focus-visible:outline-2 focus-visible:outline-[#625BDB]">
              <Card interactive className="h-full">
                <CardContent className="flex h-full flex-col justify-between space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[#737789] dark:text-[#8B90A3]">
                      {t("metricOrdersReceived")}
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0EFFF] text-[#625BDB] dark:bg-[#232145] dark:text-[#A29BFA]">
                      <PackageOpen className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="font-display text-[28px] leading-none font-semibold tracking-[-0.025em] text-[#171923] tabular-nums dark:text-[#F1F2F7]">
                    <AnimatedNumber value={stats?.total_orders ?? 0} />
                  </p>
                  <p className="text-[12.5px] text-[#737789] dark:text-[#8B90A3]">
                    {(stats?.total_orders ?? 0) === 0
                      ? "No orders yet — send a sample chat"
                      : `${stats?.confirmed_orders ?? 0} confirmed · ${stats?.needs_clarification ?? 0} awaiting reply`}
                  </p>
                </CardContent>
              </Card>
            </Link>
          </StaggerItem>

          <StaggerItem index={1}>
            <Link href="/approvals" className="block h-full rounded-[10px] focus-visible:outline-2 focus-visible:outline-[#625BDB]">
              <Card interactive className={cn("h-full", waitingCount > 0 && "border-[#E5A33D]/40")}>
                <CardContent className="flex h-full flex-col justify-between space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[#737789] dark:text-[#8B90A3]">
                      {t("metricWaitingApproval")}
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FEF8EC] text-[#9C6610] dark:bg-[#2A2112] dark:text-[#FCD34D]">
                      <Clock className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="font-display text-[28px] leading-none font-semibold tracking-[-0.025em] text-[#171923] tabular-nums dark:text-[#F1F2F7]">
                    <AnimatedNumber value={waitingCount} />
                  </p>
                  <p className="text-[12.5px] text-[#737789] dark:text-[#8B90A3]">
                    {waitingCount === 0
                      ? "All caught up — zero orders waiting"
                      : `${stats?.pending_approvals ?? 0} ready to approve · ${stats?.orders_on_hold ?? 0} on hold`}
                  </p>
                </CardContent>
              </Card>
            </Link>
          </StaggerItem>

          <StaggerItem index={2}>
            <Link href="/orders?status=CONFIRMED_GROUP" className="block h-full rounded-[10px] focus-visible:outline-2 focus-visible:outline-[#625BDB]">
              <Card interactive className="h-full">
                <CardContent className="flex h-full flex-col justify-between space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[#737789] dark:text-[#8B90A3]">
                      {t("metricConfirmedSales")}
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#16A36A] dark:bg-[#112D22] dark:text-[#6EE7B7]">
                      <IndianRupee className="h-4 w-4" />
                    </div>
                  </div>
                  <p
                    className={cn(
                      "font-display text-[28px] leading-none font-semibold tracking-[-0.025em] tabular-nums",
                      (stats?.total_confirmed_revenue ?? 0) > 0
                        ? "text-[#16A36A] dark:text-[#6EE7B7]"
                        : "text-[#171923] dark:text-[#F1F2F7]",
                    )}
                  >
                    <AnimatedNumber
                      value={stats?.total_confirmed_revenue ?? 0}
                      format={(n) => formatINR(n)}
                    />
                  </p>
                  <p className="text-[12.5px] text-[#737789] dark:text-[#8B90A3]">
                    {(stats?.pending_pipeline_value ?? 0) > 0
                      ? `${formatINR(stats?.pending_pipeline_value ?? 0)} in approval queue`
                      : "Updates only after you click Approve"}
                  </p>
                </CardContent>
              </Card>
            </Link>
          </StaggerItem>

          <StaggerItem index={3}>
            <Link href="/catalogue" className="block h-full rounded-[10px] focus-visible:outline-2 focus-visible:outline-[#625BDB]">
              <Card interactive className="h-full">
                <CardContent className="flex h-full flex-col justify-between space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[#737789] dark:text-[#8B90A3]">
                      {t("metricLowStock")}
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FEF1F2] text-[#E45B66] dark:bg-[#2F161B] dark:text-[#FCA5A5]">
                      <ShieldAlert className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="font-display text-[28px] leading-none font-semibold tracking-[-0.025em] text-[#171923] tabular-nums dark:text-[#F1F2F7]">
                    <AnimatedNumber value={lowStockCount} />
                  </p>
                  <p className="text-[12.5px] text-[#737789] dark:text-[#8B90A3]">
                    {lowStockCount === 0
                      ? "All godown items well stocked"
                      : "SKUs with 15 units or fewer remaining"}
                  </p>
                </CardContent>
              </Card>
            </Link>
          </StaggerItem>
        </StaggerList>
      )}

      {/* C. Analytics & Visualizations (100% Real Backend Data) */}
      <div className="mb-6 grid gap-6 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-7">
          <OrderActivityChart orders={allOrders} loading={loading} />
        </div>
        <div className="min-w-0 xl:col-span-5">
          <OrderStatusDonut stats={stats} loading={loading} />
        </div>
      </div>

      {/* D. Recent Orders + E. Approval Overview */}
      <div className="mb-6 grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 overflow-hidden lg:col-span-8">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>{t("recentOrdersTitle")}</CardTitle>
              <CardDescription>
                Latest wholesale orders with AI match verification and status
              </CardDescription>
            </div>
            <Link
              href="/orders"
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[#625BDB] transition-colors hover:bg-[#F0EFFF] dark:text-[#A29BFA] dark:hover:bg-[#232145]"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-5">
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
              </div>
            ) : stats?.recent_orders.length ? (
              <div className="divide-y divide-[#E9EAF0] dark:divide-[#272B3D]">
                {stats.recent_orders.map((ord) => {
                  const statusInfo = getStatusLabel(ord.status);
                  const totalDisplay = formatOrderTotal(ord.total_amount, ord.status, t("pricePending"));
                  const langChip = getLanguageChip(ord.preferred_language);
                  return (
                    <Link
                      key={ord.order_id}
                      href={`/orders/${ord.order_id}`}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[#F7F8FC] dark:hover:bg-[#1E2232]"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[14px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                            {ord.shop_name || ord.retailer_name}
                          </span>
                          <Badge variant="neutral">{langChip.short}</Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#737789] dark:text-[#8B90A3]">
                          <span className="font-code">{ord.order_id}</span>
                          <span>· {ord.item_count} item(s)</span>
                          <span>· {formatDateTime(ord.created_at)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={cn(
                            "text-[14px] font-semibold tabular-nums",
                            totalDisplay.isPending
                              ? "text-[#9C6610] dark:text-[#FCD34D]"
                              : "text-[#171923] dark:text-[#F1F2F7]",
                          )}
                        >
                          {totalDisplay.text}
                        </span>
                        <Badge variant={statusInfo.tone} dot>
                          {statusInfo.label}
                        </Badge>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="p-5">
                <EmptyState
                  title="No orders received yet"
                  description="Send a sample Bengali, Hindi, or English order from the Retailer Simulator to see OrderSaathi process it live."
                  actionLabel={t("trySampleBtn")}
                  actionHref="/simulator"
                />
              </div>
            )}
          </CardContent>
        </Card>

        {/* E. Approval Overview */}
        <Card className="min-w-0 overflow-hidden lg:col-span-4">
          <CardHeader className="flex items-center justify-between gap-2">
            <div>
              <CardTitle>Approval Overview</CardTitle>
              <CardDescription>Orders requiring human sign-off</CardDescription>
            </div>
            <Badge variant={waitingCount > 0 ? "ai" : "success"} dot>
              {waitingCount > 0 ? `${waitingCount} waiting` : "Clear"}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-[#E9EAF0] bg-[#F7F8FC] p-3.5 dark:border-[#272B3D] dark:bg-[#0F111A]">
              <p className="text-[12px] font-medium text-[#737789] dark:text-[#8B90A3]">
                Pending approval value
              </p>
              <p className="font-display mt-1 text-2xl font-semibold tabular-nums text-[#625BDB] dark:text-[#A29BFA]">
                {formatINR(stats?.pending_pipeline_value ?? 0)}
              </p>
              <p className="mt-1 text-[12px] text-[#737789] dark:text-[#8B90A3]">
                {stats?.pending_approvals ?? 0} ready · {stats?.orders_on_hold ?? 0} on hold
              </p>
            </div>

            {attentionOrders.length > 0 ? (
              <div className="space-y-2">
                {attentionOrders.slice(0, 3).map((ord) => (
                  <Link
                    key={ord.order_id}
                    href="/approvals"
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E9EAF0] bg-white px-3 py-2.5 text-[12.5px] transition-colors hover:border-[#625BDB]/35 hover:bg-[#F7F8FC] dark:border-[#272B3D] dark:bg-[#161925]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#171923] dark:text-[#F1F2F7]">
                        {ord.shop_name || ord.retailer_name}
                      </p>
                      <p className="font-code truncate text-[11.5px] text-[#737789] dark:text-[#8B90A3]">
                        {ord.order_id}
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums text-[#171923] dark:text-[#F1F2F7]">
                      {formatINR(ord.total_amount)}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-[#737789] dark:text-[#8B90A3]">
                No orders currently awaiting approval. AI never commits stock or bills on its own.
              </p>
            )}

            <Link
              href="/approvals"
              className={buttonClasses({
                variant: waitingCount > 0 ? "primary" : "outline",
                size: "sm",
                className: "w-full",
              })}
            >
              Open Approval Centre <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* F. AI Processing Overview + G. Getting Started */}
      <div className="mb-6 grid gap-6 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-7">
          <HowItWorksStrip />
        </div>
        <div className="min-w-0 xl:col-span-5">
          <GettingStartedChecklist stats={stats} />
        </div>
      </div>

      {/* H. Processing Funnel + Low Stock Alerts + Recent Shop Messages */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0">
          <OrderProcessingFunnel
            activityLogs={activityLogs}
            stats={stats}
            loading={loading}
          />
        </div>

        {/* Inventory Alerts */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#E5A33D]" />
              <CardTitle>{t("lowStockTitle")}</CardTitle>
            </div>
            <Link
              href="/catalogue"
              className="text-[12.5px] font-medium text-[#625BDB] hover:underline dark:text-[#A29BFA]"
            >
              Catalogue
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <>
                <SkeletonRow />
                <SkeletonRow />
              </>
            ) : stats?.low_stock_alerts.length ? (
              stats.low_stock_alerts.map((prod) => {
                const stockPct = Math.min(100, Math.round((prod.available_stock / 50) * 100));
                const barColor =
                  prod.available_stock === 0
                    ? "bg-[#E45B66]"
                    : prod.available_stock <= 10
                      ? "bg-[#E5A33D]"
                      : "bg-[#16A36A]";
                return (
                  <div
                    key={prod.id}
                    className="rounded-lg border border-[#E9EAF0] bg-[#F7F8FC] p-3.5 dark:border-[#272B3D] dark:bg-[#0F111A]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                          {prod.name}
                        </p>
                        <p className="mt-0.5 truncate text-[12px] text-[#737789] dark:text-[#8B90A3]">
                          <span className="font-code">{prod.sku}</span> · {prod.pack_size}
                        </p>
                      </div>
                      <Badge variant={prod.available_stock === 0 ? "danger" : "warning"} className="shrink-0">
                        {prod.available_stock} {prod.unit}
                      </Badge>
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E9EAF0] dark:bg-[#272B3D]">
                      <div className={cn("h-full rounded-full", barColor)} style={{ width: `${Math.max(5, stockPct)}%` }} />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-[13px] text-[#737789] dark:text-[#8B90A3]">
                All SKUs have healthy inventory levels right now.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Recent Shop Messages */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[#625BDB]" />
              <CardTitle>{t("recentMessagesTitle")}</CardTitle>
            </div>
            <Link
              href="/inbox"
              className="text-[12.5px] font-medium text-[#625BDB] hover:underline dark:text-[#A29BFA]"
            >
              Open inbox
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <SkeletonRow />
            ) : stats?.recent_messages.length ? (
              stats.recent_messages.slice(0, 4).map((msg) => {
                const isOutbound = msg.direction === "outbound";
                const langChip = getLanguageChip(msg.detected_language);
                const msgBody = getMessageDisplayText(msg);
                const statusInfo = getStatusLabel(msg.processing_status);
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      "min-w-0 rounded-xl border p-3.5",
                      isOutbound
                        ? "border-[#625BDB]/20 bg-[#F0EFFF]/65 dark:border-[#837AF4]/25 dark:bg-[#232145]/60"
                        : "border-[#E9EAF0] bg-[#F7F8FC] dark:border-[#272B3D] dark:bg-[#0F111A]",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                        {isOutbound ? "OrderSaathi reply" : `${msg.retailer_id} · ${msg.input_type}`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="neutral">{langChip.short}</Badge>
                        <Badge variant={statusInfo.tone}>{statusInfo.label}</Badge>
                      </div>
                    </div>
                    <p
                      className={cn(
                        "mt-2 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[13px] leading-relaxed text-[#171923] dark:text-[#F1F2F7]",
                        hasIndicScript(msgBody) && "font-indic",
                      )}
                    >
                      {msgBody}
                    </p>
                  </div>
                );
              })
            ) : (
              <p className="text-[13px] text-[#737789] dark:text-[#8B90A3]">
                No shop messages yet. Try the Retailer Simulator to send your first message.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
