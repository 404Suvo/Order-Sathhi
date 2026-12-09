"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  FileText,
  Image as ImageIcon,
  Mic,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { PageHintBanner } from "@/components/guidance/PageHintBanner";
import { AppShell } from "@/components/shared/AppShell";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  buttonClasses,
  useToast,
} from "@/components/ui/primitives";
import { api, mediaUrl } from "@/lib/api";
import { useUiI18n } from "@/lib/i18n";
import {
  formatPlainCurrencyText,
  getLanguageChip,
  getProviderLabel,
  getStatusLabel,
} from "@/lib/labels";
import { cn, formatDateTime, formatINR, formatOrderTotal, getMessageDisplayText, hasIndicScript } from "@/lib/utils";
import type { DemoScenario, Message, MessageProcessResponse, OrderSummary, Retailer } from "@/types";

const STARTER_CHIPS = [
  { label: "বাংলা: ১০ প্যাকেট ম্যাগি আর ৫ লিটার তেল", text: "Dada 10 packet Maggi ar 5 litre tel pathaben.", lang: "bn" as const, retailer: "RET-001" },
  { label: "हिन्दी: Maggi 12 wala box 5 bhejna", text: "Bhaiya 5 Maggi 12 wala box bhejna kal subah.", lang: "hi" as const, retailer: "RET-002" },
  { label: "Hinglish: woh wala tel 4 carton dena", text: "Bhaiya woh wala tel 4 carton dena.", lang: "hi" as const, retailer: "RET-002" },
  { label: "English: 10 packets Maggi & 2 box biscuits", text: "Please send 10 packets of Maggi and 2 box Parle-G biscuits.", lang: "en" as const, retailer: "RET-004" },
];

export function RetailerSimulatorView() {
  const reduced = useReducedMotion();
  const { t } = useUiI18n();
  const { pushToast } = useToast();

  const [retailers, setRetailers] = useState<Retailer[]>([]);
  const [selectedRetailerId, setSelectedRetailerId] = useState<string>("");
  const [language, setLanguage] = useState<"bn" | "hi" | "en">("bn");
  const [messages, setMessages] = useState<Message[]>([]);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [scenarios, setScenarios] = useState<DemoScenario[]>([]);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploadType, setUploadType] = useState<"image" | "audio" | "pdf">("image");
  const [sending, setSending] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [activePipelineStep, setActivePipelineStep] = useState<number>(0);
  const [latestResponse, setLatestResponse] = useState<MessageProcessResponse | null>(null);
  const [clarifyOrderId, setClarifyOrderId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<"info" | "success" | "error">("info");
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const loadRetailerData = useCallback(async (rid: string) => {
    if (!rid) return;
    try {
      const [msgs, ords] = await Promise.all([
        api.listMessages(rid),
        api.listOrders({ retailer_id: rid }),
      ]);
      setMessages(msgs);
      setOrders(ords);
      setConnectionError(null);
    } catch (err) {
      setConnectionError(err instanceof Error ? err.message : "Failed to load retailer conversation");
    }
  }, []);

  const loadInitial = useCallback(async () => {
    try {
      const [rets, sc] = await Promise.all([api.listRetailers(), api.listDemoScenarios()]);
      setRetailers(rets);
      setScenarios(sc.scenarios);
      setConnectionError(null);
      if (rets[0]) {
        setSelectedRetailerId((prev) => prev || rets[0].id);
        setLanguage((prev) => prev || (rets[0].preferred_language as "bn" | "hi" | "en") || "bn");
      }
    } catch (err) {
      setConnectionError(err instanceof Error ? err.message : "Failed to reach backend");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [rets, sc] = await Promise.all([api.listRetailers(), api.listDemoScenarios()]);
        if (cancelled) return;
        setRetailers(rets);
        setScenarios(sc.scenarios);
        setConnectionError(null);
        if (rets[0]) {
          setSelectedRetailerId((prev) => prev || rets[0].id);
          setLanguage((rets[0].preferred_language as "bn" | "hi" | "en") || "bn");
        }
      } catch (err) {
        if (!cancelled) {
          setConnectionError(err instanceof Error ? err.message : "Failed to reach backend");
        }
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
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedRetailerId]);

  useEffect(() => {
    if (!sending || reduced) return;
    const interval = setInterval(() => {
      setActivePipelineStep((s) => (s < 4 ? s + 1 : 4));
    }, 450);
    return () => clearInterval(interval);
  }, [sending, reduced]);

  const activeRetailer = useMemo(
    () => retailers.find((r) => r.id === selectedRetailerId) || null,
    [retailers, selectedRetailerId],
  );

  const pendingClarifyOrder = useMemo(
    () => (orders[0]?.status === "NEEDS_CLARIFICATION" ? orders[0] : null),
    [orders],
  );

  const isClarifyingActive = Boolean(
    pendingClarifyOrder && clarifyOrderId === pendingClarifyOrder.order_id,
  );

  const handleRetailerChange = (rid: string) => {
    setSelectedRetailerId(rid);
    const r = retailers.find((item) => item.id === rid);
    if (r && (r.preferred_language === "bn" || r.preferred_language === "hi" || r.preferred_language === "en")) {
      setLanguage(r.preferred_language);
    }
    setClarifyOrderId(null);
    setStatusNotice(null);
    setNoticeTone("info");
    setLatestResponse(null);
    setActivePipelineStep(0);
  };

  const applyProcessOutcome = useCallback(
    (res: MessageProcessResponse, { attachment }: { attachment?: boolean } = {}) => {
      setLatestResponse(res);
      setActivePipelineStep(5);
      if (res.order?.status === "NEEDS_CLARIFICATION") {
        setClarifyOrderId(res.order.order_id);
      } else {
        setClarifyOrderId(null);
      }
      if (res.provider_status?.unavailable_reason || res.provider_status?.extraction_failed) {
        const reason = String(
          res.provider_status?.unavailable_reason ||
            "AI reading paused temporarily — original message saved for retry.",
        );
        setNoticeTone("error");
        setStatusNotice(attachment ? `Saved attachment — ${reason}` : reason);
        pushToast(
          attachment ? "Attachment saved — see notice" : "Message saved — AI paused or offline",
          "warning",
        );
      } else if (res.order) {
        const label = getStatusLabel(res.order.status).label;
        setNoticeTone("success");
        setStatusNotice(`Order ${res.order.order_id}: ${label}`);
        pushToast(attachment ? `Attachment processed (${label})` : `Order ready: ${label}`);
      }
    },
    [pushToast],
  );

  const submitText = async (
    msgText: string,
    rid = selectedRetailerId,
    lang = language,
    forceClarifyOrderId?: string,
  ) => {
    if (!rid || !msgText.trim()) return;
    setSending(true);
    setActivePipelineStep(1);
    setStatusNotice(null);
    setNoticeTone("info");
    try {
      const targetClarifyId =
        forceClarifyOrderId ??
        (pendingClarifyOrder &&
        pendingClarifyOrder.retailer_id === rid &&
        clarifyOrderId === pendingClarifyOrder.order_id
          ? pendingClarifyOrder.order_id
          : null);
      const res = targetClarifyId
        ? await api.clarifyOrder(targetClarifyId, {
            retailer_id: rid,
            message_text: msgText.trim(),
            language_hint: lang,
          })
        : await api.sendTextMessage({
            retailer_id: rid,
            text: msgText.trim(),
            language_hint: lang,
          });

      applyProcessOutcome(res);
      setText("");
      await loadRetailerData(rid);
    } catch (err) {
      setNoticeTone("error");
      setStatusNotice(err instanceof Error ? err.message : "Failed to submit order");
      setActivePipelineStep(0);
    } finally {
      setSending(false);
    }
  };

  const submitFile = async (
    targetFile: File,
    kind: "image" | "audio" | "pdf",
    rid = selectedRetailerId,
    lang = language,
  ) => {
    if (!rid) return;
    setSending(true);
    setActivePipelineStep(1);
    setStatusNotice(null);
    setNoticeTone("info");
    try {
      const fd = new FormData();
      fd.append("retailer_id", rid);
      fd.append("input_type", kind);
      fd.append("language_hint", lang);
      fd.append("file", targetFile);
      const res = await api.sendFileMessage(fd);
      applyProcessOutcome(res, { attachment: true });
      setFile(null);
      await loadRetailerData(rid);
    } catch (err) {
      setNoticeTone("error");
      setStatusNotice(err instanceof Error ? err.message : "Upload failed");
      setActivePipelineStep(0);
    } finally {
      setSending(false);
    }
  };

  const handleRetryMessage = async (msgId: string) => {
    if (!selectedRetailerId) return;
    setRetryingId(msgId);
    setSending(true);
    setActivePipelineStep(2);
    setStatusNotice(null);
    setNoticeTone("info");
    try {
      const res = await api.retryMessage(msgId, language);
      applyProcessOutcome(res);
      await loadRetailerData(selectedRetailerId);
    } catch (err) {
      setNoticeTone("error");
      setStatusNotice(err instanceof Error ? err.message : "Retry failed");
      setActivePipelineStep(0);
      pushToast("Retry failed", "danger");
    } finally {
      setSending(false);
      setRetryingId(null);
    }
  };

  const runDemoScenario = async (sc: DemoScenario) => {
    setSelectedRetailerId(sc.retailer_id);
    const lang = (sc.language_hint as "bn" | "hi" | "en") || "en";
    setLanguage(lang);
    if (sc.input_type === "text" && sc.text) {
      await submitText(sc.text, sc.retailer_id, lang);
    } else if (sc.asset_url && sc.input_type !== "text") {
      setSending(true);
      setActivePipelineStep(1);
      try {
        const mime =
          sc.input_type === "image"
            ? "image/png"
            : sc.input_type === "audio"
              ? "audio/wav"
              : "application/pdf";
        const ext = sc.input_type === "image" ? "png" : sc.input_type === "audio" ? "wav" : "pdf";
        const demoFile = await api.fetchDemoAssetFile(sc.asset_url, `${sc.id}.${ext}`, mime);
        await submitFile(demoFile, sc.input_type, sc.retailer_id, lang);
      } catch (err) {
        setStatusNotice(err instanceof Error ? err.message : "Failed to run demo scenario");
        setSending(false);
        setActivePipelineStep(0);
      }
    }
  };

  const hasExtractionError = Boolean(
    !sending && latestResponse?.provider_status?.extraction_failed,
  );

  const pipelineSteps = [
    {
      num: 1,
      title: "Message received",
      detail: sending
        ? "Reading text or attachment..."
        : hasExtractionError
          ? "Saved safely — ready to retry"
          : "Received retailer input",
      kind: "rule",
      state:
        sending && activePipelineStep === 1
          ? ("active" as const)
          : activePipelineStep >= 1 && !sending
            ? ("done" as const)
            : activePipelineStep > 1
              ? ("done" as const)
              : ("idle" as const),
    },
    {
      num: 2,
      title: "AI understood lines",
      detail: hasExtractionError
        ? String(
            latestResponse?.provider_status?.unavailable_reason ||
              "AI reading failed — message preserved",
          )
        : latestResponse?.provider_status?.extraction_mode
          ? getProviderLabel(String(latestResponse.provider_status.extraction_mode)).label
          : "Reads items, quantities, and language",
      kind: "ai",
      state: hasExtractionError
        ? ("error" as const)
        : sending && activePipelineStep === 2
          ? ("active" as const)
          : activePipelineStep >= 2 && (!sending || 2 < activePipelineStep)
            ? ("done" as const)
            : ("idle" as const),
    },
    {
      num: 3,
      title: "Matched to catalogue",
      detail: hasExtractionError
        ? "Paused until AI reads order items"
        : latestResponse?.order
          ? `${latestResponse.order.items.length} line(s) matched`
          : "Maps informal phrasing to SKU codes",
      kind: "ai",
      state: hasExtractionError
        ? ("skipped" as const)
        : sending && activePipelineStep === 3
          ? ("active" as const)
          : activePipelineStep >= 3 && (!sending || 3 < activePipelineStep)
            ? ("done" as const)
            : ("idle" as const),
    },
    {
      num: 4,
      title: "Rule checks (Stock & Credit)",
      detail: hasExtractionError
        ? "Waiting for catalogue matches"
        : latestResponse?.order?.validation_report_json?.credit_check
          ? formatPlainCurrencyText(latestResponse.order.validation_report_json.credit_check.reason)
          : "Checks fixed stock & available shop credit",
      kind: "rule",
      state: hasExtractionError
        ? ("skipped" as const)
        : sending && activePipelineStep === 4
          ? ("active" as const)
          : activePipelineStep >= 4 && (!sending || 4 < activePipelineStep)
            ? ("done" as const)
            : ("idle" as const),
    },
    {
      num: 5,
      title: hasExtractionError
        ? "Order not created"
        : latestResponse?.order
          ? getStatusLabel(latestResponse.order.status).label
          : "Ready for approval",
      detail: hasExtractionError
        ? "Retry the preserved message once AI recovers"
        : "Safety-checked reply sent back to retailer",
      kind: "green",
      state: hasExtractionError
        ? ("skipped" as const)
        : sending && activePipelineStep === 5
          ? ("active" as const)
          : activePipelineStep >= 5 && !sending
            ? ("done" as const)
            : ("idle" as const),
    },
  ];

  const latestOrder = hasExtractionError ? null : latestResponse?.order || orders[0] || null;

  return (
    <AppShell
      title="Retailer Simulator"
      subtitle="Test realistic kirana shop messages and inspect live order extraction and rule verification"
      connectionError={connectionError}
      onWsEvent={() => {
        if (selectedRetailerId) {
          void loadRetailerData(selectedRetailerId);
        } else {
          void loadInitial();
        }
      }}
    >
      <PageHintBanner
        pageKey="simulator"
        hint="Pick a 1-click scenario or type your own multilingual message on the left, then watch the 5-step verification run live on the right."
      />

      {/* 1-Click Demo Scenarios */}
      <Card className="mb-6">
        <CardHeader className="flex flex-wrap items-center justify-between gap-2 py-3.5">
          <div>
            <CardTitle>1-Click Demo Scenarios</CardTitle>
            <CardDescription>Test Bengali text, Hindi slang, handwritten photo, voice note, and credit-limit PDF PO</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {scenarios.map((sc) => (
            <button
              key={sc.id}
              type="button"
              disabled={sending}
              onClick={() => void runDemoScenario(sc)}
              className="group flex min-h-[62px] items-start gap-2.5 rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] p-3 text-left transition-colors hover:border-[#111111] hover:bg-[#FFF0E8] disabled:opacity-50 dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:hover:bg-[#2A180F]"
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-[#111111] text-[#C9F230] transition-colors group-hover:bg-[#FF4D00] group-hover:text-[#111111]">
                {sc.input_type === "image" ? (
                  <ImageIcon className="h-4 w-4" />
                ) : sc.input_type === "audio" ? (
                  <Mic className="h-4 w-4" />
                ) : sc.input_type === "pdf" ? (
                  <FileText className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </span>
              <span className="text-[12.5px] font-semibold leading-snug text-[#111111] dark:text-[#F5F2EC]">
                {sc.title}
              </span>
            </button>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Retailer Chat Simulator */}
        <Card className="flex h-[670px] flex-col overflow-hidden lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD6C9] bg-white px-4 py-3 dark:border-[#2A2A26] dark:bg-[#141413]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#111111] text-[#C9F230]">
                <Smartphone className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[13.5px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                  {activeRetailer ? activeRetailer.shop_name : "Retailer Business App"}
                </p>
                <p className="text-[12px] text-[#6E6A62] dark:text-[#8A857B]">Messaging OrderSathhi Wholesaler</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedRetailerId}
                onChange={(e) => handleRetailerChange(e.target.value)}
                aria-label="Select simulated retailer"
                className="h-8 rounded-[4px] border border-[#DDD6C9] bg-[#FAF8F4] px-2.5 text-[12.5px] font-medium text-[#111111] focus:border-[#111111] focus:outline-none dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#F5F2EC]"
              >
                {retailers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.shop_name}
                  </option>
                ))}
              </select>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as "bn" | "hi" | "en")}
                aria-label="Message language"
                className="h-8 rounded-[4px] border border-[#DDD6C9] bg-[#FAF8F4] px-2.5 text-[12.5px] font-medium text-[#111111] focus:border-[#111111] focus:outline-none dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#F5F2EC]"
              >
                <option value="bn">বাংলা (bn)</option>
                <option value="hi">हिन्दी (hi)</option>
                <option value="en">English (en)</option>
              </select>
            </div>
          </div>

          {statusNotice && (
            <div
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-[12.5px] font-medium",
                noticeTone === "error"
                  ? "border-[#C92A2A]/30 bg-[#FDECEC] text-[#A82020] dark:border-[#F87171]/30 dark:bg-[#2A1010] dark:text-[#FCA5A5]"
                  : noticeTone === "success"
                    ? "border-[#127A48]/25 bg-[#E7F6EE] text-[#0E643B] dark:border-[#34D399]/30 dark:bg-[#0F291E] dark:text-[#6EE7B7]"
                    : "border-[#FF4D00]/30 bg-[#FFF0E8] text-[#C93800] dark:bg-[#2A180F] dark:text-[#FF8A5C]",
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                {noticeTone === "error" && <AlertTriangle className="h-4 w-4 shrink-0" />}
                <span className="break-words">{statusNotice}</span>
              </span>
              {hasExtractionError && latestResponse?.message?.id && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={sending}
                  onClick={() => void handleRetryMessage(latestResponse.message.id)}
                  className="shrink-0 bg-white dark:bg-[#141413]"
                >
                  <RefreshCw className={cn("h-3 w-3", retryingId === latestResponse.message.id && "animate-spin")} />
                  {retryingId === latestResponse.message.id ? "Retrying..." : "Retry"}
                </Button>
              )}
            </div>
          )}

          {/* Thread */}
          <div className="flex-1 space-y-3.5 overflow-y-auto bg-[#FAF8F4] p-4 dark:bg-[#0B0B0A]">
            {messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center text-[13.5px] text-[#6E6A62]">
                Pick a starter phrase below or type an order to begin chatting.
              </div>
            ) : (
              messages.map((m) => {
                const isRetailer = m.direction === "inbound";
                const body = getMessageDisplayText(m);
                const canRetry =
                  isRetailer &&
                  !m.order_id &&
                  (m.processing_status === "RETRYABLE_FAILURE" || m.processing_status === "FAILED");
                return (
                  <div key={m.id} className={cn("flex", isRetailer ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "max-w-[85%] rounded-[6px] border px-4 py-2.5 shadow-2xs",
                        isRetailer
                          ? "border-[#111111] bg-[#111111] text-[#F5F2EC] dark:border-[#3F3E39]"
                          : "border-[#DDD6C9] bg-white text-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC]",
                      )}
                    >
                      <div className="mb-1 flex items-center gap-2 text-[12px]">
                        <span className="font-semibold">
                          {isRetailer ? "You (Retailer)" : "OrderSathhi"}
                        </span>
                        <span
                          className={cn(
                            "rounded-[3px] px-2 py-0.5 font-code text-[10.5px]",
                            isRetailer ? "bg-white/15 text-[#C9F230]" : "bg-[#FAF8F4] text-[#45423C] dark:bg-white/10 dark:text-[#B8B3A8]",
                          )}
                        >
                          {getLanguageChip(m.detected_language).short}
                        </span>
                        {canRetry && (
                          <span className="rounded-[3px] bg-[#FEF3DC] px-2 py-0.5 font-code text-[10.5px] font-medium text-[#8F4D00]">
                            {getStatusLabel(m.processing_status).label}
                          </span>
                        )}
                      </div>

                      {m.input_type === "image" && m.media_filename && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={mediaUrl(m.original_content)} alt="Handwritten slip" className="mb-2 max-h-44 rounded-[4px] border bg-white object-contain" />
                      )}
                      {m.input_type === "audio" && m.media_filename && (
                        <audio controls src={mediaUrl(m.original_content)} className="mb-2 w-60" />
                      )}
                      {m.input_type === "pdf" && m.media_filename && (
                        <a href={mediaUrl(m.original_content)} target="_blank" rel="noreferrer" className="mb-1 inline-flex items-center gap-1 underline">
                          <FileText className="h-3.5 w-3.5" /> Sent Purchase Order PDF
                        </a>
                      )}

                      <p className={cn("whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[14px] leading-relaxed", hasIndicScript(body) && "font-indic")}>
                        {body}
                      </p>
                      {canRetry && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#FF4D00]/40 bg-white/10 px-2.5 py-1.5 text-[11.5px] text-[#FCD34D]">
                          <span className="line-clamp-2 flex-1">
                            {m.error_message || "Saved safely — ready to retry."}
                          </span>
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => void handleRetryMessage(m.id)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-[3px] bg-[#FF4D00] px-2 py-1 font-semibold text-[#111111] transition-colors hover:bg-[#FF6422] disabled:opacity-50"
                          >
                            <RefreshCw className={cn("h-3 w-3", retryingId === m.id && "animate-spin")} />
                            {retryingId === m.id ? "Retrying" : "Retry"}
                          </button>
                        </div>
                      )}
                      <p className="mt-1 text-[11.5px] opacity-75">{formatDateTime(m.timestamp)}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Starter Chips + Input */}
          <div className="space-y-2.5 border-t border-[#DDD6C9] bg-white p-3.5 dark:border-[#2A2A26] dark:bg-[#141413]">
            <div className="flex flex-wrap gap-1.5">
              {STARTER_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={sending}
                  onClick={() => {
                    setSelectedRetailerId(chip.retailer);
                    setLanguage(chip.lang);
                    setClarifyOrderId(null);
                    setText(chip.text);
                  }}
                  className={cn(
                    "rounded-[4px] border border-[#DDD6C9] bg-[#FAF8F4] px-3 py-1 text-[12px] font-medium text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#FFF0E8] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#F5F2EC]",
                    hasIndicScript(chip.label) && "font-indic",
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {pendingClarifyOrder && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-[#A65B00]/35 bg-[#FEF3DC] px-3 py-2 text-[12.5px] text-[#8F4D00] dark:bg-[#281F0D] dark:text-[#FCD34D]">
                <span>
                  {isClarifyingActive
                    ? `Replying to clarify ${pendingClarifyOrder.order_id} (keeps its earlier items).`
                    : `${pendingClarifyOrder.order_id} awaits clarification — next message sends as a new standalone order.`}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setClarifyOrderId(isClarifyingActive ? null : pendingClarifyOrder.order_id)
                    }
                    className="rounded-[4px] border border-[#A65B00]/40 bg-white px-2.5 py-1 text-[12px] font-semibold text-[#111111] transition-colors hover:bg-[#FAF8F4] dark:border-[#A65B00]/35 dark:bg-[#1E1E1B] dark:text-[#F5F2EC]"
                  >
                    {isClarifyingActive
                      ? "Send as new order"
                      : `Clarify ${pendingClarifyOrder.order_id}`}
                  </button>
                  {/(tel|oil|তেল|तेल|mustard)/i.test(
                    messages
                      .filter((m) => m.order_id === pendingClarifyOrder.order_id)
                      .map((m) => `${m.original_content || ""} ${m.extracted_raw_text || ""}`)
                      .join(" "),
                  ) && (
                    <button
                      type="button"
                      onClick={() =>
                        void submitText(
                          "Fortune Mustard Oil 1L x 12 Carton",
                          selectedRetailerId,
                          language,
                          pendingClarifyOrder.order_id,
                        )
                      }
                      className="rounded-[4px] border border-[#A65B00]/40 bg-white px-2.5 py-1 text-[12px] font-semibold text-[#111111] transition-colors hover:bg-[#FAF8F4] dark:border-[#A65B00]/35 dark:bg-[#1E1E1B] dark:text-[#F5F2EC]"
                    >
                      Quick clarify: Fortune Mustard Oil Carton
                    </button>
                  )}
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitText(text);
              }}
              className="flex gap-2"
            >
              <Input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Type an order in Bengali, Hindi, or English..."
              />
              <Button type="submit" disabled={sending || !text.trim()}>
                <Send className="h-3.5 w-3.5" /> {sending ? "Sending..." : "Send"}
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] p-0.5 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                {(
                  [
                    { k: "image", label: "Photo" },
                    { k: "audio", label: "Voice" },
                    { k: "pdf", label: "PDF" },
                  ] as const
                ).map(({ k, label }) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setUploadType(k);
                      setFile(null);
                    }}
                    className={cn(
                      "rounded-[3px] px-2.5 py-1 text-[12px] font-medium transition-colors",
                      uploadType === k
                        ? "bg-[#111111] text-[#C9F230] dark:bg-[#FF5A1F] dark:text-[#111111]"
                        : "text-[#6E6A62] dark:text-[#8A857B]",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="cursor-pointer rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] px-3 py-1.5 text-[12.5px] font-medium dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                {file ? file.name : `Choose ${uploadType}`}
                <input
                  type="file"
                  accept={uploadType === "image" ? "image/*" : uploadType === "audio" ? "audio/*" : ".pdf,application/pdf"}
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={sending || !file}
                onClick={() => file && void submitFile(file, uploadType)}
              >
                Send file
              </Button>
            </div>
          </div>
        </Card>

        {/* Right: Live 5-Step Pipeline + Shop Snapshot */}
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>Live OrderSathhi pipeline</CardTitle>
              <CardDescription>
                Watch each extraction, catalogue match, and rule check execute
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {pipelineSteps.map((step) => {
                const isDone = step.state === "done";
                const isActive = step.state === "active";
                const isError = step.state === "error";
                const isSkipped = step.state === "skipped";
                return (
                  <motion.div
                    key={step.num}
                    animate={
                      isActive && !reduced
                        ? { scale: [1, 1.01, 1] }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.9, repeat: isActive ? Infinity : 0 }}
                    className={cn(
                      "flex items-start gap-3 rounded-[5px] border p-3 transition-colors",
                      isDone
                        ? "border-[#127A48]/30 bg-[#E7F6EE]/75 dark:bg-[#0F291E]/60"
                        : isError
                          ? "border-[#C92A2A]/35 bg-[#FDECEC]/85 dark:border-[#F87171]/35 dark:bg-[#2A1010]/70"
                          : isActive
                            ? "border-[#FF4D00] bg-[#FFF0E8] dark:bg-[#2A180F]"
                            : isSkipped
                              ? "border-dashed border-[#DDD6C9] bg-[#FAF8F4]/70 opacity-75 dark:border-[#2A2A26] dark:bg-[#0B0B0A]/60"
                              : "border-[#DDD6C9] bg-[#FAF8F4] dark:border-[#2A2A26] dark:bg-[#0B0B0A]",
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] font-code text-[12px] font-bold",
                        isDone
                          ? "bg-[#127A48] text-white"
                          : isError
                            ? "bg-[#C92A2A] text-white"
                            : isActive
                              ? "bg-[#FF4D00] text-[#111111]"
                              : "border border-[#DDD6C9] bg-white text-[#6E6A62] dark:border-[#2A2A26] dark:bg-[#141413]",
                      )}
                    >
                      {isDone ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : isError ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        step.num
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13.5px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                          {step.title}
                        </span>
                        {step.kind === "ai" && <Sparkles className="h-3.5 w-3.5 text-[#FF4D00]" />}
                        {step.kind === "rule" && <ShieldCheck className="h-3.5 w-3.5 text-[#6E6A62]" />}
                      </div>
                      <p
                        className={cn(
                          "mt-0.5 break-words text-[12.5px]",
                          isError
                            ? "text-[#A82020] dark:text-[#FCA5A5]"
                            : "text-[#6E6A62] dark:text-[#8A857B]",
                        )}
                      >
                        {step.detail}
                      </p>
                    </div>
                  </motion.div>
                );
              })}

              {latestOrder && (
                <div className="space-y-3 border-t border-[#DDD6C9] pt-3 dark:border-[#2A2A26]">
                  {latestResponse?.order && latestResponse.order.items.length > 0 && (
                    <div className="rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] p-3 text-[12.5px] dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                      <p className="font-code mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#6E6A62] dark:text-[#8A857B]">
                        Extracted & matched items
                      </p>
                      <div className="space-y-1">
                        {latestResponse.order.items.map((it) => (
                          <div key={it.id} className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium text-[#111111] dark:text-[#F5F2EC]">
                              {it.product_name || it.mentioned_name} × {it.requested_quantity}
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums text-[#FF4D00]">
                              {it.line_total > 0 ? formatINR(it.line_total) : t("pricePending")}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[12px] text-[#6E6A62] dark:text-[#8A857B]">Latest order</p>
                      <p className="font-code text-[13.5px] font-semibold">{latestOrder.order_id}</p>
                    </div>
                    <Link
                      href={`/orders/${latestOrder.order_id}`}
                      className={buttonClasses({ variant: "primary", size: "sm" })}
                    >
                      {t("viewOrder")} <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {activeRetailer && (
            <Card>
              <CardHeader>
                <CardTitle>Shop credit summary</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-[13px] tabular-nums">
                <div>
                  <span className="text-[12px] text-[#6E6A62] dark:text-[#8A857B]">Status</span>
                  <div className="mt-1">
                    <Badge variant={getStatusLabel(activeRetailer.account_status).tone} dot>
                      {getStatusLabel(activeRetailer.account_status).label}
                    </Badge>
                  </div>
                </div>
                <div>
                  <span className="text-[12px] text-[#6E6A62] dark:text-[#8A857B]">Credit limit</span>
                  <p className="mt-1 font-semibold">{formatINR(activeRetailer.credit_limit)}</p>
                </div>
                <div>
                  <span className="text-[12px] text-[#6E6A62] dark:text-[#8A857B]">Unpaid dues</span>
                  <p className="mt-1 font-semibold">{formatINR(activeRetailer.outstanding_amount)}</p>
                </div>
                <div>
                  <span className="text-[12px] text-[#6E6A62] dark:text-[#8A857B]">Available</span>
                  <p className="mt-1 font-semibold text-[#127A48] dark:text-[#6EE7B7]">
                    {formatINR(activeRetailer.available_credit)}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {orders.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Orders placed by this shop</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {orders.slice(0, 4).map((ord) => {
                  const statusInfo = getStatusLabel(ord.status);
                  const totalDisplay = formatOrderTotal(ord.total_amount, ord.status);
                  return (
                    <Link
                      key={ord.order_id}
                      href={`/orders/${ord.order_id}`}
                      className="flex items-center justify-between gap-2 rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] p-3 text-[12.5px] transition-colors hover:border-[#111111] hover:bg-white dark:border-[#2A2A26] dark:bg-[#0B0B0A]"
                    >
                      <div>
                        <span className="font-code font-semibold">{ord.order_id}</span>
                        <p className="text-[#6E6A62] dark:text-[#8A857B]">{totalDisplay.text}</p>
                      </div>
                      <Badge variant={statusInfo.tone} dot>
                        {statusInfo.label}
                      </Badge>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
}
