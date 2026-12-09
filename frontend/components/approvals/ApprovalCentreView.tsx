"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  Minus,
  PauseCircle,
  Plus,
  Sparkles,
  XCircle,
} from "lucide-react";
import { EmptyState } from "@/components/guidance/EmptyState";
import { PageHintBanner } from "@/components/guidance/PageHintBanner";
import { AppShell } from "@/components/shared/AppShell";
import { ApprovalSuccessBurst } from "@/components/ui/motion";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  ConfirmModal,
  SkeletonCard,
  Textarea,
  useToast,
} from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useUiI18n } from "@/lib/i18n";
import {
  formatPlainCurrencyText,
  getLanguageChip,
  getMatchStrengthLabel,
  getStatusLabel,
} from "@/lib/labels";
import { cn, formatDateTime, formatINR, getMessageDisplayText, hasIndicScript } from "@/lib/utils";
import type { OrderDetail } from "@/types";

export function ApprovalCentreView() {
  const reduced = useReducedMotion();
  const { t } = useUiI18n();
  const { pushToast } = useToast();

  const [queueOrders, setQueueOrders] = useState<OrderDetail[]>([]);
  const [qtyEdits, setQtyEdits] = useState<Record<string, Record<number, number>>>({});
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [justApprovedOrderId, setJustApprovedOrderId] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    mode: "approve" | "reject" | "hold";
    order: OrderDetail | null;
    notes: string;
  }>({ open: false, mode: "approve", order: null, notes: "" });

  const loadQueue = useCallback(async () => {
    try {
      const [pending, held] = await Promise.all([
        api.listOrders({ status: "PENDING_APPROVAL" }),
        api.listOrders({ status: "HELD" }),
      ]);
      const summaries = [...pending, ...held];
      const details = await Promise.all(summaries.map((s) => api.getOrder(s.order_id)));
      setQueueOrders(details);

      const initialEdits: Record<string, Record<number, number>> = {};
      for (const ord of details) {
        initialEdits[ord.order_id] = {};
        for (const it of ord.items) {
          initialEdits[ord.order_id][it.id] = it.approved_quantity || it.requested_quantity;
        }
      }
      setQtyEdits(initialEdits);
      setConnectionError(null);
    } catch (err) {
      setConnectionError(err instanceof Error ? err.message : "Failed to load approval queue");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [pending, held] = await Promise.all([
          api.listOrders({ status: "PENDING_APPROVAL" }),
          api.listOrders({ status: "HELD" }),
        ]);
        const summaries = [...pending, ...held];
        const details = await Promise.all(summaries.map((s) => api.getOrder(s.order_id)));
        if (cancelled) return;
        setQueueOrders(details);

        const initialEdits: Record<string, Record<number, number>> = {};
        for (const ord of details) {
          initialEdits[ord.order_id] = {};
          for (const it of ord.items) {
            initialEdits[ord.order_id][it.id] = it.approved_quantity || it.requested_quantity;
          }
        }
        setQtyEdits(initialEdits);
        setConnectionError(null);
      } catch (err) {
        if (!cancelled) {
          setConnectionError(err instanceof Error ? err.message : "Failed to load approval queue");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setItemQty = (orderId: string, itemId: number, val: number) => {
    setQtyEdits((prev) => ({
      ...prev,
      [orderId]: {
        ...(prev[orderId] || {}),
        [itemId]: Math.max(0, val),
      },
    }));
  };

  const executeConfirmedAction = async () => {
    const { order, mode, notes } = confirmState;
    if (!order) return;
    setSubmitting(true);
    setActionError(null);
    try {
      if (mode === "approve") {
        const edits = order.items.map((it) => ({
          order_item_id: it.id,
          approved_quantity: qtyEdits[order.order_id]?.[it.id] ?? it.approved_quantity,
        }));
        await api.approveOrder(order.order_id, {
          actor: "wholesaler_admin",
          notes: notes.trim() || undefined,
          items: edits,
          confirmed: true,
        });
        setConfirmState({ open: false, mode: "approve", order: null, notes: "" });
        setJustApprovedOrderId(order.order_id);
        pushToast(`Order ${order.order_id} approved & stock reserved`);
        setTimeout(() => {
          setJustApprovedOrderId(null);
          void loadQueue();
        }, 1200);
      } else {
        await api.rejectOrder(order.order_id, {
          actor: "wholesaler_admin",
          reason:
            notes.trim() ||
            (mode === "hold" ? "Placed on manual hold by wholesaler." : "Rejected by wholesaler."),
          hold_instead: mode === "hold",
          confirmed: true,
        });
        setConfirmState({ open: false, mode: "approve", order: null, notes: "" });
        pushToast(
          mode === "hold" ? `Order ${order.order_id} placed on hold` : `Order ${order.order_id} rejected`,
          "warning",
        );
        await loadQueue();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed");
      setConfirmState({ open: false, mode: "approve", order: null, notes: "" });
      await loadQueue();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Approval Centre"
      subtitle="Verify matched SKUs alongside original messages, adjust quantities, and commit dispatch"
      connectionError={connectionError}
      onWsEvent={() => void loadQueue()}
    >
      <PageHintBanner
        pageKey="approvals"
        hint="AI never confirms bills or reserves stock on its own. Review each order here and click Approve when ready."
      />

      {actionError && (
        <div className="mb-5 rounded-[6px] border border-[#C92A2A]/30 bg-[#FDECEC] px-4 py-3 text-sm font-medium text-[#A82020] dark:bg-[#2B1314] dark:text-[#FCA5A5]">
          {actionError}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : queueOrders.length === 0 ? (
        <EmptyState
          title={t("allCaughtUp")}
          description="No orders are waiting for your approval or credit review. Send a sample order in the Retailer Simulator to test approving one."
          actionLabel={t("trySampleBtn")}
          actionHref="/simulator"
        />
      ) : (
        <div className="space-y-5">
          {/* Queue Summary Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="border-t-2 border-t-[#111111] dark:border-t-[#F5F2EC]">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="font-code text-[11px] uppercase tracking-[0.08em] text-[#6E6A62] dark:text-[#8A857B]">
                    Total awaiting sign-off
                  </p>
                  <p className="font-display mt-1 text-2xl font-bold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                    {queueOrders.length}
                  </p>
                </div>
                <Badge variant="ai" dot>Queue active</Badge>
              </CardContent>
            </Card>
            <Card className="border-t-2 border-t-[#127A48]">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="font-code text-[11px] uppercase tracking-[0.08em] text-[#6E6A62] dark:text-[#8A857B]">
                    Ready to approve
                  </p>
                  <p className="font-display mt-1 text-2xl font-bold tabular-nums text-[#127A48] dark:text-[#6EE7B7]">
                    {queueOrders.filter((o) => o.status === "PENDING_APPROVAL").length}
                  </p>
                </div>
                <Badge variant="success">Passed rules</Badge>
              </CardContent>
            </Card>
            <Card className="border-t-2 border-t-[#C92A2A]">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="font-code text-[11px] uppercase tracking-[0.08em] text-[#6E6A62] dark:text-[#8A857B]">
                    On hold (needs review)
                  </p>
                  <p className="font-display mt-1 text-2xl font-bold tabular-nums text-[#C92A2A] dark:text-[#FCA5A5]">
                    {queueOrders.filter((o) => o.status === "HELD").length}
                  </p>
                </div>
                <Badge variant="danger">Rule alert</Badge>
              </CardContent>
            </Card>
          </div>

          <AnimatePresence>
            {queueOrders.map((ord) => {
              const report = ord.validation_report_json;
              const statusInfo = getStatusLabel(ord.status);
              const inbound = ord.messages.filter((m) => m.direction === "inbound");
              const isJustApproved = justApprovedOrderId === ord.order_id;
              const liveTotal = ord.items.reduce((sum, it) => {
                const q = qtyEdits[ord.order_id]?.[it.id] ?? it.approved_quantity;
                return sum + q * it.unit_price;
              }, 0);

              return (
                <motion.div
                  key={ord.order_id}
                  layout={!reduced}
                  exit={reduced ? undefined : { opacity: 0, height: 0, marginBottom: 0 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                >
                  {isJustApproved ? (
                    <ApprovalSuccessBurst active />
                  ) : (
                    <Card className={cn(ord.status === "HELD" && "border-l-[3px] border-l-[#C92A2A]")}>
                      <CardHeader className="flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-[17px] font-bold text-[#111111] dark:text-[#F5F2EC]">
                              {ord.shop_name || ord.retailer_name}
                            </span>
                            <Badge variant={statusInfo.tone} dot>{statusInfo.label}</Badge>
                          </div>
                          <p className="text-[12.5px] text-[#6E6A62] dark:text-[#8A857B]">
                            <Link href={`/orders/${ord.order_id}`} className="font-code font-semibold text-[#FF4D00] hover:underline">
                              {ord.order_id}
                            </Link>
                            {" · "}Received {formatDateTime(ord.created_at)}
                          </p>
                        </div>

                        <div className="text-left sm:text-right">
                          <p className="font-code text-[11px] uppercase tracking-[0.08em] text-[#6E6A62] dark:text-[#8A857B]">
                            Total after your edits
                          </p>
                          <p className="font-display text-2xl font-bold tabular-nums text-[#111111] dark:text-[#C9F230]">
                            {formatINR(ord.items.length > 0 ? liveTotal : ord.total_amount)}
                          </p>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-5">
                        <div className="grid gap-5 lg:grid-cols-12">
                          {/* Left: Original Message + Credit Check */}
                          <div className="space-y-3.5 lg:col-span-5">
                            <div className="rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] p-4 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                              <p className="font-code mb-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#6E6A62] dark:text-[#8A857B]">
                                Original shop message
                              </p>
                              {inbound.length > 0 ? (
                                inbound.map((m) => {
                                  const raw = getMessageDisplayText(m);
                                  return (
                                    <div key={m.id} className="space-y-2">
                                      <Badge variant="neutral">{getLanguageChip(m.detected_language).full}</Badge>
                                      <p className={cn("whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[14px] leading-relaxed", hasIndicScript(raw) && "font-indic")}>
                                        {raw}
                                      </p>
                                    </div>
                                  );
                                })
                              ) : (
                                <p className="text-[13px] text-[#6E6A62]">Parsed from uploaded purchase order.</p>
                              )}
                            </div>

                            {report && (
                              <div
                                className={cn(
                                  "rounded-[5px] border p-4 text-[13px]",
                                  ord.status === "HELD" || !report.credit_check.passed
                                    ? "border-[#C92A2A]/30 bg-[#FDECEC] text-[#A82020] dark:bg-[#2B1314] dark:text-[#FCA5A5]"
                                    : "border-[#127A48]/25 bg-[#E7F6EE]/80 text-[#0E643B] dark:bg-[#0F291E]/60 dark:text-[#6EE7B7]",
                                )}
                              >
                                <div className="flex items-start gap-2 font-semibold">
                                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                  <span>{formatPlainCurrencyText(ord.hold_reason || report.credit_check.reason)}</span>
                                </div>
                                <p className="mt-2 text-[12px] opacity-90">
                                  Available credit: {formatINR(report.credit_check.available_credit)} · Limit:{" "}
                                  {formatINR(report.credit_check.credit_limit)} · Unpaid dues:{" "}
                                  {formatINR(report.credit_check.outstanding_amount)}
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Right: Matched Line Items + Qty Editor */}
                          <div className="space-y-3 lg:col-span-7">
                            <p className="font-code flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#C93800] dark:text-[#FF8A5C]">
                              <Sparkles className="h-3.5 w-3.5" />
                              Order understood by AI (adjust quantities if needed)
                            </p>

                            <div className="space-y-2.5">
                              {ord.items.map((it) => {
                                const editedQty = qtyEdits[ord.order_id]?.[it.id] ?? it.approved_quantity;
                                const matchStrength = getMatchStrengthLabel(it.match_confidence);
                                const stockItem = report?.inventory_checks.find(
                                  (inv) =>
                                    (inv.product_id && inv.product_id === it.product_id) ||
                                    inv.mentioned_name === it.mentioned_name,
                                );
                                return (
                                  <div
                                    key={it.id}
                                    className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-[#DDD6C9] bg-white p-3.5 dark:border-[#2A2A26] dark:bg-[#0B0B0A]"
                                  >
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <p className="text-[14px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                                        {it.product_name || it.mentioned_name}
                                      </p>
                                      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#6E6A62] dark:text-[#8A857B]">
                                        <span className="font-code">{it.sku || "Needs match"}</span>
                                        <span>· Rate {formatINR(it.unit_price)}</span>
                                        {stockItem && (
                                          <span
                                            className={cn(
                                              "font-medium tabular-nums",
                                              stockItem.status === "AVAILABLE"
                                                ? "text-[#127A48] dark:text-[#6EE7B7]"
                                                : "text-[#A65B00] dark:text-[#FCD34D]",
                                            )}
                                          >
                                            · Stock: {stockItem.available_stock}
                                          </span>
                                        )}
                                        <Badge variant={matchStrength.tone}>{matchStrength.label}</Badge>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-3">
                                      <div>
                                        <label
                                          htmlFor={`qty-${ord.order_id}-${it.id}`}
                                          className="mb-1 block text-[11.5px] text-[#6E6A62] dark:text-[#8A857B]"
                                        >
                                          Approved qty
                                        </label>
                                        <div className="inline-flex items-center rounded-[4px] border border-[#111111] bg-[#FAF8F4] p-0.5 dark:border-[#3F3E39] dark:bg-[#141413]">
                                          <button
                                            type="button"
                                            aria-label={`Decrease quantity for ${it.product_name || it.mentioned_name}`}
                                            onClick={() => setItemQty(ord.order_id, it.id, Math.max(0, editedQty - 1))}
                                            className="flex h-8 w-8 items-center justify-center rounded-[3px] text-[#45423C] transition-colors hover:bg-white hover:text-[#111111] dark:hover:bg-[#1E1E1B]"
                                          >
                                            <Minus className="h-3.5 w-3.5" />
                                          </button>
                                          <input
                                            id={`qty-${ord.order_id}-${it.id}`}
                                            type="number"
                                            min={0}
                                            value={editedQty}
                                            onChange={(e) => setItemQty(ord.order_id, it.id, Number(e.target.value))}
                                            className="w-14 bg-transparent text-center font-code text-sm font-bold text-[#111111] tabular-nums focus:outline-none dark:text-[#F5F2EC]"
                                          />
                                          <button
                                            type="button"
                                            aria-label={`Increase quantity for ${it.product_name || it.mentioned_name}`}
                                            onClick={() => setItemQty(ord.order_id, it.id, editedQty + 1)}
                                            className="flex h-8 w-8 items-center justify-center rounded-[3px] text-[#45423C] transition-colors hover:bg-white hover:text-[#111111] dark:hover:bg-[#1E1E1B]"
                                          >
                                            <Plus className="h-3.5 w-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                      <div className="min-w-[88px] text-right">
                                        <span className="block text-[11.5px] text-[#6E6A62] dark:text-[#8A857B]">Line total</span>
                                        <span className="text-[14px] font-bold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                                          {formatINR(editedQty * it.unit_price)}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Action Bar */}
                        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#DDD6C9] pt-4 dark:border-[#2A2A26]">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setConfirmState({ open: true, mode: "hold", order: ord, notes: ord.hold_reason || "" })
                            }
                          >
                            <PauseCircle className="h-4 w-4" />
                            {t("holdOrder")}
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => setConfirmState({ open: true, mode: "reject", order: ord, notes: "" })}
                          >
                            <XCircle className="h-4 w-4" />
                            {t("rejectOrder")}
                          </Button>
                          <Button
                            variant="emerald"
                            size="md"
                            onClick={() => setConfirmState({ open: true, mode: "approve", order: ord, notes: "" })}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            {t("approveAndCommit")}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      <ConfirmModal
        open={confirmState.open}
        title={
          confirmState.mode === "approve"
            ? `Approve order for ${confirmState.order?.shop_name || confirmState.order?.order_id}?`
            : confirmState.mode === "hold"
              ? `Put ${confirmState.order?.order_id} on hold?`
              : `Reject ${confirmState.order?.order_id}?`
        }
        description={
          confirmState.mode === "approve"
            ? "OrderSathhi will recheck live stock and credit rules, reserve stock in your godown, update the retailer's balance, and send a safety-checked confirmation message."
            : "Your decision will be saved and a safety-checked message will be sent to the retailer."
        }
        confirmLabel={
          confirmState.mode === "approve"
            ? "Yes, approve & reserve stock"
            : confirmState.mode === "hold"
              ? "Yes, place on hold"
              : "Yes, reject order"
        }
        confirmVariant={confirmState.mode === "reject" ? "danger" : confirmState.mode === "approve" ? "emerald" : "primary"}
        loading={submitting}
        onCancel={() => setConfirmState({ open: false, mode: "approve", order: null, notes: "" })}
        onConfirm={() => void executeConfirmedAction()}
      >
        <div className="space-y-1.5 text-sm">
          <label className="font-medium text-[#111111] dark:text-[#F5F2EC]">
            {confirmState.mode === "approve" ? "Dispatch note (optional)" : "Reason (shown in history)"}
          </label>
          <Textarea
            rows={3}
            value={confirmState.notes}
            onChange={(e) => setConfirmState((s) => ({ ...s, notes: e.target.value }))}
            placeholder={
              confirmState.mode === "approve"
                ? "e.g. Approved for morning van dispatch"
                : "e.g. Credit limit exceeded — please clear old dues first"
            }
          />
        </div>
      </ConfirmModal>
    </AppShell>
  );
}
