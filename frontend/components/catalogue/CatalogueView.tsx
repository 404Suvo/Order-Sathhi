"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Grid2x2,
  List as ListIcon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { EmptyState } from "@/components/guidance/EmptyState";
import { PageHintBanner } from "@/components/guidance/PageHintBanner";
import { AppShell } from "@/components/shared/AppShell";
import { ConfidenceBar, StaggerItem, StaggerList } from "@/components/ui/motion";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
  SkeletonCard,
  SkeletonRow,
  SlideOverDrawer,
  TooltipInfo,
  useToast,
} from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { useUiI18n } from "@/lib/i18n";
import {
  TECHNICAL_TOOLTIPS,
  formatPlainMatchExplanation,
  getLanguageChip,
  getMatchStrengthLabel,
  getMatchingMethodLabel,
} from "@/lib/labels";
import { writeStorage } from "@/lib/storage";
import { cn, formatINR, hasIndicScript } from "@/lib/utils";
import type { CatalogueCandidate, CatalogueMatchResult, Product } from "@/types";

const LOW_STOCK_THRESHOLD = 15;

const SAMPLE_PHRASES = [
  { label: "মিনিকেট চাল ২৫ কেজি", unitHint: "bag" },
  { label: "5 litre Fortune tel", unitHint: "can" },
  { label: "आशीर्वाद आटा 5kg", unitHint: "pack" },
  { label: "Surf Excel 1kg", unitHint: "pack" },
];

interface AliasDraft {
  alias: string;
  language: string;
}

interface ProductFormState {
  sku: string;
  name: string;
  brand: string;
  variant: string;
  category: string;
  unit: string;
  pack_size: string;
  units_per_box: string;
  selling_price: string;
  available_stock: string;
  min_bulk_qty: string;
  bulk_discount_pct: string;
  aliases: AliasDraft[];
}

const EMPTY_FORM: ProductFormState = {
  sku: "",
  name: "",
  brand: "",
  variant: "",
  category: "Staples",
  unit: "bag",
  pack_size: "25 kg",
  units_per_box: "1",
  selling_price: "0",
  available_stock: "50",
  min_bulk_qty: "",
  bulk_discount_pct: "0",
  aliases: [],
};

const UNIT_OPTIONS = [
  { value: "", label: "Any unit" },
  { value: "bag", label: "bag" },
  { value: "box", label: "box" },
  { value: "carton", label: "carton" },
  { value: "pack", label: "pack" },
  { value: "bottle", label: "bottle" },
  { value: "can", label: "can" },
  { value: "tin", label: "tin" },
  { value: "kg", label: "kg" },
  { value: "litre", label: "litre" },
  { value: "piece", label: "piece" },
];

function detectAliasLang(text: string): "bn" | "hi" | "en" {
  if (/[\u0980-\u09FF]/.test(text)) return "bn";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  return "en";
}

export function CatalogueView() {
  const { t } = useUiI18n();
  const { pushToast } = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedBrand, setSelectedBrand] = useState("ALL");
  const [stockOnlyLow, setStockOnlyLow] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  const [matchQuery, setMatchQuery] = useState("মিনিকেট চাল ২৫ কেজি");
  const [matchUnit, setMatchUnit] = useState("bag");
  const [matchResult, setMatchResult] = useState<CatalogueMatchResult | null>(null);
  const [matching, setMatching] = useState(false);

  const [openAliasPopoverId, setOpenAliasPopoverId] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [newAliasInput, setNewAliasInput] = useState("");
  const [newAliasLang, setNewAliasLang] = useState<"auto" | "bn" | "hi" | "en">("auto");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.listProducts();
      setProducts(data);
      setConnectionError(null);
    } catch (err) {
      setConnectionError(err instanceof Error ? err.message : "Could not load catalogue");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api.listProducts();
        if (!cancelled) {
          setProducts(data);
          setConnectionError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setConnectionError(err instanceof Error ? err.message : "Could not load catalogue");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!openAliasPopoverId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenAliasPopoverId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openAliasPopoverId]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ["ALL", ...Array.from(set).sort()];
  }, [products]);

  const brands = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.brand) set.add(p.brand);
    });
    return ["ALL", ...Array.from(set).sort()];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== "ALL" && p.category !== selectedCategory) return false;
      if (selectedBrand !== "ALL" && p.brand !== selectedBrand) return false;
      if (stockOnlyLow && p.available_stock > LOW_STOCK_THRESHOLD) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.variant || "").toLowerCase().includes(q) ||
        p.aliases.some((a) => a.alias.toLowerCase().includes(q))
      );
    });
  }, [products, search, selectedCategory, selectedBrand, stockOnlyLow]);

  const catalogueSummary = useMemo(() => {
    const total = products.length;
    const lowStock = products.filter((p) => p.available_stock <= LOW_STOCK_THRESHOLD).length;
    const aiReady = products.filter((p) => p.has_embedding).length;
    return { total, lowStock, aiReady };
  }, [products]);

  const runPhraseTest = async (phrase: string, unitHint?: string) => {
    if (!phrase.trim()) return;
    setMatching(true);
    try {
      const res = await api.matchCatalogue({
        query: phrase.trim(),
        unit_hint: unitHint || undefined,
      });
      setMatchResult(res);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Test match failed", "danger");
    } finally {
      setMatching(false);
    }
  };

  const matchCandidates = useMemo(() => {
    if (!matchResult) return [] as CatalogueCandidate[];
    const list: CatalogueCandidate[] = [];
    if (matchResult.suggested_product) {
      list.push(matchResult.suggested_product);
    }
    for (const alt of matchResult.alternatives ?? []) {
      if (!list.some((item) => item.product_id === alt.product_id)) {
        list.push(alt);
      }
    }
    return list;
  }, [matchResult]);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setNewAliasInput("");
    setNewAliasLang("auto");
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      sku: p.sku,
      name: p.name,
      brand: p.brand || "",
      variant: p.variant || "",
      category: p.category || "Staples",
      unit: p.unit || "pack",
      pack_size: p.pack_size || "",
      units_per_box: String(p.units_per_box ?? 1),
      selling_price: String(p.selling_price ?? 0),
      available_stock: String(p.available_stock ?? 0),
      min_bulk_qty: p.min_bulk_qty != null ? String(p.min_bulk_qty) : "",
      bulk_discount_pct: String(p.bulk_discount_pct ?? 0),
      aliases: (p.aliases || []).map((a) => ({ alias: a.alias, language: a.language || "en" })),
    });
    setNewAliasInput("");
    setNewAliasLang("auto");
    setFormError(null);
    setDrawerOpen(true);
  };

  const addAliasFromInput = () => {
    const parts = newAliasInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setForm((prev) => {
      const next = [...prev.aliases];
      for (const p of parts) {
        if (!next.some((existing) => existing.alias.toLowerCase() === p.toLowerCase())) {
          const lang = newAliasLang === "auto" ? detectAliasLang(p) : newAliasLang;
          next.push({ alias: p, language: lang });
        }
      }
      return { ...prev, aliases: next };
    });
    setNewAliasInput("");
  };

  const removeAliasAt = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      aliases: prev.aliases.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.sku.trim() || form.sku.trim().length < 2) {
      setFormError("SKU code must be at least 2 characters.");
      return;
    }
    if (!form.name.trim() || form.name.trim().length < 2) {
      setFormError("Product name is required.");
      return;
    }
    if (!form.brand.trim()) {
      setFormError("Brand name is required.");
      return;
    }
    if (!form.pack_size.trim()) {
      setFormError("Pack size is required (e.g. 25 kg or 1 L).");
      return;
    }

    const finalAliases = [...form.aliases];
    if (newAliasInput.trim()) {
      for (const part of newAliasInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)) {
        if (!finalAliases.some((a) => a.alias.toLowerCase() === part.toLowerCase())) {
          finalAliases.push({
            alias: part,
            language: newAliasLang === "auto" ? detectAliasLang(part) : newAliasLang,
          });
        }
      }
    }

    const unitsPerBox = Math.max(1, Math.round(Number(form.units_per_box) || 1));
    const minBulk = form.min_bulk_qty.trim() ? Math.max(1, Math.round(Number(form.min_bulk_qty) || 1)) : null;
    const bulkPct = Math.min(100, Math.max(0, Number(form.bulk_discount_pct) || 0));

    const payload = {
      sku: form.sku.trim(),
      name: form.name.trim(),
      brand: form.brand.trim(),
      variant: form.variant.trim() || null,
      category: form.category.trim() || "General",
      unit: form.unit.trim() || "pack",
      pack_size: form.pack_size.trim(),
      units_per_box: unitsPerBox,
      selling_price: Math.max(0, Number(form.selling_price) || 0),
      available_stock: Math.max(0, Math.round(Number(form.available_stock) || 0)),
      min_bulk_qty: minBulk,
      bulk_discount_pct: bulkPct,
      aliases: finalAliases,
    };

    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        await api.updateProduct(editingId, payload);
        pushToast("Product & nicknames updated", "success");
      } else {
        await api.createProduct(payload);
        pushToast("Product added to catalogue", "success");
      }
      if (finalAliases.length > 0) {
        writeStorage("ordersaathi_step_added_nickname", "true");
      }
      setDrawerOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save product");
    } finally {
      setSaving(false);
    }
  };

  const stockRatio = (p: Product) => {
    const denominator = Math.max(LOW_STOCK_THRESHOLD * 4, p.available_stock, 1);
    return Math.min(100, Math.round((p.available_stock / denominator) * 100));
  };

  const stockBarColor = (p: Product) => {
    if (p.available_stock === 0) return "bg-[#C92A2A]";
    if (p.available_stock <= LOW_STOCK_THRESHOLD) return "bg-[#FF4D00]";
    return "bg-[#127A48]";
  };

  const renderAliasChips = (p: Product) => {
    const aliases = p.aliases || [];
    const shown = aliases.slice(0, 2);
    const hidden = aliases.slice(2);
    const isPopoverOpen = openAliasPopoverId === p.id;

    if (aliases.length === 0) {
      return (
        <button
          type="button"
          onClick={() => openEdit(p)}
          className="inline-flex items-center gap-1 rounded-[4px] border border-dashed border-[#C6BDB0] px-2 py-0.5 text-[12px] font-medium text-[#C93800] transition-colors hover:border-[#FF4D00] hover:bg-[#FFF0E8] dark:border-[#3F3E39] dark:text-[#FF8A5C]"
        >
          <Plus className="h-3 w-3" /> Add nickname
        </button>
      );
    }

    return (
      <div className="relative flex flex-wrap items-center gap-1.5">
        {shown.map((a) => (
          <span
            key={a.id}
            className={cn(
              "inline-flex items-center rounded-[4px] border border-[#DDD6C9] bg-[#FAF8F4] px-2 py-0.5 text-[11.5px] font-medium text-[#111111] dark:border-[#2A2A26] dark:bg-[#1E1E1B] dark:text-[#F5F2EC]",
              hasIndicScript(a.alias) && "font-indic",
            )}
          >
            {a.alias}
          </span>
        ))}
        {hidden.length > 0 && (
          <button
            type="button"
            onClick={() => setOpenAliasPopoverId(isPopoverOpen ? null : p.id)}
            className="inline-flex items-center rounded-[4px] border border-[#111111] bg-[#111111] px-2 py-0.5 font-code text-[11px] font-semibold text-[#C9F230] transition-colors hover:bg-[#FF4D00] hover:text-[#111111] dark:border-[#3F3E39]"
          >
            +{hidden.length}
          </button>
        )}
        {isPopoverOpen && hidden.length > 0 && (
          <div
            role="dialog"
            aria-label="All shopkeeper nicknames"
            className="absolute top-full left-0 z-30 mt-1.5 w-72 rounded-[6px] border border-[#111111] bg-white p-3.5 [box-shadow:var(--shadow-elevated)] dark:border-[#3F3E39] dark:bg-[#141413]"
          >
            <div className="mb-2 flex items-center justify-between border-b border-[#DDD6C9] pb-2 dark:border-[#2A2A26]">
              <span className="font-code text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#6E6A62] dark:text-[#8A857B]">
                All nicknames ({aliases.length})
              </span>
              <button
                type="button"
                onClick={() => setOpenAliasPopoverId(null)}
                className="rounded-[3px] p-0.5 text-[#6E6A62] hover:bg-[#FAF8F4] hover:text-[#111111] dark:hover:bg-[#1E1E1B] dark:hover:text-white"
                aria-label="Close nicknames popover"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {aliases.map((a) => (
                <span
                  key={a.id}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-[4px] border border-[#DDD6C9] bg-[#FAF8F4] px-2 py-0.5 text-[11.5px] font-medium text-[#111111] dark:border-[#2A2A26] dark:bg-[#1E1E1B] dark:text-[#F5F2EC]",
                    hasIndicScript(a.alias) && "font-indic",
                  )}
                >
                  <span>{a.alias}</span>
                  <span className="text-[10px] text-[#6E6A62]">{getLanguageChip(a.language).short}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const hasFilters = Boolean(search || selectedCategory !== "ALL" || selectedBrand !== "ALL" || stockOnlyLow);

  return (
    <AppShell
      title={t("navCatalogue")}
      subtitle="Manage wholesale SKUs, live godown stock, bulk discounts, and multilingual retailer nicknames"
      connectionError={connectionError}
      onWsEvent={() => void load()}
      actions={
        <Button variant="primary" size="sm" onClick={openAdd}>
          <Plus className="h-3.5 w-3.5" />
          Add product
        </Button>
      }
    >
      <PageHintBanner
        pageKey="catalogue"
        hint="Shopkeepers rarely type formal SKU codes — they send local names like মিনিকেট চাল or Fortune tel. Add local spellings as nicknames so OrderSathhi picks the exact product every time."
      />

      {/* Phrase Matcher Tester */}
      <Card className="mb-6">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-[#111111] text-[#C9F230]">
                <FlaskConical className="h-3.5 w-3.5" />
              </div>
              <CardTitle>Test a shopkeeper phrase</CardTitle>
              <TooltipInfo text={TECHNICAL_TOOLTIPS.matchConfidence} label="Match confidence info" />
            </div>
            <CardDescription>
              Type any informal Bengali, Hindi, or English item phrase to see which SKU OrderSathhi matches first
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {SAMPLE_PHRASES.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  setMatchQuery(s.label);
                  setMatchUnit(s.unitHint);
                  void runPhraseTest(s.label, s.unitHint);
                }}
                className={cn(
                  "rounded-[4px] border border-[#DDD6C9] bg-[#FAF8F4] px-3 py-1 text-[12px] font-medium text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#FFF0E8] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#F5F2EC]",
                  hasIndicScript(s.label) && "font-indic",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runPhraseTest(matchQuery, matchUnit);
            }}
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-12"
          >
            <div className="sm:col-span-7">
              <label htmlFor="phrase-query" className="sr-only">
                Shopkeeper item phrase
              </label>
              <Input
                id="phrase-query"
                value={matchQuery}
                onChange={(e) => setMatchQuery(e.target.value)}
                placeholder="e.g. মিনিকেট ২৫ কেজি, 5 litre oil, Aashirvaad 5kg..."
                className={hasIndicScript(matchQuery) ? "font-indic" : undefined}
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="phrase-unit" className="sr-only">
                Unit hint
              </label>
              <Select
                id="phrase-unit"
                value={matchUnit}
                onChange={(e) => setMatchUnit(e.target.value)}
                className="w-full"
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.value ? `Unit hint: ${u.label}` : u.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Button
                type="submit"
                variant="accent"
                className="w-full"
                disabled={matching || !matchQuery.trim()}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {matching ? "Testing..." : "Test match"}
              </Button>
            </div>
          </form>

          {matchResult && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={getMatchingMethodLabel(matchResult.matching_method).isAi ? "ai" : "warning"}>
                    {getMatchingMethodLabel(matchResult.matching_method).isAi && <Sparkles className="h-3 w-3" />}
                    {getMatchingMethodLabel(matchResult.matching_method).label}
                  </Badge>
                  <span className="text-[#45423C] dark:text-[#B8B3A8]">
                    {formatPlainMatchExplanation(matchResult.explanation)}
                  </span>
                </div>
                <span className="font-code text-[12px] text-[#6E6A62] dark:text-[#8A857B]">
                  Top confidence: {Math.round(matchResult.confidence_score * 100)}%
                </span>
              </div>

              {matchCandidates.length === 0 ? (
                <p className="rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] px-4 py-3 text-[13px] text-[#45423C] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#B8B3A8]">
                  No close product match found for &ldquo;{matchQuery}&rdquo;. Add a nickname on a product below and test again.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {matchCandidates.slice(0, 3).map((c, idx) => {
                    const isBest = idx === 0 && Boolean(matchResult.suggested_product);
                    const strength = getMatchStrengthLabel(
                      c.final_confidence,
                      isBest ? matchResult.decision : undefined,
                    );
                    return (
                      <div
                        key={c.product_id}
                        className={cn(
                          "flex flex-col justify-between rounded-[6px] border p-4 transition-colors",
                          isBest
                            ? "border-[#111111] bg-[#FFF0E8]/60 dark:border-[#FF5A1F] dark:bg-[#2A180F]/45"
                            : "border-[#DDD6C9] bg-[#FAF8F4] dark:border-[#2A2A26] dark:bg-[#0B0B0A]",
                        )}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-code text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#6E6A62] dark:text-[#8A857B]">
                              {isBest ? "Best match" : `Candidate ${idx + 1}`}
                            </span>
                            <Badge variant={strength.tone}>{strength.label}</Badge>
                          </div>
                          <p className="mt-1.5 text-[14px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                            {c.name}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-[#45423C] dark:text-[#B8B3A8]">
                            <span className="font-code">{c.sku}</span>
                            <span>·</span>
                            <span>{c.pack_size}</span>
                            <span>·</span>
                            <span className="font-semibold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                              {formatINR(c.selling_price)}
                            </span>
                          </div>
                          <div className="mt-3 space-y-1">
                            <div className="flex items-center justify-between text-[11.5px] text-[#6E6A62] dark:text-[#8A857B]">
                              <span>Confidence</span>
                              <span className="font-code font-semibold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                                {Math.round(c.final_confidence * 100)}%
                              </span>
                            </div>
                            <ConfidenceBar confidence={c.final_confidence} />
                          </div>
                        </div>

                        <p className="mt-3 border-t border-[#DDD6C9]/80 pt-2.5 text-[11.5px] leading-relaxed text-[#45423C] dark:border-[#2A2A26] dark:text-[#B8B3A8]">
                          {formatPlainMatchExplanation(c.match_explanation)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Toolbar & Product Catalogue */}
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle>Product catalogue</CardTitle>
                <TooltipInfo text={TECHNICAL_TOOLTIPS.aiReadyCatalog} label="AI search readiness info" />
              </div>
              <CardDescription>
                {catalogueSummary.total} products · {catalogueSummary.aiReady} AI-indexed
                {catalogueSummary.lowStock > 0 && (
                  <span className="ml-2 font-medium text-[#A65B00] dark:text-[#FCD34D]">
                    · {catalogueSummary.lowStock} low stock
                  </span>
                )}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-[5px] border border-[#DDD6C9] bg-[#FAF8F4] p-0.5 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  aria-label="List view"
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-[3px] px-2.5 text-[12px] font-medium transition-colors",
                    viewMode === "list"
                      ? "bg-[#111111] text-[#C9F230] dark:bg-[#FF5A1F] dark:text-[#111111]"
                      : "text-[#45423C] hover:text-[#111111] dark:text-[#8A857B]",
                  )}
                >
                  <ListIcon className="h-3.5 w-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-label="Grid view"
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-[3px] px-2.5 text-[12px] font-medium transition-colors",
                    viewMode === "grid"
                      ? "bg-[#111111] text-[#C9F230] dark:bg-[#FF5A1F] dark:text-[#111111]"
                      : "text-[#45423C] hover:text-[#111111] dark:text-[#8A857B]",
                  )}
                >
                  <Grid2x2 className="h-3.5 w-3.5" />
                  Grid
                </button>
              </div>

              <Button variant="outline" size="sm" onClick={() => void load()}>
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="relative min-w-[220px] max-w-sm flex-1">
                <Search className="pointer-events-none absolute top-3 left-3 h-3.5 w-3.5 text-[#6E6A62]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search product, SKU, brand, or nickname..."
                  className="pl-9 text-[13px]"
                  aria-label="Search products"
                />
              </div>

              <div className="w-44">
                <Select
                  value={selectedBrand}
                  onChange={(e) => setSelectedBrand(e.target.value)}
                  aria-label="Filter by brand"
                  className="w-full text-[13px]"
                >
                  {brands.map((b) => (
                    <option key={b} value={b}>
                      {b === "ALL" ? "All brands" : b}
                    </option>
                  ))}
                </Select>
              </div>

              <button
                type="button"
                onClick={() => setStockOnlyLow((s) => !s)}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-[5px] border px-3 text-[12.5px] font-medium transition-colors",
                  stockOnlyLow
                    ? "border-[#FF4D00] bg-[#FFF0E8] text-[#C93800] dark:bg-[#2A180F] dark:text-[#FF8A5C]"
                    : "border-[#DDD6C9] bg-white text-[#45423C] hover:border-[#111111] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#B8B3A8]",
                )}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-[#FF4D00]" />
                Low stock only
              </button>
            </div>

            {categories.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {categories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={cn(
                        "rounded-[4px] border px-2.5 py-1.5 text-[12px] font-medium transition-colors",
                        active
                          ? "border-[#111111] bg-[#111111] text-[#C9F230] dark:border-[#FF5A1F] dark:bg-[#FF5A1F] dark:text-[#111111]"
                          : "border-[#DDD6C9] bg-[#FAF8F4] text-[#45423C] hover:border-[#111111] hover:text-[#111111] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#B8B3A8]",
                      )}
                    >
                      {cat === "ALL" ? "All categories" : cat}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-3 p-5">
              {viewMode === "grid" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <SkeletonCard />
                  <SkeletonCard />
                  <SkeletonCard />
                </div>
              ) : (
                <>
                  <SkeletonRow />
                  <SkeletonRow />
                  <SkeletonRow />
                </>
              )}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No products match this view"
                description={
                  hasFilters
                    ? "Try clearing your search, brand, or category filters."
                    : "Add your first wholesale SKU so OrderSathhi can verify retailer orders."
                }
                actionLabel={hasFilters ? "Clear filters" : "Add product"}
                onAction={
                  hasFilters
                    ? () => {
                        setSearch("");
                        setSelectedCategory("ALL");
                        setSelectedBrand("ALL");
                        setStockOnlyLow(false);
                      }
                    : openAdd
                }
              />
            </div>
          ) : viewMode === "grid" ? (
            <StaggerList className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((p, idx) => {
                const isLow = p.available_stock <= LOW_STOCK_THRESHOLD;
                return (
                  <StaggerItem key={p.id} index={idx}>
                    <div className="flex h-full flex-col justify-between rounded-[6px] border border-[#DDD6C9] bg-white p-4 transition-colors hover:border-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:hover:border-[#F5F2EC]/45">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-medium text-[#6E6A62] dark:text-[#8A857B]">
                              <span>{p.category}</span>
                              {p.brand && (
                                <>
                                  <span>·</span>
                                  <span>{p.brand}</span>
                                </>
                              )}
                            </div>
                            <h3 className="font-display mt-1 text-[15px] font-bold text-[#111111] dark:text-[#F5F2EC]">
                              {p.name}
                            </h3>
                            <p className="font-code mt-0.5 text-[11.5px] text-[#6E6A62] dark:text-[#8A857B]">
                              {p.sku} · {p.pack_size} ({p.unit})
                            </p>
                          </div>

                          <Badge variant={p.has_embedding ? "success" : "neutral"} dot>
                            {p.has_embedding ? "AI ready" : "Standard"}
                          </Badge>
                        </div>

                        <div className="mt-4 flex items-baseline justify-between border-t border-[#DDD6C9] pt-3 dark:border-[#2A2A26]">
                          <div>
                            <span className="text-[11.5px] text-[#6E6A62] dark:text-[#8A857B]">
                              Wholesale rate
                            </span>
                            <p className="font-display text-lg font-bold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                              {formatINR(p.selling_price)}
                            </p>
                          </div>
                          <div className="text-right text-[11.5px] text-[#6E6A62] dark:text-[#8A857B]">
                            <div>{p.units_per_box} unit/box</div>
                            {p.min_bulk_qty && p.bulk_discount_pct > 0 && (
                              <div className="font-medium text-[#127A48] dark:text-[#6EE7B7]">
                                {p.min_bulk_qty}+ {p.unit}: {p.bulk_discount_pct}% off
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="mt-3">
                          <div className="mb-1 flex items-center justify-between text-[12px]">
                            <span className="text-[#45423C] dark:text-[#B8B3A8]">
                              Stock:{" "}
                              <strong className="font-semibold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                                {p.available_stock}
                              </strong>{" "}
                              {p.unit}
                            </span>
                            {p.available_stock === 0 ? (
                              <Badge variant="danger">Out of stock</Badge>
                            ) : isLow ? (
                              <Badge variant="warning">Low stock</Badge>
                            ) : (
                              <span className="text-[11.5px] text-[#6E6A62] dark:text-[#8A857B]">Healthy</span>
                            )}
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#EAE4D9] dark:bg-[#2A2A26]">
                            <div
                              className={cn("h-full rounded-[2px] transition-all", stockBarColor(p))}
                              style={{ width: `${Math.max(4, stockRatio(p))}%` }}
                            />
                          </div>
                        </div>

                        <div className="mt-3.5">
                          <div className="mb-1.5 flex items-center gap-1 text-[11.5px] font-medium text-[#6E6A62] dark:text-[#8A857B]">
                            <Tag className="h-3 w-3" />
                            <span>Shopkeeper nicknames</span>
                          </div>
                          {renderAliasChips(p)}
                        </div>
                      </div>

                      <div className="mt-4 border-t border-[#DDD6C9] pt-3 dark:border-[#2A2A26]">
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => openEdit(p)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit SKU & nicknames
                        </Button>
                      </div>
                    </div>
                  </StaggerItem>
                );
              })}
            </StaggerList>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#DDD6C9] bg-[#FAF8F4] font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6E6A62] dark:border-[#2A2A26] dark:bg-[#0B0B0A] dark:text-[#8A857B]">
                      <th className="px-5 py-3">Product & SKU</th>
                      <th className="px-4 py-3">Rate & Pack</th>
                      <th className="px-4 py-3">Stock level</th>
                      <th className="px-4 py-3">Shopkeeper nicknames</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DDD6C9] dark:divide-[#2A2A26]">
                    {filteredProducts.map((p) => {
                      const isLow = p.available_stock <= LOW_STOCK_THRESHOLD;
                      return (
                        <tr
                          key={p.id}
                          className="transition-colors hover:bg-[#FAF8F4] dark:hover:bg-[#1E1E1B]"
                        >
                          <td className="px-5 py-3.5 align-top">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-semibold text-[#111111] dark:text-[#F5F2EC]">
                                  {p.name}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[#6E6A62] dark:text-[#8A857B]">
                                  <span className="font-code">{p.sku}</span>
                                  <span>·</span>
                                  <span>{p.category}</span>
                                  {p.brand && (
                                    <>
                                      <span>·</span>
                                      <span>{p.brand}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                              {p.has_embedding && (
                                <Badge variant="success" dot className="shrink-0">
                                  AI ready
                                </Badge>
                              )}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <div className="font-semibold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                              {formatINR(p.selling_price)}
                            </div>
                            <div className="mt-0.5 text-[12px] text-[#6E6A62] dark:text-[#8A857B]">
                              {p.pack_size} · {p.unit}
                              {p.min_bulk_qty && p.bulk_discount_pct > 0
                                ? ` · ${p.min_bulk_qty}+ (${p.bulk_discount_pct}% off)`
                                : ""}
                            </div>
                          </td>

                          <td className="min-w-[175px] px-4 py-3.5 align-top">
                            <div className="flex items-center justify-between gap-2 text-[12.5px]">
                              <span className="font-medium text-[#111111] dark:text-[#F5F2EC]">
                                <span className="font-semibold tabular-nums">{p.available_stock}</span>{" "}
                                {p.unit}
                              </span>
                              {p.available_stock === 0 ? (
                                <Badge variant="danger">Out</Badge>
                              ) : isLow ? (
                                <Badge variant="warning">Low</Badge>
                              ) : (
                                <span className="text-[11.5px] text-[#6E6A62] dark:text-[#8A857B]">
                                  In stock
                                </span>
                              )}
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#EAE4D9] dark:bg-[#2A2A26]">
                              <div
                                className={cn("h-full rounded-[2px]", stockBarColor(p))}
                                style={{ width: `${Math.max(4, stockRatio(p))}%` }}
                              />
                            </div>
                          </td>

                          <td className="max-w-[280px] px-4 py-3.5 align-top">
                            {renderAliasChips(p)}
                          </td>

                          <td className="px-5 py-3.5 align-top text-right">
                            <Button variant="outline" size="sm" onClick={() => openEdit(p)}>
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="divide-y divide-[#DDD6C9] md:hidden dark:divide-[#2A2A26]">
                {filteredProducts.map((p) => {
                  const isLow = p.available_stock <= LOW_STOCK_THRESHOLD;
                  return (
                    <div key={p.id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#111111] dark:text-[#F5F2EC]">
                            {p.name}
                          </div>
                          <div className="text-[12px] text-[#6E6A62] dark:text-[#8A857B]">
                            <span className="font-code">{p.sku}</span> · {p.pack_size}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold tabular-nums text-[#111111] dark:text-[#F5F2EC]">
                            {formatINR(p.selling_price)}
                          </div>
                          {p.available_stock === 0 ? (
                            <Badge variant="danger" className="mt-1">
                              Out of stock
                            </Badge>
                          ) : isLow ? (
                            <Badge variant="warning" className="mt-1">
                              Low ({p.available_stock} {p.unit})
                            </Badge>
                          ) : (
                            <span className="text-[11.5px] text-[#6E6A62] dark:text-[#8A857B]">
                              {p.available_stock} {p.unit}
                            </span>
                          )}
                        </div>
                      </div>
                      {renderAliasChips(p)}
                      <Button variant="outline" size="sm" className="w-full" onClick={() => openEdit(p)}>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit SKU & nicknames
                      </Button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Product Slide-Over Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        title={editingId ? "Edit product & nicknames" : "Add wholesale product"}
        subtitle="Nicknames help OrderSathhi match Bengali, Hindi, and informal spellings automatically."
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-[5px] border border-[#C92A2A]/30 bg-[#FDECEC] px-3 py-2 text-[12.5px] font-medium text-[#A82020] dark:bg-[#2B1314] dark:text-[#FCA5A5]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                SKU code *
              </label>
              <Input
                value={form.sku}
                onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                placeholder="e.g. RICE-MIN-25KG"
                disabled={Boolean(editingId)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                Category *
              </label>
              <Input
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                placeholder="e.g. Staples, Edible Oil"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
              Product name *
            </label>
            <Input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Miniket Rice 25kg Bag"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                Brand *
              </label>
              <Input
                value={form.brand}
                onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                placeholder="e.g. Fortune"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                Variant (optional)
              </label>
              <Input
                value={form.variant}
                onChange={(e) => setForm((f) => ({ ...f, variant: e.target.value }))}
                placeholder="e.g. Kachi Ghani, Masala"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                Pack size *
              </label>
              <Input
                value={form.pack_size}
                onChange={(e) => setForm((f) => ({ ...f, pack_size: e.target.value }))}
                placeholder="e.g. 25 kg"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                Unit type *
              </label>
              <Select
                value={form.unit}
                onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                className="w-full"
              >
                {UNIT_OPTIONS.filter((u) => u.value !== "").map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                Units / box
              </label>
              <Input
                type="number"
                min={1}
                value={form.units_per_box}
                onChange={(e) => setForm((f) => ({ ...f, units_per_box: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                Wholesale rate (₹)
              </label>
              <Input
                type="number"
                step="0.01"
                min={0}
                value={form.selling_price}
                onChange={(e) => setForm((f) => ({ ...f, selling_price: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                Available stock
              </label>
              <Input
                type="number"
                min={0}
                value={form.available_stock}
                onChange={(e) => setForm((f) => ({ ...f, available_stock: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                Min bulk qty (optional)
              </label>
              <Input
                type="number"
                min={1}
                placeholder="e.g. 10"
                value={form.min_bulk_qty}
                onChange={(e) => setForm((f) => ({ ...f, min_bulk_qty: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
                Bulk discount (%)
              </label>
              <Input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={form.bulk_discount_pct}
                onChange={(e) => setForm((f) => ({ ...f, bulk_discount_pct: e.target.value }))}
              />
            </div>
          </div>

          {/* Nickname Tag Manager */}
          <div className="rounded-[5px] border border-[#DDD6C9] bg-white p-3.5 dark:border-[#2A2A26] dark:bg-[#0B0B0A]">
            <label className="mb-1.5 block text-[12px] font-semibold text-[#111111] dark:text-[#F5F2EC]">
              Shopkeeper nicknames ({form.aliases.length})
            </label>

            {form.aliases.length > 0 && (
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {form.aliases.map((a, idx) => (
                  <span
                    key={`${a.alias}-${idx}`}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-[4px] border border-[#DDD6C9] bg-[#FAF8F4] px-2.5 py-0.5 text-[12px] font-medium text-[#111111] dark:border-[#2A2A26] dark:bg-[#141413] dark:text-[#F5F2EC]",
                      hasIndicScript(a.alias) && "font-indic",
                    )}
                  >
                    <span>{a.alias}</span>
                    <span className="text-[10.5px] text-[#6E6A62]">{getLanguageChip(a.language).short}</span>
                    <button
                      type="button"
                      onClick={() => removeAliasAt(idx)}
                      aria-label={`Remove nickname ${a.alias}`}
                      className="rounded-full p-0.5 text-[#6E6A62] hover:bg-[#EAE4D9] hover:text-[#C92A2A]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Input
                value={newAliasInput}
                onChange={(e) => setNewAliasInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addAliasFromInput();
                  }
                }}
                placeholder="Add nickname e.g. মিনিকেট, 12 wala box..."
                className={cn("min-w-[160px] flex-1", hasIndicScript(newAliasInput) && "font-indic")}
              />
              <Select
                value={newAliasLang}
                onChange={(e) => setNewAliasLang(e.target.value as "auto" | "bn" | "hi" | "en")}
                aria-label="Nickname language"
                className="text-[12.5px]"
              >
                <option value="auto">Auto lang</option>
                <option value="bn">বাংলা</option>
                <option value="hi">हिन्दी</option>
                <option value="en">EN</option>
              </Select>
              <Button type="button" variant="outline" size="sm" onClick={addAliasFromInput}>
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#6E6A62] dark:text-[#8A857B]">
              Press Enter or click Add. You can also paste comma-separated Bengali, Hindi, or Romanized spellings.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#DDD6C9] pt-4 dark:border-[#2A2A26]">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              <CheckCircle2 className="h-4 w-4" />
              {saving ? "Saving..." : editingId ? "Save changes" : "Add product"}
            </Button>
          </div>
        </form>
      </SlideOverDrawer>
    </AppShell>
  );
}
