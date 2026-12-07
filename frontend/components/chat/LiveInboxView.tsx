"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Code2,
  FileText,
  Image as ImageIcon,
  MessageSquareText,
  Mic,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { EmptyState } from "@/components/guidance/EmptyState";
import { PageHintBanner } from "@/components/guidance/PageHintBanner";
import { AppShell } from "@/components/shared/AppShell";
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
  SkeletonRow,
  TooltipInfo,
  buttonClasses,
  useToast,
} from "@/components/ui/primitives";
import { api, mediaUrl } from "@/lib/api";
import {
  TECHNICAL_TOOLTIPS,
  getLanguageChip,
  getProviderLabel,
  getStatusLabel,
} from "@/lib/labels";
import {
  cn,
  formatDateTime,
  formatINR,
  formatOrderTotal,
  formatRelativeTime,
  getMessageDisplayText,
  hasIndicScript,
} from "@/lib/utils";
import type { Message, MessageProcessResponse, OrderSummary, Retailer } from "@/types";

function MessageTypeIcon({ type }: { type: Message["input_type"] }) {
  switch (type) {
    case "audio":
      return <Mic className="h-3.5 w-3.5" />;
    case "image":
      return <ImageIcon className="h-3.5 w-3.5" />;
    case "pdf":
      return <FileText className="h-3.5 w-3.5" />;
    default:
      return <MessageSquareText className="h-3.5 w-3.5" />;
  }
}

export function LiveInboxView() {
  const { pushToast } = useToast();
  const [retailers, setRetailers] = useState<Retailer[]>([]);
  const [allMessages, setAllMessages] = useState<Message[]>([]);
  const [allOrders, setAllOrders] = useState<OrderSummary[]>([]);
  const [retailerSearch, setRetailerSearch] = useState("");
  const [selectedRetailerId, setSelectedRetailerId] = useState<string>("");
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [languageHint, setLanguageHint] = useState("auto");
  const [uploadKind, setUploadKind] = useState<"audio" | "image" | "pdf">("image");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [latestResponse, setLatestResponse] = useState<MessageProcessResponse | null>(null);
  const [clarifyOrderId, setClarifyOrderId] = useState<string | null>(null);
  const [expandedMessages, setExpandedMessages] = useState<Record<string, boolean>>({});
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const loadRetailers = useCallback(async () => {
    try {
      const [list, msgs, ords] = await Promise.all([
        api.listRetailers(),
        api.listMessages(),
        api.listOrders(),
      ]);
      setRetailers(list);
      setAllMessages(msgs);
      setAllOrders(ords);
      const queryRetailer =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("retailer")
          : null;
      if (queryRetailer && list.some((r) => r.id === queryRetailer)) {
        setSelectedRetailerId(queryRetailer);
        setMobileShowChat(true);
      } else {
        setSelectedRetailerId((prev) => prev || list[0]?.id || "");
      }
      setConnectionError(null);
    } catch (err) {
      setConnectionError(err instanceof Error ? err.message : "Failed to load retailers");
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadThread = useCallback(async (rid: string) => {
    if (!rid) return;
    setLoadingThread(true);
    try {
      const [msgs, ords, previewMsgs, previewOrds] = await Promise.all([
        api.listMessages(rid),
        api.listOrders({ retailer_id: rid }),
        api.listMessages(),
        api.listOrders(),
      ]);
      setMessages(msgs);
      setOrders(ords);
      setAllMessages(previewMsgs);
      setAllOrders(previewOrds);
      setConnectionError(null);
    } catch (err) {
      setConnectionError(err instanceof Error ? err.message : "Failed to load conversation");
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [list, msgs, ords] = await Promise.all([
          api.listRetailers(),
          api.listMessages(),
          api.listOrders(),
        ]);
        if (cancelled) return;
        setRetailers(list);
        setAllMessages(msgs);
        setAllOrders(ords);
        const queryRetailer =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("retailer")
            : null;
        if (queryRetailer && list.some((r) => r.id === queryRetailer)) {
          setSelectedRetailerId(queryRetailer);
          setMobileShowChat(true);
        } else {
          setSelectedRetailerId((prev) => prev || list[0]?.id || "");
        }
        setConnectionError(null);
      } catch (err) {
        if (!cancelled) {
          setConnectionError(err instanceof Error ? err.message : "Failed to load retailers");
        }
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedRetailerId) return;
    let cancelled = false;
    (async () => {
      try {
        const [msgs, ords] = await Promise.all([
          api.listMessages(selectedRetailerId),
          api.listOrders({ retailer_id: selectedRetailerId }),
        ]);
        if (!cancelled) {
          setMessages(msgs);
          setOrders(ords);
          setConnectionError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setConnectionError(err instanceof Error ? err.message : "Failed to load conversation");
        }
      } finally {
        if (!cancelled) setLoadingThread(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedRetailerId]);

  const filteredRetailers = useMemo(() => {
    const q = retailerSearch.trim().toLowerCase();
    if (!q) return retailers;
    return retailers.filter(
      (r) =>
        r.shop_name.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q),
    );
  }, [retailers, retailerSearch]);

  const retailerPreviews = useMemo(() => {
    const map = new Map<string, { lastMessage?: Message; latestOrder?: OrderSummary }>();
    for (const msg of allMessages) {
      const cur = map.get(msg.retailer_id) || {};
      if (!cur.lastMessage || new Date(msg.timestamp) > new Date(cur.lastMessage.timestamp)) {
        cur.lastMessage = msg;
      }
      map.set(msg.retailer_id, cur);
    }
    for (const ord of allOrders) {
      const cur = map.get(ord.retailer_id) || {};
      if (!cur.latestOrder || new Date(ord.created_at) > new Date(cur.latestOrder.created_at)) {
        cur.latestOrder = ord;
      }
      map.set(ord.retailer_id, cur);
    }
    return map;
  }, [allMessages, allOrders]);

  const activeRetailer = useMemo(
    () => retailers.find((r) => r.id === selectedRetailerId) || null,
    [retailers, selectedRetailerId],
  );

  const activeClarificationOrder = useMemo(
    () => (orders[0]?.status === "NEEDS_CLARIFICATION" ? orders[0] : null),
    [orders],
  );

  const isClarifyingActive = Boolean(
    activeClarificationOrder && clarifyOrderId === activeClarificationOrder.order_id,
  );

  const latestExtraction = useMemo(() => {
    if (latestResponse?.message?.extracted_payload_json) {
      return latestResponse.message.extracted_payload_json;
    }
    const lastIn = [...messages].reverse().find((m) => m.direction === "inbound" && m.extracted_payload_json);
    return lastIn?.extracted_payload_json || null;
  }, [latestResponse, messages]);

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRetailerId || !textInput.trim()) return;
    setSending(true);
    setError(null);
    try {
      const hint = languageHint === "auto" ? undefined : languageHint;
      let res: MessageProcessResponse;
      if (isClarifyingActive && activeClarificationOrder && textInput.trim().length < 120) {
        res = await api.clarifyOrder(activeClarificationOrder.order_id, {
          retailer_id: selectedRetailerId,
          message_text: textInput.trim(),
          language_hint: hint,
        });
      } else {
        res = await api.sendTextMessage({
          retailer_id: selectedRetailerId,
          text: textInput.trim(),
          language_hint: hint,
        });
      }
      setLatestResponse(res);
      if (res.order?.status === "NEEDS_CLARIFICATION") {
        setClarifyOrderId(res.order.order_id);
      } else {
        setClarifyOrderId(null);
      }
      setTextInput("");
      await loadThread(selectedRetailerId);
      if (res.provider_status?.unavailable_reason) {
        pushToast(String(res.provider_status.unavailable_reason), "warning");
      } else {
        pushToast(
          res.order
            ? `Order ${res.order.order_id} (${getStatusLabel(res.order.status).label})`
            : "Message processed",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message");
      pushToast("Could not send message", "danger");
    } finally {
      setSending(false);
    }
  };

  const handleSendFile = async () => {
    if (!selectedRetailerId || !selectedFile) return;
    setSending(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("retailer_id", selectedRetailerId);
      fd.append("input_type", uploadKind);
      if (languageHint !== "auto") {
        fd.append("language_hint", languageHint);
      }
      fd.append("file", selectedFile);
      const res = await api.sendFileMessage(fd);
      setLatestResponse(res);
      if (res.order?.status === "NEEDS_CLARIFICATION") {
        setClarifyOrderId(res.order.order_id);
      } else {
        setClarifyOrderId(null);
      }
      setSelectedFile(null);
      await loadThread(selectedRetailerId);
      if (res.provider_status?.unavailable_reason) {
        pushToast(String(res.provider_status.unavailable_reason), "warning");
      } else {
        pushToast("Attachment processed safely");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload attachment");
      pushToast("Upload failed", "danger");
    } finally {
      setSending(false);
    }
  };

  const handleRetryMessage = async (msgId: string) => {
    if (!selectedRetailerId) return;
    setRetryingId(msgId);
    setError(null);
    try {
      const res = await api.retryMessage(msgId);
      setLatestResponse(res);
      if (res.order?.status === "NEEDS_CLARIFICATION") {
        setClarifyOrderId(res.order.order_id);
      } else {
        setClarifyOrderId(null);
      }
      await loadThread(selectedRetailerId);
      if (res.provider_status?.unavailable_reason) {
        pushToast(String(res.provider_status.unavailable_reason), "warning");
      } else if (res.order) {
        pushToast(`Retried successfully — ${res.order.order_id}`);
      } else {
        pushToast("Message retried");
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Retry failed", "danger");
    } finally {
      setRetryingId(null);
    }
  };

  const parsedItemsFromPayload = (payload?: Record<string, unknown> | null) => {
    if (!payload || !Array.isArray(payload.items)) return [];
    return payload.items as Array<{
      mentioned_name?: string;
      quantity?: number | null;
      unit?: string | null;
      brand?: string | null;
      pack_size?: string | null;
    }>;
  };

  return (
    <AppShell
      title="Live Inbox"
      subtitle="Retailer conversations across Bengali, Hindi, and English texts, voice notes, photos, and PDFs"
      connectionError={connectionError}
      onWsEvent={() => {
        if (selectedRetailerId) {
          void loadThread(selectedRetailerId);
        } else {
          void loadRetailers();
        }
      }}
    >
      <PageHintBanner
        pageKey="inbox"
        hint="Select a shop on the left to read messages, view AI-extracted line items, retry paused messages, or send replies."
      />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Pane: Shop List */}
        <Card className={cn("flex min-w-0 flex-col overflow-hidden lg:col-span-4 lg:h-[680px]", mobileShowChat ? "hidden lg:flex" : "flex")}>
          <div className="space-y-3 border-b border-[#E9EAF0] px-4 py-3.5 dark:border-[#272B3D]">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                  Retailer shops
                </h2>
                <p className="text-[12.5px] text-[#737789] dark:text-[#8B90A3]">
                  {retailers.length} registered accounts
                </p>
              </div>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#737789]" />
              <Input
                value={retailerSearch}
                onChange={(e) => setRetailerSearch(e.target.value)}
                placeholder="Filter shops..."
                className="min-h-[36px] bg-[#F5F6FA] py-1.5 pl-8.5 text-[13px]"
              />
            </div>
          </div>

          <div className="flex-1 divide-y divide-[#E9EAF0] overflow-y-auto dark:divide-[#272B3D]">
            {loadingList ? (
              <div className="p-4">
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
              </div>
            ) : filteredRetailers.length === 0 ? (
              <p className="p-5 text-center text-[13px] text-[#737789]">No matching shops.</p>
            ) : (
              filteredRetailers.map((r) => {
                const selected = selectedRetailerId === r.id;
                const langChip = getLanguageChip(r.preferred_language);
                const preview = retailerPreviews.get(r.id);
                const lastMsg = preview?.lastMessage;
                const latestOrd = preview?.latestOrder;
                const previewText = lastMsg
                  ? getMessageDisplayText(lastMsg)
                  : `${r.name} · No messages yet`;
                const initials = r.shop_name
                  .split(" ")
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join("")
                  .toUpperCase();
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      if (selectedRetailerId !== r.id) setLoadingThread(true);
                      setSelectedRetailerId(r.id);
                      setClarifyOrderId(null);
                      setLatestResponse(null);
                      setMobileShowChat(true);
                    }}
                    className={cn(
                      "flex min-h-[76px] w-full items-start gap-3 px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#625BDB]",
                      selected
                        ? "bg-[#F0EFFF]/80 dark:bg-[#232145]"
                        : "hover:bg-[#F7F8FC] dark:hover:bg-[#1E2232]",
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold",
                        selected
                          ? "bg-[#625BDB] text-white dark:bg-[#837AF4]"
                          : "bg-[#F5F6FA] text-[#171923] dark:bg-[#1E2232] dark:text-[#B6BAC9]",
                      )}
                    >
                      {initials}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13.5px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                          {r.shop_name}
                        </span>
                        <span className="shrink-0 text-[11px] text-[#737789] dark:text-[#8B90A3]">
                          {lastMsg ? formatRelativeTime(lastMsg.timestamp) : langChip.short}
                        </span>
                      </div>
                      <p
                        className={cn(
                          "truncate text-[12.5px] text-[#52576A] dark:text-[#B6BAC9]",
                          hasIndicScript(previewText) && "font-indic",
                        )}
                      >
                        {lastMsg?.direction === "outbound" ? "You: " : ""}
                        {previewText}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <Badge variant="neutral" className="px-2 py-0 text-[11px]">
                          {langChip.short}
                        </Badge>
                        {latestOrd ? (
                          <Badge
                            variant={getStatusLabel(latestOrd.status).tone}
                            dot
                            className="px-2 py-0 text-[11px]"
                          >
                            {getStatusLabel(latestOrd.status).label}
                          </Badge>
                        ) : (
                          <span className="text-[11px] text-[#737789] dark:text-[#8B90A3]">
                            Avail {formatINR(r.available_credit)}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Right Pane: Active Conversation */}
        <Card
          className={cn(
            "flex h-[680px] min-w-0 flex-col overflow-hidden lg:col-span-8",
            mobileShowChat ? "flex" : "hidden lg:flex",
          )}
        >
          {/* Chat Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9EAF0] bg-white px-5 py-3.5 dark:border-[#272B3D] dark:bg-[#161925]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileShowChat(false)}
                aria-label="Back to retailer list"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E9EAF0] text-[#171923] lg:hidden dark:border-[#272B3D] dark:text-[#F1F2F7]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div>
                <h2 className="font-display text-[15px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                  {activeRetailer?.shop_name || "Select a shop"}
                </h2>
                <p className="text-[12.5px] text-[#737789] dark:text-[#8B90A3]">
                  {activeRetailer
                    ? `${activeRetailer.phone} · ${getLanguageChip(activeRetailer.preferred_language).full} · Avail credit ${formatINR(activeRetailer.available_credit)}`
                    : "Pick a retailer from the left"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeClarificationOrder && (
                <button
                  type="button"
                  onClick={() =>
                    setClarifyOrderId(isClarifyingActive ? null : activeClarificationOrder.order_id)
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium transition-colors",
                    isClarifyingActive
                      ? "border-[#E5A33D]/50 bg-[#FEF8EC] text-[#9C6610] dark:bg-[#2A2112] dark:text-[#FCD34D]"
                      : "border-[#E9EAF0] bg-[#F5F6FA] text-[#52576A] hover:border-[#625BDB]/40 dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#B6BAC9]",
                  )}
                >
                  {isClarifyingActive
                    ? `Clarifying ${activeClarificationOrder.order_id} (switch to new order)`
                    : `Clarify ${activeClarificationOrder.order_id}`}
                </button>
              )}
              {orders[0] && (
                <Link
                  href={`/orders/${orders[0].order_id}`}
                  className={buttonClasses({ variant: "outline", size: "sm" })}
                >
                  Latest order ({getStatusLabel(orders[0].status).label})
                </Link>
              )}
            </div>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 space-y-3.5 overflow-y-auto bg-[#F7F8FC] p-4 sm:p-5 dark:bg-[#0F111A]">
            {loadingThread && messages.length === 0 ? (
              <div className="space-y-3">
                <SkeletonRow />
                <SkeletonRow />
              </div>
            ) : messages.length === 0 ? (
              <EmptyState
                title="No messages with this shop yet"
                description="Type a Bengali, Hindi, or English wholesale request below, or upload a handwritten slip photo, voice note, or PDF."
              />
            ) : (
              messages.map((m) => {
                const isOutbound = m.direction === "outbound";
                const rawBody = getMessageDisplayText(m);
                const isLong = rawBody.length > 340;
                const expanded = Boolean(expandedMessages[m.id]);
                const shownBody = isLong && !expanded ? `${rawBody.slice(0, 340)}…` : rawBody;
                const parsedItems = !isOutbound ? parsedItemsFromPayload(m.extracted_payload_json) : [];
                const langChip = getLanguageChip(m.detected_language);
                const statusInfo = getStatusLabel(m.processing_status);
                const canRetry =
                  !isOutbound &&
                  !m.order_id &&
                  (m.processing_status === "RETRYABLE_FAILURE" || m.processing_status === "FAILED");

                return (
                  <div key={m.id} className={cn("flex", isOutbound ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "max-w-[92%] rounded-xl border px-4 py-3 shadow-2xs sm:max-w-[78%]",
                        isOutbound
                          ? "rounded-br-xs border-[#625BDB]/20 bg-[#F0EFFF] text-[#171923] dark:border-[#837AF4]/30 dark:bg-[#232145] dark:text-[#F1F2F7]"
                          : "rounded-bl-xs border-[#E9EAF0] bg-white text-[#171923] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#F1F2F7]",
                      )}
                    >
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold">
                          <MessageTypeIcon type={m.input_type} />
                          {isOutbound ? "OrderSaathi" : activeRetailer?.name || "Retailer"}
                        </span>
                        <Badge variant="neutral">{langChip.short}</Badge>
                        {isOutbound ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-2 py-0.5 text-[12px] font-medium text-[#16A36A] dark:bg-black/25 dark:text-[#6EE7B7]">
                            <ShieldCheck className="h-3 w-3" />
                            {statusInfo.label}
                          </span>
                        ) : (
                          m.processing_status !== "PROCESSED" && (
                            <Badge variant={statusInfo.tone}>{statusInfo.label}</Badge>
                          )
                        )}
                      </div>

                      {m.input_type === "image" && m.media_filename && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={mediaUrl(m.original_content)}
                          alt="Uploaded handwritten order slip"
                          className="mb-3 max-h-56 rounded-lg border border-[#E9EAF0] bg-white object-contain"
                        />
                      )}
                      {m.input_type === "audio" && m.media_filename && (
                        <audio controls src={mediaUrl(m.original_content)} className="mb-3 w-full max-w-xs" />
                      )}
                      {m.input_type === "pdf" && m.media_filename && (
                        <a
                          href={mediaUrl(m.original_content)}
                          target="_blank"
                          rel="noreferrer"
                          className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#625BDB] underline dark:text-[#A29BFA]"
                        >
                          <FileText className="h-4 w-4" /> Open uploaded Purchase Order PDF
                        </a>
                      )}

                      <p
                        className={cn(
                          "whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[14px] leading-relaxed",
                          hasIndicScript(shownBody) && "font-indic",
                        )}
                      >
                        {shownBody}
                      </p>

                      {isLong && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMessages((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                          }
                          className="mt-1.5 text-[12.5px] font-medium text-[#625BDB] hover:underline dark:text-[#A29BFA]"
                        >
                          {expanded ? "Show less" : "Show full message"}
                        </button>
                      )}

                      {canRetry && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5A33D]/30 bg-[#FEF8EC] px-3 py-2 text-[12.5px] text-[#9C6610] dark:bg-[#2A2112] dark:text-[#FCD34D]">
                          <span className="flex items-center gap-1.5">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>{m.error_message || "Message saved safely — ready to retry."}</span>
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={retryingId === m.id}
                            onClick={() => void handleRetryMessage(m.id)}
                          >
                            <RefreshCw className={cn("h-3.5 w-3.5", retryingId === m.id && "animate-spin")} />
                            {retryingId === m.id ? "Retrying..." : "Retry"}
                          </Button>
                        </div>
                      )}

                      {/* Parsed Order Lines */}
                      {parsedItems.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#E9EAF0] pt-2.5 dark:border-[#272B3D]">
                          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#625BDB] dark:text-[#A29BFA]">
                            <Sparkles className="h-3 w-3" /> AI read:
                          </span>
                          {parsedItems.map((it, idx) => (
                            <span
                              key={`${m.id}-item-${idx}`}
                              className="rounded-full border border-[#625BDB]/20 bg-[#F0EFFF] px-2.5 py-0.5 text-[12px] font-medium text-[#4F48C7] dark:bg-[#232145] dark:text-[#C5C1FF]"
                            >
                              {it.mentioned_name || "Item"}
                              {it.quantity ? ` × ${it.quantity}` : ""}
                              {it.unit ? ` ${it.unit}` : ""}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#737789] dark:text-[#8B90A3]">
                        <span>{formatDateTime(m.timestamp)}</span>
                        {m.order_id && (
                          <Link
                            href={`/orders/${m.order_id}`}
                            className="font-code font-medium text-[#625BDB] hover:underline dark:text-[#A29BFA]"
                          >
                            {m.order_id}
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Composer Bar */}
          <div className="space-y-3 border-t border-[#E9EAF0] bg-white p-4 dark:border-[#272B3D] dark:bg-[#161925]">
            {error && <p className="text-[13px] font-medium text-[#E45B66]">{error}</p>}

            <form onSubmit={handleSendText} className="flex flex-wrap gap-2 sm:flex-nowrap">
              <Select
                value={languageHint}
                onChange={(e) => setLanguageHint(e.target.value)}
                aria-label="Message language hint"
                className="bg-[#F5F6FA] text-[13px]"
              >
                <option value="auto">Auto language</option>
                <option value="bn">বাংলা (bn)</option>
                <option value="hi">हिन्दी (hi)</option>
                <option value="en">English (en)</option>
              </Select>
              <Input
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={
                  isClarifyingActive && activeClarificationOrder
                    ? `Reply to clarify ${activeClarificationOrder.order_id}...`
                    : "Type a message as this shop in Bengali, Hindi, or English..."
                }
                className="flex-1"
              />
              <Button type="submit" disabled={sending || !textInput.trim()}>
                <Send className="h-3.5 w-3.5" />
                <span>{sending ? "Sending..." : "Send"}</span>
              </Button>
            </form>

            {/* Attachment & Technical Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-[#E9EAF0] bg-[#F5F6FA] p-0.5 dark:border-[#272B3D] dark:bg-[#0F111A]">
                  {(
                    [
                      { k: "image", label: "Photo", icon: ImageIcon },
                      { k: "audio", label: "Voice", icon: Mic },
                      { k: "pdf", label: "PDF", icon: FileText },
                    ] as const
                  ).map(({ k, label, icon: Icon }) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setUploadKind(k);
                        setSelectedFile(null);
                      }}
                      className={cn(
                        "flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium transition-colors",
                        uploadKind === k
                          ? "bg-[#625BDB] text-white dark:bg-[#837AF4]"
                          : "text-[#52576A] hover:text-[#171923] dark:text-[#8B90A3]",
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  ))}
                </div>

                <label className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-[#E9EAF0] bg-white px-3 text-[12.5px] font-medium text-[#171923] transition-colors hover:bg-[#F5F6FA] dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#F1F2F7]">
                  <span className="max-w-[160px] truncate">
                    {selectedFile ? selectedFile.name : `Choose ${uploadKind}`}
                  </span>
                  <input
                    type="file"
                    accept={
                      uploadKind === "image"
                        ? "image/*"
                        : uploadKind === "audio"
                          ? "audio/*"
                          : ".pdf,application/pdf"
                    }
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="sr-only"
                  />
                </label>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSendFile}
                  disabled={sending || !selectedFile}
                >
                  Send file
                </Button>
              </div>

              <button
                type="button"
                onClick={() => setShowTechnicalDetails((s) => !s)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-[#737789] transition-colors hover:bg-[#F5F6FA] hover:text-[#171923] dark:text-[#8B90A3] dark:hover:bg-[#1E2232]"
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>{showTechnicalDetails ? "Hide technical details" : "Technical details"}</span>
                {showTechnicalDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            {showTechnicalDetails && (
              <div className="grid gap-4 rounded-xl border border-[#E9EAF0] bg-[#F7F8FC] p-4 sm:grid-cols-2 dark:border-[#272B3D] dark:bg-[#0F111A]">
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold">
                    <span>Engine & order summary</span>
                    <TooltipInfo text={TECHNICAL_TOOLTIPS.aiUnderstood} />
                  </div>
                  {latestResponse?.provider_status ? (
                    <div className="space-y-2 text-[12.5px]">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant={getProviderLabel(String(latestResponse.provider_status.extraction_mode || "")).tone}>
                          {getProviderLabel(String(latestResponse.provider_status.extraction_mode || "")).label}
                        </Badge>
                        {latestResponse.provider_status.matching_mode ? (
                          <Badge variant={getProviderLabel(String(latestResponse.provider_status.matching_mode)).tone}>
                            {getProviderLabel(String(latestResponse.provider_status.matching_mode)).label}
                          </Badge>
                        ) : null}
                      </div>
                      <pre className="font-code max-h-40 overflow-auto rounded-lg border border-[#E9EAF0] bg-white p-2.5 text-[12px] dark:border-[#272B3D] dark:bg-[#161925]">
                        {JSON.stringify(latestResponse.provider_status, null, 2)}
                      </pre>
                    </div>
                  ) : (
                    <p className="text-[12.5px] text-[#737789]">Send a message in this view to inspect execution status.</p>
                  )}
                </div>

                <div>
                  <p className="mb-1.5 text-[12.5px] font-semibold">Raw extracted order payload</p>
                  {latestExtraction ? (
                    <pre className="font-code max-h-44 overflow-auto rounded-lg border border-[#E9EAF0] bg-white p-2.5 text-[12px] dark:border-[#272B3D] dark:bg-[#161925]">
                      {JSON.stringify(latestExtraction, null, 2)}
                    </pre>
                  ) : (
                    <p className="text-[12.5px] text-[#737789]">No extracted payload recorded yet.</p>
                  )}
                </div>
              </div>
            )}

            {orders.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[#E9EAF0] pt-3 dark:border-[#272B3D]">
                <span className="text-[12.5px] font-medium text-[#737789] dark:text-[#8B90A3]">
                  Shop orders:
                </span>
                {orders.slice(0, 4).map((o) => {
                  const statusInfo = getStatusLabel(o.status);
                  const totalDisplay = formatOrderTotal(o.total_amount, o.status);
                  return (
                    <Link
                      key={o.order_id}
                      href={`/orders/${o.order_id}`}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#E9EAF0] bg-[#F7F8FC] px-2.5 py-1 text-[12.5px] transition-colors hover:border-[#D7DAE5] hover:bg-white dark:border-[#272B3D] dark:bg-[#0F111A]"
                    >
                      <span className="font-code font-medium">{o.order_id}</span>
                      <Badge variant={statusInfo.tone}>{statusInfo.label}</Badge>
                      <span className="font-semibold tabular-nums">{totalDisplay.text}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
