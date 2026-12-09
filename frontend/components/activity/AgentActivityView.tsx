"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { EmptyState } from "@/components/guidance/EmptyState";
import { PageHintBanner } from "@/components/guidance/PageHintBanner";
import { AppShell } from "@/components/shared/AppShell";
import { StaggerItem, StaggerList } from "@/components/ui/motion";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  SkeletonRow,
  TooltipInfo,
} from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useUiI18n } from "@/lib/i18n";
import {
  TECHNICAL_TOOLTIPS,
  formatPlainAuditSummary,
  getProviderLabel,
  getStepLabel,
} from "@/lib/labels";
import { cn, formatDateTime, formatRelativeTime } from "@/lib/utils";
import type { AuditLog } from "@/types";

const FILTER_CHIPS = [
  { key: "ALL", label: "All activity" },
  { key: "real_inference", label: "AI understanding" },
  { key: "deterministic", label: "Rule checks" },
  { key: "BACKUP", label: "Fallback & alerts" },
] as const;

type FilterKey = (typeof FILTER_CHIPS)[number]["key"];

function extractStepHighlights(log: AuditLog): Array<{ label: string; value: string }> {
  const details = log.details_json;
  if (!details) return [];
  const items: Array<{ label: string; value: string }> = [];

  if (typeof details.detected_language === "string") {
    items.push({ label: "Language", value: details.detected_language.toUpperCase() });
  }
  if (Array.isArray(details.items)) {
    items.push({ label: "Extracted lines", value: `${details.items.length} item(s)` });
  }
  if (typeof details.matching_method === "string") {
    items.push({ label: "Matcher", value: details.matching_method });
  }
  if (typeof details.recommended_status === "string") {
    items.push({ label: "Rule verdict", value: details.recommended_status });
  }
  if (typeof details.guard_verdict === "string") {
    items.push({ label: "Safety guard", value: details.guard_verdict });
  }
  return items.slice(0, 4);
}

export function AgentActivityView() {
  const { t } = useUiI18n();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.getAgentActivity();
      setLogs(data);
      setConnectionError(null);
    } catch (err) {
      setConnectionError(
        err instanceof Error ? err.message : "Could not load agent activity",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.getAgentActivity();
        if (!cancelled) {
          setLogs(data);
          setConnectionError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setConnectionError(
            err instanceof Error ? err.message : "Could not load agent activity",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (filter === "ALL") return true;
      if (filter === "BACKUP") {
        return (
          log.provider_mode === "local_fallback" ||
          log.provider_mode === "unavailable" ||
          log.provider_mode === "error"
        );
      }
      return log.provider_mode === filter;
    });
  }, [logs, filter]);

  const groupedByOrder = useMemo(() => {
    const groups = new Map<string, AuditLog[]>();
    for (const log of filteredLogs) {
      const key = log.order_id || "General activity";
      const list = groups.get(key) || [];
      list.push(log);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [filteredLogs]);

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderNodeStyle = (providerMode: string) => {
    if (providerMode === "real_inference") {
      return {
        nodeClass:
          "border-[#FF4D00]/40 bg-[#FFF0E8] text-[#C93800] dark:border-[#FF5A1F]/45 dark:bg-[#2A180F] dark:text-[#FF8A5C]",
        Icon: Sparkles,
      };
    }
    if (providerMode === "deterministic") {
      return {
        nodeClass:
          "border-[#127A48]/35 bg-[#E7F6EE] text-[#127A48] dark:border-[#34D399]/40 dark:bg-[#0F291E] dark:text-[#6EE7B7]",
        Icon: ShieldCheck,
      };
    }
    return {
      nodeClass:
        "border-[#A65B00]/40 bg-[#FEF3DC] text-[#8F4D00] dark:border-[#FBBF24]/40 dark:bg-[#281F0D] dark:text-[#FCD34D]",
      Icon: AlertTriangle,
    };
  };

  return (
    <AppShell
      title={t("navAgentActivity")}
      subtitle="Transparent log of what the AI understood, how SKUs matched, and what pricing/stock rules ran"
      connectionError={connectionError}
      onWsEvent={() => void load()}
      actions={
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      }
    >
      <PageHintBanner
        pageKey="activity"
        hint="AI handles the messy part — reading Bengali, Hindi, and English shop messages. Exact business rules verify catalogue prices, stock availability, and shop credit limits before any order goes through."
      />

      {/* Filter Bar */}
      <Card className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter activity by engine type">
            {FILTER_CHIPS.map((c) => {
              const active = filter === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(c.key)}
                  className={cn(
                    "rounded-[5px] border px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                    active
                      ? "border-[#111111] bg-[#111111] text-[#C9F230] dark:border-[#FF5A1F] dark:bg-[#FF5A1F] dark:text-[#111111]"
                      : "border-[#DDD6C9] bg-[#FAF8F4] text-[#45423C] hover:border-[#111111] hover:text-[#111111] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#B8B3A8]",
                  )}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[12.5px] text-[#6E6A62] dark:text-[#8A857B]">
            <span className="font-code font-medium tabular-nums">
              {filteredLogs.length} step{filteredLogs.length === 1 ? "" : "s"} across{" "}
              {groupedByOrder.length} order{groupedByOrder.length === 1 ? "" : "s"}
            </span>
            <TooltipInfo
              text={TECHNICAL_TOOLTIPS.ruleCheck}
              label="Rule checks vs AI explanation"
            />
          </div>
        </div>
      </Card>

      {loading ? (
        <Card>
          <CardContent>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </CardContent>
        </Card>
      ) : groupedByOrder.length === 0 ? (
        <EmptyState
          title="No agent activity yet"
          description="Send a message in Live Inbox or Retailer Simulator to inspect step-by-step AI understanding, catalogue matching, and rule checks."
          actionLabel={filter !== "ALL" ? "Show all activity" : "Try a sample message"}
          actionHref={filter !== "ALL" ? undefined : "/simulator"}
          onAction={filter !== "ALL" ? () => setFilter("ALL") : undefined}
        />
      ) : (
        <StaggerList className="space-y-5">
          {groupedByOrder.map(([orderId, groupLogs], groupIdx) => {
            const orderedSteps = groupLogs.slice().reverse();
            const isOrderGroup = orderId !== "General activity";
            const latestStep = groupLogs[0];

            const hasUnderstood = orderedSteps.some((s) => s.step_name === "EXTRACTION_COMPLETED");
            const hasMatched = orderedSteps.some((s) => s.step_name === "CATALOGUE_SEARCHED");
            const hasRules = orderedSteps.some((s) =>
              ["STOCK_CHECKED", "CREDIT_CHECKED", "BUSINESS_RULES_EVALUATED"].includes(s.step_name),
            );
            const hasGuard = orderedSteps.some((s) => s.step_name === "GUARD_EXECUTED");

            return (
              <StaggerItem key={orderId} index={groupIdx}>
                <Card>
                  <CardHeader className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF8F4] py-3.5 dark:bg-[#0B0B0A]">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-code text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#6E6A62] dark:text-[#8A857B]">
                        {isOrderGroup ? "Order trace" : "System activity"}
                      </span>
                      {isOrderGroup ? (
                        <Link
                          href={`/orders/${orderId}`}
                          className="font-code inline-flex items-center gap-1 text-[13px] font-semibold text-[#FF4D00] hover:underline"
                        >
                          {orderId}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      ) : (
                        <span className="text-[13px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                          {orderId}
                        </span>
                      )}
                      <Badge variant="neutral" className="font-code tabular-nums">
                        {groupLogs.length} step{groupLogs.length === 1 ? "" : "s"}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isOrderGroup && (
                        <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
                          {hasUnderstood && (
                            <Badge variant="ai">
                              <Sparkles className="h-3 w-3" /> Understood
                            </Badge>
                          )}
                          {hasMatched && (
                            <Badge variant="info">
                              <PackageCheck className="h-3 w-3" /> Matched
                            </Badge>
                          )}
                          {hasRules && (
                            <Badge variant="success">
                              <ShieldCheck className="h-3 w-3" /> Rules verified
                            </Badge>
                          )}
                          {hasGuard && <Badge variant="neutral">Safety checked</Badge>}
                        </div>
                      )}
                      {latestStep && (
                        <span className="text-[12px] text-[#6E6A62] dark:text-[#8A857B]">
                          Updated {formatRelativeTime(latestStep.created_at)}
                        </span>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="px-5 py-5">
                    <div className="relative space-y-4 pl-8">
                      <div
                        aria-hidden="true"
                        className="absolute top-2 bottom-2 left-[11px] w-px bg-[#DDD6C9] dark:bg-[#2A2A26]"
                      />

                      {orderedSteps.map((log) => {
                        const isExpanded = expandedIds.has(log.id);
                        const style = renderNodeStyle(log.provider_mode);
                        const StepIcon = style.Icon;
                        const provider = getProviderLabel(log.provider_mode);
                        const highlights = extractStepHighlights(log);

                        return (
                          <div key={log.id} className="relative">
                            <span
                              className={cn(
                                "absolute top-1 -left-8 flex h-6 w-6 items-center justify-center rounded-[4px] border",
                                style.nodeClass,
                              )}
                            >
                              <StepIcon className="h-3 w-3" />
                            </span>

                            <div className="rounded-[5px] border border-[#DDD6C9] bg-white px-4 py-3.5 transition-colors hover:border-[#111111] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:hover:border-[#3F3E39]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[14px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                                    {getStepLabel(log.step_name)}
                                  </span>
                                  <Badge variant={provider.tone}>{provider.label}</Badge>
                                </div>
                                <span className="text-[12px] text-[#6E6A62] dark:text-[#8A857B]">
                                  {formatRelativeTime(log.created_at)}
                                </span>
                              </div>

                              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#45423C] dark:text-[#B8B3A8]">
                                {formatPlainAuditSummary(log)}
                              </p>

                              {highlights.length > 0 && (
                                <div className="mt-2.5 flex flex-wrap gap-1.5">
                                  {highlights.map((h) => (
                                    <span
                                      key={`${log.id}-${h.label}`}
                                      className="inline-flex items-center gap-1 rounded-[4px] border border-[#DDD6C9] bg-[#FAF8F4] px-2 py-0.5 text-[11.5px] text-[#45423C] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#B8B3A8]"
                                    >
                                      <span className="text-[#6E6A62] dark:text-[#8A857B]">{h.label}:</span>
                                      <strong className="font-code font-medium text-[#111111] dark:text-[#F5F2EC]">
                                        {h.value}
                                      </strong>
                                    </span>
                                  ))}
                                </div>
                              )}

                              <div className="mt-2.5 flex items-center justify-between gap-2">
                                <span className="font-code text-[11px] text-[#6E6A62] dark:text-[#8A857B]">
                                  {formatDateTime(log.created_at)}
                                </span>

                                <button
                                  type="button"
                                  onClick={() => toggleExpand(log.id)}
                                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#111111] hover:text-[#FF4D00] dark:text-[#F5F2EC]"
                                >
                                  {isExpanded ? (
                                    <>
                                      Hide technical trace <ChevronUp className="h-3.5 w-3.5" />
                                    </>
                                  ) : (
                                    <>
                                      Technical trace <ChevronDown className="h-3.5 w-3.5" />
                                    </>
                                  )}
                                </button>
                              </div>

                              {isExpanded && (
                                <div className="mt-3 space-y-2 rounded-[4px] border border-[#DDD6C9] bg-[#FAF8F4] p-3 text-xs dark:border-[#2A2A26] dark:bg-[#141413]">
                                  <div className="grid grid-cols-2 gap-2 text-[11.5px] text-[#45423C] sm:grid-cols-4 dark:text-[#B8B3A8]">
                                    <div>
                                      <span className="block text-[#6E6A62] dark:text-[#8A857B]">Step key</span>
                                      <code className="font-code font-semibold text-[#111111] dark:text-[#F5F2EC]">
                                        {log.step_name}
                                      </code>
                                    </div>
                                    <div>
                                      <span className="block text-[#6E6A62] dark:text-[#8A857B]">Actor</span>
                                      <code className="font-code text-[#111111] dark:text-[#F5F2EC]">
                                        {log.actor}
                                      </code>
                                    </div>
                                    <div>
                                      <span className="block text-[#6E6A62] dark:text-[#8A857B]">Provider mode</span>
                                      <code className="font-code text-[#111111] dark:text-[#F5F2EC]">
                                        {log.provider_mode}
                                      </code>
                                    </div>
                                    <div>
                                      <span className="block text-[#6E6A62] dark:text-[#8A857B]">Recorded</span>
                                      <span>{formatDateTime(log.created_at)}</span>
                                    </div>
                                  </div>

                                  {log.details_json && (
                                    <pre className="font-code max-h-56 overflow-auto rounded-[4px] border border-[#DDD6C9] bg-white p-2.5 text-[11px] text-[#111111] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#F5F2EC]">
                                      {JSON.stringify(log.details_json, null, 2)}
                                    </pre>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              </StaggerItem>
            );
          })}
        </StaggerList>
      )}
    </AppShell>
  );
}
