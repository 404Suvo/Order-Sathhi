"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  FileText,
  ShieldCheck,
  ShieldX,
  Sparkles,
} from "lucide-react";
import { PageHintBanner } from "@/components/guidance/PageHintBanner";
import { AppShell } from "@/components/shared/AppShell";
import { ConfidenceBar } from "@/components/ui/motion";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SkeletonCard,
  TooltipInfo,
  buttonClasses,
} from "@/components/ui/primitives";
import { api, mediaUrl } from "@/lib/api";
import {
  TECHNICAL_TOOLTIPS,
  formatPlainClarificationReason,
  formatPlainCurrencyText,
  getLanguageChip,
  getMatchStrengthLabel,
  getMatchingMethodLabel,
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
import type { OrderDetail } from "@/types";

export function OrderDetailView({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTechnical, setShowTechnical] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.getOrder(orderId);
      setOrder(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load order");
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.getOrder(orderId);
        if (!cancelled) {
          setOrder(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load order");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  const report = order?.validation_report_json;
  const inboundMessages = order?.messages.filter((m) => m.direction === "inbound") ?? [];
  const outboundMessages = order?.messages.filter((m) => m.direction === "outbound") ?? [];
  const statusInfo = getStatusLabel(order?.status);
  const totalDisplay = order ? formatOrderTotal(order.total_amount, order.status) : { text: "—", isPending: false };

  const activeStage = (() => {
    if (!order) return 0;
    if (order.status === "CONFIRMED" || order.status === "PARTIALLY_FULFILLED" || order.status === "REJECTED") return 5;
    if (order.status === "PENDING_APPROVAL" || order.status === "HELD") return 4;
    if (order.status === "NEEDS_CLARIFICATION") return 3;
    return 2;
  })();

  const pipelineStages = [
    { label: "Message", done: activeStage >= 1 },
    { label: "Understood", done: activeStage >= 2 },
    { label: "Matched", done: activeStage >= 3 },
    { label: "Checked", done: activeStage >= 4 },
    {
      label:
        order?.status === "CONFIRMED" || order?.status === "PARTIALLY_FULFILLED"
          ? "Confirmed"
          : order?.status === "REJECTED"
            ? "Rejected"
            : "Approval",
      done: activeStage >= 5,
    },
  ];

  return (
    <AppShell
      title={order?.shop_name || order?.retailer_name || "Order details"}
      subtitle={order ? `Order ${order.order_id} · Created ${formatDateTime(order.created_at)}` : "Loading order..."}
      connectionError={error}
      onWsEvent={() => void load()}
      actions={
        <div className="flex flex-wrap gap-2">
          <Link href="/orders" className={buttonClasses({ variant: "outline", size: "sm" })}>
            <ArrowLeft className="h-3.5 w-3.5" /> All orders
          </Link>
          {order && (order.status === "PENDING_APPROVAL" || order.status === "HELD") && (
            <Link href="/approvals" className={buttonClasses({ variant: "accent", size: "sm" })}>
              Open Approval Centre
            </Link>
          )}
          {order && order.status === "NEEDS_CLARIFICATION" && (
            <Link
              href={`/inbox?retailer=${encodeURIComponent(order.retailer_id)}`}
              className={buttonClasses({ size: "sm", variant: "secondary" })}
            >
              Reply in Inbox
            </Link>
          )}
        </div>
      }
    >
      <PageHintBanner
        pageKey="order-detail"
        hint="Every line item shows catalogue match strength alongside fixed stock and credit limit verification."
      />

      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        order && (
          <div className="space-y-6">
            {/* Horizontal 5-Step Pipeline Stepper + Status Summary */}
            <Card className="overflow-hidden">
              <CardContent className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusInfo.tone} dot>{statusInfo.label}</Badge>
                      <span className="font-code text-[12.5px] text-[#6E6A62] dark:text-[#8A857B]">
                        {order.order_id}
                      </span>
                      {order.delivery_date && (
                        <Badge variant="neutral">Delivery: {order.delivery_date}</Badge>
                      )}
                    </div>
                    {order.hold_reason && (
                      <p className="text-[13.5px] font-medium text-[#C92A2A] dark:text-[#FCA5A5]">
                        Why it paused: {formatPlainCurrencyText(order.hold_reason)}
                      </p>
                    )}
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="font-code text-[11px] uppercase tracking-[0.08em] text-[#6E6A62] dark:text-[#8A857B]">
                      Order Total
                    </p>
                    <p
                      className={cn(
                        "font-display text-2xl font-bold tabular-nums",
                        totalDisplay.isPending ? "text-[#A65B00]" : "text-[#111111] dark:text-[#C9F230]",
                      )}
                    >
                      {totalDisplay.text}
                    </p>
                  </div>
                </div>

                {/* Horizontal Connected Stepper */}
                <div className="relative pt-1">
                  <div
                    aria-hidden="true"
                    className="absolute top-[21px] right-10 left-10 hidden h-[2px] bg-[#DDD6C9] sm:block dark:bg-[#2A2A26]"
                  >
                    <div
                      className="h-full bg-[#FF4D00] transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, ((activeStage - 1) / 4) * 100))}%` }}
                    />
                  </div>
                  <div className="relative grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    {pipelineStages.map((st, idx) => {
                      const isCurrent = !st.done && idx === activeStage;
                      return (
                        <div
                          key={st.label}
                          className={cn(
                            "flex items-center gap-2 rounded-[5px] border px-3 py-2 text-[13px] font-medium sm:flex-col sm:border-transparent sm:bg-transparent sm:p-1 sm:text-center",
                            st.done
                              ? "border-[#127A48]/25 bg-[#E7F6EE] text-[#0E643B] sm:text-[#0E643B] dark:bg-[#0F291E] dark:text-[#6EE7B7] sm:dark:bg-transparent"
                              : isCurrent
                                ? "border-[#FF4D00]/40 bg-[#FFF0E8] text-[#C93800] sm:text-[#C93800] dark:bg-[#2A180F] dark:text-[#FF8A5C] sm:dark:bg-transparent"
                                : "border-[#DDD6C9] bg-[#FAF8F4] text-[#6E6A62] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#8A857B] sm:dark:bg-transparent",
                          )}
                        >
                          <span
                            className={cn(
                              "relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border text-[12px] font-semibold",
                              st.done
                                ? "border-[#127A48] bg-[#127A48] text-white"
                                : isCurrent
                                  ? "border-[#FF4D00] bg-[#FF4D00] text-[#111111] ring-4 ring-[#FF4D00]/15"
                                  : "border-[#DDD6C9] bg-white text-[#6E6A62] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#8A857B]",
                            )}
                          >
                            {st.done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                          </span>
                          <span className="truncate">{st.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
              {report && report.total_amount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DDD6C9] bg-[#FAF8F4] px-5 py-3.5 text-[13px] tabular-nums dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                  <div className="flex flex-wrap items-center gap-4 text-[#6E6A62] dark:text-[#8A857B]">
                    <span>
                      Subtotal: <strong className="text-[#111111] dark:text-[#F5F2EC]">{formatINR(report.subtotal_amount)}</strong>
                    </span>
                    {report.total_discount_amount > 0 && (
                      <span className="text-[#127A48] dark:text-[#6EE7B7]">
                        Bulk/Special discount: <strong>−{formatINR(report.total_discount_amount)}</strong>
                      </span>
                    )}
                  </div>
                  <span className="font-display text-base font-bold text-[#111111] dark:text-[#C9F230]">
                    Verified total: {formatINR(report.total_amount)}
                  </span>
                </div>
              )}
            </Card>

            {/* Message + Credit & Policy Check */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>What the shop sent</CardTitle>
                  <CardDescription>Original message and extracted reading</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3.5">
                  {inboundMessages.map((msg) => {
                    const langChip = getLanguageChip(msg.detected_language);
                    const rawText = getMessageDisplayText(msg);
                    return (
                      <div key={msg.id} className="space-y-3 rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] p-4 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="neutral">{langChip.full}</Badge>
                          <span className="text-[12px] text-[#6E6A62] dark:text-[#8A857B]">
                            {formatDateTime(msg.timestamp)}
                          </span>
                        </div>

                        {msg.input_type === "image" && msg.media_filename && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={mediaUrl(msg.original_content)} alt="Handwritten order slip" className="max-h-56 w-full rounded-[4px] border border-[#DDD6C9] bg-white object-contain" />
                        )}
                        {msg.input_type === "audio" && msg.media_filename && (
                          <audio controls src={mediaUrl(msg.original_content)} className="w-full" />
                        )}
                        {msg.input_type === "pdf" && msg.media_filename && (
                          <a href={mediaUrl(msg.original_content)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#FF4D00] underline">
                            <FileText className="h-4 w-4" /> View Purchase Order PDF
                          </a>
                        )}

                        <p className={cn("whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[14.5px] leading-relaxed", hasIndicScript(rawText) && "font-indic")}>
                          {rawText}
                        </p>
                      </div>
                    );
                  })}

                  {outboundMessages.length > 0 && (
                    <div className="rounded-[5px] border border-[#111111] bg-[#111111] p-4 text-[#F5F2EC]">
                      <div className="mb-1.5 flex items-center gap-1.5 font-code text-[11px] font-semibold text-[#C9F230]">
                        <ShieldCheck className="h-4 w-4" /> Latest reply sent to retailer (safety-checked)
                      </div>
                      <p className={cn("whitespace-pre-wrap text-[13.5px] leading-relaxed", hasIndicScript(outboundMessages[outboundMessages.length - 1].original_content) && "font-indic")}>
                        {outboundMessages[outboundMessages.length - 1].original_content}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <CardTitle>Credit & rule checks</CardTitle>
                    <TooltipInfo text={TECHNICAL_TOOLTIPS.creditLimit} label="About credit checks" />
                  </div>
                  <Badge variant="neutral">
                    <ShieldCheck className="h-3 w-3" /> Rule check
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-4">
                  {report?.credit_check ? (
                    <div
                      className={cn(
                        "space-y-3 rounded-[5px] border p-4",
                        report.credit_check.passed
                          ? "border-[#127A48]/25 bg-[#E7F6EE]/70 dark:bg-[#0F291E]/50"
                          : "border-[#C92A2A]/30 bg-[#FDECEC] dark:bg-[#2B1314]",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold">Shop credit status</span>
                        <Badge variant={report.credit_check.passed ? "success" : "danger"} dot>
                          {report.credit_check.passed ? "Credit OK" : "Credit limit reached"}
                        </Badge>
                      </div>
                      <p className="text-[13.5px] text-[#45423C] dark:text-[#B8B3A8]">
                        {formatPlainCurrencyText(report.credit_check.reason)}
                      </p>
                      <div className="grid grid-cols-2 gap-3 border-t border-black/10 pt-3 text-[12.5px] tabular-nums dark:border-white/10">
                        <div>
                          <span className="text-[#6E6A62] dark:text-[#8A857B]">Credit limit</span>
                          <p className="font-semibold">{formatINR(report.credit_check.credit_limit)}</p>
                        </div>
                        <div>
                          <span className="text-[#6E6A62] dark:text-[#8A857B]">Unpaid dues</span>
                          <p className="font-semibold">{formatINR(report.credit_check.outstanding_amount)}</p>
                        </div>
                        <div>
                          <span className="text-[#6E6A62] dark:text-[#8A857B]">Available now</span>
                          <p className="font-semibold text-[#127A48] dark:text-[#6EE7B7]">
                            {formatINR(report.credit_check.available_credit)}
                          </p>
                        </div>
                        <div>
                          <span className="text-[#6E6A62] dark:text-[#8A857B]">After this order</span>
                          <p className="font-semibold">{formatINR(report.credit_check.projected_outstanding)}</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[13px] text-[#6E6A62]">Rule check report will appear once items are matched.</p>
                  )}

                  {order.clarification_questions_json && order.clarification_questions_json.length > 0 && (
                    <div className="space-y-2 rounded-[5px] border border-[#A65B00]/35 bg-[#FEF3DC] p-4 dark:bg-[#281F0D]">
                      <p className="text-[13.5px] font-semibold text-[#8F4D00] dark:text-[#FCD34D]">
                        Waiting for retailer clarification
                      </p>
                      {order.clarification_questions_json.map((q, idx) => (
                        <div key={idx} className="space-y-1 text-[12.5px]">
                          <p className="font-medium">
                            &ldquo;{q.mentioned_name || "Item"}&rdquo;: {formatPlainClarificationReason(q.reason)}
                          </p>
                          {q.candidates && q.candidates.length > 0 && (
                            <p className="text-[#45423C] dark:text-[#B8B3A8]">
                              Options: {q.candidates.map((c) => c.name).join(" · ")}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Matched Line Items */}
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <CardTitle>Matched items & pricing</CardTitle>
                  <TooltipInfo text={TECHNICAL_TOOLTIPS.matchConfidence} label="About match confidence" />
                </div>
                <button
                  type="button"
                  onClick={() => setShowTechnical((s) => !s)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#DDD6C9] px-2.5 text-[12.5px] font-medium text-[#45423C] transition-colors hover:border-[#111111] hover:text-[#111111] dark:border-[#2A2A26] dark:text-[#B8B3A8]"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>{showTechnical ? "Hide technical details" : "Show technical details"}</span>
                  {showTechnical ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              </CardHeader>

              <CardContent className="space-y-3.5">
                {order.items.map((item) => {
                  const strength = getMatchStrengthLabel(item.match_confidence);
                  const methodInfo = getMatchingMethodLabel(item.match_method);
                  const fulfilment = getStatusLabel(item.fulfilment_status);
                  return (
                    <div
                      key={item.id}
                      className="rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] p-4 dark:border-[#2A2A26] dark:bg-[#0B0B0A]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[15px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                              {item.product_name || "Needs matching"}
                            </span>
                            <Badge variant={methodInfo.isAi ? "ai" : "warning"}>
                              {methodInfo.isAi && <Sparkles className="h-3 w-3" />}
                              {methodInfo.label}
                            </Badge>
                            <Badge variant={fulfilment.tone} dot>{fulfilment.label}</Badge>
                          </div>
                          <p className="text-[13px] text-[#6E6A62] dark:text-[#8A857B]">
                            Shop wrote: <strong className="text-[#111111] dark:text-[#F5F2EC]">&ldquo;{item.mentioned_name}&rdquo;</strong>
                            {item.requested_unit ? ` (${item.requested_unit})` : ""} · Qty: {item.requested_quantity}
                            {item.sku && (
                              <>
                                {" "}
                                · <span className="font-code">{item.sku}</span>
                              </>
                            )}
                          </p>
                        </div>

                        <div className="text-left sm:text-right">
                          <p className="text-base font-bold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                            {item.line_total > 0 ? formatINR(item.line_total) : "Price pending"}
                          </p>
                          {item.unit_price > 0 && (
                            <p className="text-[12.5px] text-[#6E6A62] dark:text-[#8A857B]">
                              {formatINR(item.unit_price)} × {item.approved_quantity || item.requested_quantity}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-3.5 grid gap-2 sm:grid-cols-12 sm:items-center">
                        <div className="flex items-center justify-between gap-2 sm:col-span-4">
                          <Badge variant={strength.tone}>{strength.label}</Badge>
                          <span className="font-code text-[12.5px] font-semibold tabular-nums text-[#45423C] dark:text-[#B8B3A8]">
                            {Math.round(item.match_confidence * 100)}%
                          </span>
                        </div>
                        <div className="sm:col-span-8">
                          <ConfidenceBar confidence={item.match_confidence} />
                        </div>
                      </div>

                      {showTechnical && (
                        <div className="mt-3 space-y-2 border-t border-[#DDD6C9] pt-3 text-[12.5px] text-[#6E6A62] dark:border-[#2A2A26] dark:text-[#8A857B]">
                          <p>
                            <strong className="text-[#111111] dark:text-[#F5F2EC]">Raw method:</strong>{" "}
                            <span className="font-code">{item.match_method}</span>
                          </p>
                          {item.match_explanation && <p>{item.match_explanation}</p>}
                          {item.candidates_json && item.candidates_json.length > 0 && (
                            <div className="space-y-1">
                              {item.candidates_json.slice(0, 3).map((c) => (
                                <div key={c.sku} className="font-code">
                                  • {c.sku} — final {(c.final_confidence * 100).toFixed(0)}% (Stage 1{" "}
                                  {(c.stage1_similarity * 100).toFixed(0)}% / Stage 2{" "}
                                  {(c.rerank_score * 100).toFixed(0)}%)
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </CardContent>
              {report && report.total_amount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DDD6C9] bg-[#FAF8F4] px-5 py-3.5 text-[13px] tabular-nums dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                  <div className="flex flex-wrap items-center gap-4 text-[#45423C] dark:text-[#B8B3A8]">
                    <span>
                      Subtotal: <strong className="text-[#111111] dark:text-[#F5F2EC]">{formatINR(report.subtotal_amount)}</strong>
                    </span>
                    {report.total_discount_amount > 0 && (
                      <span className="text-[#127A48] dark:text-[#6EE7B7]">
                        Bulk/Special discount: <strong>−{formatINR(report.total_discount_amount)}</strong>
                      </span>
                    )}
                  </div>
                  <span className="font-display text-base font-bold text-[#111111] dark:text-[#C9F230]">
                    Verified total: {formatINR(report.total_amount)}
                  </span>
                </div>
              )}
            </Card>

            {(order.approval_logs.length > 0 || showTechnical) && (
              <div className="grid gap-6 lg:grid-cols-2">
                {order.approval_logs.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Human approval record</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {order.approval_logs.map((ap) => (
                        <div
                          key={ap.id}
                          className="flex items-start justify-between gap-3 rounded-[5px] border border-[#127A48]/25 bg-[#E7F6EE]/70 p-3.5 dark:bg-[#0F291E]/50"
                        >
                          <div className="space-y-1">
                            <p className="flex items-center gap-1.5 text-[13.5px] font-semibold">
                              <CheckCircle2 className="h-4 w-4 text-[#127A48]" />
                              {getStatusLabel(ap.action).label} by {ap.actor}
                            </p>
                            <p className="text-[12.5px] text-[#45423C] dark:text-[#B8B3A8]">
                              {getStatusLabel(ap.previous_status).label} → {getStatusLabel(ap.new_status).label}
                              {ap.notes ? ` · ${ap.notes}` : ""}
                            </p>
                          </div>
                          <span className="text-[12px] text-[#6E6A62]">{formatDateTime(ap.created_at)}</span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {showTechnical && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Technical safety & audit logs</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-[12.5px]">
                      {order.guard_logs.map((g) => (
                        <div key={g.id} className="rounded-[5px] border border-[#DDD6C9] p-3 dark:border-[#2A2A26]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold">
                              {g.guard_verdict === "PASSED" ? (
                                <ShieldCheck className="h-4 w-4 text-[#127A48]" />
                              ) : (
                                <ShieldX className="h-4 w-4 text-[#A65B00]" />
                              )}
                              {g.guard_verdict}
                            </span>
                            <span className="font-code text-[#6E6A62]">{g.model_or_provider}</span>
                          </div>
                          <p className="mt-1 text-[#6E6A62]">{g.guard_reason}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </div>
        )
      )}
    </AppShell>
  );
}
