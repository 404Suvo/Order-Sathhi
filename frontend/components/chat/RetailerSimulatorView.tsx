"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Check,
  FileText,
  Image as ImageIcon,
  Mic,
  Play,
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
  const [activePipelineStep, setActivePipelineStep] = useState<number>(0);
  const [latestResponse, setLatestResponse] = useState<MessageProcessResponse | null>(null);
  const [clarifyOrderId, setClarifyOrderId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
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
    setLatestResponse(null);
    setActivePipelineStep(0);
  };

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

      setLatestResponse(res);
      setActivePipelineStep(5);
      if (res.order?.status === "NEEDS_CLARIFICATION") {
        setClarifyOrderId(res.order.order_id);
      } else {
        setClarifyOrderId(null);
      }
      if (res.provider_status?.unavailable_reason) {
        setStatusNotice(String(res.provider_status.unavailable_reason));
        pushToast("Message saved — AI paused or offline", "warning");
      } else if (res.order) {
        const label = getStatusLabel(res.order.status).label;
        setStatusNotice(`Order ${res.order.order_id}: ${label}`);
        pushToast(`Order ready: ${label}`);
      }
      setText("");
      await loadRetailerData(rid);
    } catch (err) {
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
    try {
      const fd = new FormData();
      fd.append("retailer_id", rid);
      fd.append("input_type", kind);
      fd.append("language_hint", lang);
      fd.append("file", targetFile);
      const res = await api.sendFileMessage(fd);
      setLatestResponse(res);
      setActivePipelineStep(5);
      if (res.order?.status === "NEEDS_CLARIFICATION") {
        setClarifyOrderId(res.order.order_id);
      } else {
        setClarifyOrderId(null);
      }
      if (res.provider_status?.unavailable_reason) {
        setStatusNotice(`Saved attachment — ${String(res.provider_status.unavailable_reason)}`);
        pushToast("Attachment saved — see notice", "warning");
      } else if (res.order) {
        const label = getStatusLabel(res.order.status).label;
        setStatusNotice(`Order ${res.order.order_id}: ${label}`);
        pushToast(`Attachment processed (${label})`);
      }
      setFile(null);
      await loadRetailerData(rid);
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : "Upload failed");
      setActivePipelineStep(0);
    } finally {
      setSending(false);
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

  const pipelineSteps = [
    {
      num: 1,
      title: "Message received",
      detail: sending ? "Reading text or attachment..." : "Received retailer input",
      kind: "rule",
    },
    {
      num: 2,
      title: "AI understood lines",
      detail: latestResponse?.provider_status?.extraction_mode
        ? getProviderLabel(String(latestResponse.provider_status.extraction_mode)).label
        : "Reads items, quantities, and language",
      kind: "ai",
    },
    {
      num: 3,
      title: "Matched to catalogue",
      detail: latestResponse?.order
        ? `${latestResponse.order.items.length} line(s) matched`
        : "Maps informal phrasing to SKU codes",
      kind: "ai",
    },
    {
      num: 4,
      title: "Rule checks (Stock & Credit)",
      detail: latestResponse?.order?.validation_report_json?.credit_check
        ? formatPlainCurrencyText(latestResponse.order.validation_report_json.credit_check.reason)
        : "Checks fixed stock & available shop credit",
      kind: "rule",
    },
    {
      num: 5,
      title: latestResponse?.order ? getStatusLabel(latestResponse.order.status).label : "Ready for approval",
      detail: "Safety-checked reply sent back to retailer",
      kind: "green",
    },
  ];

  const latestOrder = latestResponse?.order || orders[0] || null;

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
              className="group flex min-h-[62px] items-start gap-2.5 rounded-lg border border-[#E9EAF0] bg-[#F7F8FC] p-3 text-left transition-colors hover:border-[#625BDB]/40 hover:bg-[#F0EFFF]/60 disabled:opacity-50 dark:border-[#272B3D] dark:bg-[#0F111A] dark:hover:bg-[#232145]"
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F0EFFF] text-[#625BDB] transition-colors group-hover:bg-[#625BDB] group-hover:text-white dark:bg-[#232145] dark:text-[#A29BFA]">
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
              <span className="text-[12.5px] font-semibold leading-snug text-[#171923] dark:text-[#F1F2F7]">
                {sc.title}
              </span>
            </button>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Retailer Chat Simulator */}
        <Card className="flex h-[670px] flex-col overflow-hidden border-[#E9EAF0] lg:col-span-7 dark:border-[#272B3D]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9EAF0] bg-white px-4 py-3 dark:border-[#272B3D] dark:bg-[#161925]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0EFFF] text-[#625BDB] dark:bg-[#232145] dark:text-[#A29BFA]">
                <Smartphone className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[13.5px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                  {activeRetailer ? activeRetailer.shop_name : "Retailer Business App"}
                </p>
                <p className="text-[12px] text-[#737789] dark:text-[#8B90A3]">Messaging OrderSaathi Wholesaler</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedRetailerId}
                onChange={(e) => handleRetailerChange(e.target.value)}
                aria-label="Select simulated retailer"
                className="h-8 rounded-lg border border-[#E9EAF0] bg-[#F5F6FA] px-2.5 text-[12.5px] font-medium text-[#171923] focus:border-[#625BDB] focus:outline-none dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#F1F2F7]"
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
                className="h-8 rounded-lg border border-[#E9EAF0] bg-[#F5F6FA] px-2.5 text-[12.5px] font-medium text-[#171923] focus:border-[#625BDB] focus:outline-none dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#F1F2F7]"
              >
                <option value="bn">বাংলা (bn)</option>
                <option value="hi">हिन्दी (hi)</option>
                <option value="en">English (en)</option>
              </select>
            </div>
          </div>

          {statusNotice && (
            <div className="border-b border-[#E5A33D]/30 bg-[#FEF8EC] px-4 py-2 text-[12.5px] font-medium text-[#9C6610] dark:bg-[#2A2112] dark:text-[#FCD34D]">
              {statusNotice}
            </div>
          )}

          {/* Thread */}
          <div className="flex-1 space-y-3.5 overflow-y-auto bg-[#F7F8FC] p-4 dark:bg-[#0F111A]">
            {messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center text-[13.5px] text-[#737789]">
                Pick a starter phrase below or type an order to begin chatting.
              </div>
            ) : (
              messages.map((m) => {
                const isRetailer = m.direction === "inbound";
                const body = getMessageDisplayText(m);
                return (
                  <div key={m.id} className={cn("flex", isRetailer ? "justify-end" : "justify-start")}>
                    <div
                      className={cn(
                        "max-w-[85%] rounded-xl border px-4 py-2.5 shadow-2xs",
                        isRetailer
                          ? "rounded-br-xs border-[#625BDB] bg-[#625BDB] text-white dark:border-[#837AF4] dark:bg-[#6D66E8]"
                          : "rounded-bl-xs border-[#E9EAF0] bg-white text-[#171923] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#F1F2F7]",
                      )}
                    >
                      <div className="mb-1 flex items-center gap-2 text-[12px]">
                        <span className="font-semibold">
                          {isRetailer ? "You (Retailer)" : "OrderSaathi"}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px]",
                            isRetailer ? "bg-white/15 text-white" : "bg-[#F5F6FA] text-[#52576A] dark:bg-white/10 dark:text-[#B6BAC9]",
                          )}
                        >
                          {getLanguageChip(m.detected_language).short}
                        </span>
                      </div>

                      {m.input_type === "image" && m.media_filename && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={mediaUrl(m.original_content)} alt="Handwritten slip" className="mb-2 max-h-44 rounded-lg border bg-white object-contain" />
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
                      <p className="mt-1 text-[11.5px] opacity-75">{formatDateTime(m.timestamp)}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Starter Chips + Input */}
          <div className="space-y-2.5 border-t border-[#E9EAF0] bg-white p-3.5 dark:border-[#272B3D] dark:bg-[#161925]">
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
                    "rounded-full border border-[#E9EAF0] bg-[#F7F8FC] px-3 py-1 text-[12px] font-medium text-[#171923] transition-colors hover:border-[#625BDB] hover:bg-[#F0EFFF] dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#F1F2F7]",
                    hasIndicScript(chip.label) && "font-indic",
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {pendingClarifyOrder && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5A33D]/35 bg-[#FEF8EC] px-3 py-2 text-[12.5px] text-[#9C6610] dark:bg-[#2A2112] dark:text-[#FCD34D]">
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
                    className="rounded-md border border-[#E5A33D]/40 bg-white px-2.5 py-1 text-[12px] font-semibold text-[#171923] transition-colors hover:bg-[#F7F8FC] dark:border-[#E5A33D]/35 dark:bg-[#1E2232] dark:text-[#F1F2F7] dark:hover:bg-[#272B3D]"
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
                      className="rounded-md border border-[#E5A33D]/40 bg-white px-2.5 py-1 text-[12px] font-semibold text-[#171923] transition-colors hover:bg-[#F7F8FC] dark:border-[#E5A33D]/35 dark:bg-[#1E2232] dark:text-[#F1F2F7] dark:hover:bg-[#272B3D]"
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
                <Send className="h-3.5 w-3.5" /> Send
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg border border-[#E9EAF0] bg-[#F5F6FA] p-0.5 dark:border-[#272B3D] dark:bg-[#0F111A]">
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
                      "rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors",
                      uploadType === k ? "bg-[#625BDB] text-white dark:bg-[#837AF4]" : "text-[#737789] dark:text-[#8B90A3]",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="cursor-pointer rounded-lg border border-[#E9EAF0] bg-[#F5F6FA] px-3 py-1.5 text-[12.5px] font-medium dark:border-[#272B3D] dark:bg-[#0F111A]">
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
              <CardTitle>Live OrderSaathi pipeline</CardTitle>
              <CardDescription>
                Watch each extraction, catalogue match, and rule check execute
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {pipelineSteps.map((step) => {
                const isDone = activePipelineStep >= step.num && (!sending || step.num < activePipelineStep);
                const isActive = sending && activePipelineStep === step.num;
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
                      "flex items-start gap-3 rounded-lg border p-3 transition-colors",
                      isDone
                        ? "border-[#16A36A]/25 bg-[#ECFDF5]/70 dark:bg-[#112D22]/60"
                        : isActive
                          ? "border-[#625BDB]/40 bg-[#F0EFFF]/80 dark:bg-[#232145]"
                          : "border-[#E9EAF0] bg-[#F7F8FC] dark:border-[#272B3D] dark:bg-[#0F111A]",
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold",
                        isDone
                          ? "bg-[#16A36A] text-white"
                          : isActive
                            ? "bg-[#625BDB] text-white"
                            : "bg-white text-[#737789] dark:bg-[#161925]",
                      )}
                    >
                      {isDone ? <Check className="h-3.5 w-3.5" /> : step.num}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13.5px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                          {step.title}
                        </span>
                        {step.kind === "ai" && <Sparkles className="h-3.5 w-3.5 text-[#625BDB]" />}
                        {step.kind === "rule" && <ShieldCheck className="h-3.5 w-3.5 text-[#737789]" />}
                      </div>
                      <p className="mt-0.5 text-[12.5px] text-[#737789] dark:text-[#8B90A3]">{step.detail}</p>
                    </div>
                  </motion.div>
                );
              })}

              {latestOrder && (
                <div className="space-y-3 border-t border-[#E9EAF0] pt-3 dark:border-[#272B3D]">
                  {latestResponse?.order && latestResponse.order.items.length > 0 && (
                    <div className="rounded-lg border border-[#E9EAF0] bg-[#F7F8FC] p-3 text-[12.5px] dark:border-[#272B3D] dark:bg-[#0F111A]">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#737789] dark:text-[#8B90A3]">
                        Extracted & matched items
                      </p>
                      <div className="space-y-1">
                        {latestResponse.order.items.map((it) => (
                          <div key={it.id} className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium text-[#171923] dark:text-[#F1F2F7]">
                              {it.product_name || it.mentioned_name} × {it.requested_quantity}
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums text-[#625BDB] dark:text-[#A29BFA]">
                              {it.line_total > 0 ? formatINR(it.line_total) : t("pricePending")}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[12px] text-[#737789] dark:text-[#8B90A3]">Latest order</p>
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
                  <span className="text-[12px] text-[#737789] dark:text-[#8B90A3]">Status</span>
                  <div className="mt-1">
                    <Badge variant={getStatusLabel(activeRetailer.account_status).tone} dot>
                      {getStatusLabel(activeRetailer.account_status).label}
                    </Badge>
                  </div>
                </div>
                <div>
                  <span className="text-[12px] text-[#737789] dark:text-[#8B90A3]">Credit limit</span>
                  <p className="mt-1 font-semibold">{formatINR(activeRetailer.credit_limit)}</p>
                </div>
                <div>
                  <span className="text-[12px] text-[#737789] dark:text-[#8B90A3]">Unpaid dues</span>
                  <p className="mt-1 font-semibold">{formatINR(activeRetailer.outstanding_amount)}</p>
                </div>
                <div>
                  <span className="text-[12px] text-[#737789] dark:text-[#8B90A3]">Available</span>
                  <p className="mt-1 font-semibold text-[#16A36A] dark:text-[#6EE7B7]">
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
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#E9EAF0] bg-[#F7F8FC] p-3 text-[12.5px] transition-colors hover:border-[#D7DAE5] hover:bg-white dark:border-[#272B3D] dark:bg-[#0F111A]"
                    >
                      <div>
                        <span className="font-code font-semibold">{ord.order_id}</span>
                        <p className="text-[#737789] dark:text-[#8B90A3]">{totalDisplay.text}</p>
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
