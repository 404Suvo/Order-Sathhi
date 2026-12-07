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

    // Include any pending alias typed in the input even if user pressed Save directly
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
    if (p.available_stock === 0) return "bg-[#E45B66]";
    if (p.available_stock <= LOW_STOCK_THRESHOLD) return "bg-[#E5A33D]";
    return "bg-[#16A36A]";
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
          className="inline-flex items-center gap-1 rounded-md border border-dashed border-[#D7DAE5] px-2 py-0.5 text-[12px] font-medium text-[#625BDB] transition-colors hover:border-[#625BDB] hover:bg-[#F0EFFF] dark:border-[#353B52] dark:text-[#A29BFA]"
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
              "inline-flex items-center rounded-md border border-[#E9EAF0] bg-[#F7F8FC] px-2 py-0.5 text-[11.5px] font-medium text-[#171923] dark:border-[#272B3D] dark:bg-[#1E2232] dark:text-[#F1F2F7]",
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
            className="inline-flex items-center rounded-md border border-[#625BDB]/20 bg-[#F0EFFF] px-2 py-0.5 text-[11.5px] font-semibold text-[#4F48C7] transition-colors hover:bg-[#E5E3FE] dark:border-[#837AF4]/30 dark:bg-[#232145] dark:text-[#C5C1FF]"
          >
            +{hidden.length}
          </button>
        )}
        {isPopoverOpen && hidden.length > 0 && (
          <div
            role="dialog"
            aria-label="All shopkeeper nicknames"
            className="absolute top-full left-0 z-30 mt-1.5 w-72 rounded-xl border border-[#E9EAF0] bg-white p-3.5 [box-shadow:var(--shadow-elevated)] dark:border-[#272B3D] dark:bg-[#161925]"
          >
            <div className="mb-2 flex items-center justify-between border-b border-[#E9EAF0] pb-2 dark:border-[#272B3D]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#737789] dark:text-[#8B90A3]">
                All nicknames ({aliases.length})
              </span>
              <button
                type="button"
                onClick={() => setOpenAliasPopoverId(null)}
                className="rounded p-0.5 text-[#737789] hover:bg-[#F5F6FA] hover:text-[#171923] dark:hover:bg-[#1E2232] dark:hover:text-white"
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
                    "inline-flex items-center gap-1 rounded-md border border-[#E9EAF0] bg-[#F7F8FC] px-2 py-0.5 text-[11.5px] font-medium text-[#171923] dark:border-[#272B3D] dark:bg-[#1E2232] dark:text-[#F1F2F7]",
                    hasIndicScript(a.alias) && "font-indic",
                  )}
                >
                  <span>{a.alias}</span>
                  <span className="text-[10px] text-[#737789]">{getLanguageChip(a.language).short}</span>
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
        hint="Shopkeepers rarely type formal SKU codes — they send local names like মিনিকেট চাল or Fortune tel. Add local spellings as nicknames so OrderSaathi picks the exact product every time."
      />

      {/* Phrase Matcher Tester */}
      <Card className="mb-6">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F0EFFF] text-[#625BDB] dark:bg-[#232145] dark:text-[#A29BFA]">
                <FlaskConical className="h-3.5 w-3.5" />
              </div>
              <CardTitle>Test a shopkeeper phrase</CardTitle>
              <TooltipInfo text={TECHNICAL_TOOLTIPS.matchConfidence} label="Match confidence info" />
            </div>
            <CardDescription>
              Type any informal Bengali, Hindi, or English item phrase to see which SKU OrderSaathi matches first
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
                  "rounded-full border border-[#E9EAF0] bg-[#F7F8FC] px-3 py-1 text-[12px] font-medium text-[#171923] transition-colors hover:border-[#625BDB]/40 hover:bg-[#F0EFFF] dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#F1F2F7]",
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
                variant="primary"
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
                  <span className="text-[#52576A] dark:text-[#B6BAC9]">
                    {formatPlainMatchExplanation(matchResult.explanation)}
                  </span>
                </div>
                <span className="font-code text-[12px] text-[#737789] dark:text-[#8B90A3]">
                  Top confidence: {Math.round(matchResult.confidence_score * 100)}%
                </span>
              </div>

              {matchCandidates.length === 0 ? (
                <p className="rounded-lg border border-[#E9EAF0] bg-[#F7F8FC] px-4 py-3 text-[13px] text-[#52576A] dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#B6BAC9]">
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
                          "flex flex-col justify-between rounded-xl border p-4 transition-colors",
                          isBest
                            ? "border-[#625BDB]/35 bg-[#F0EFFF]/55 dark:border-[#837AF4]/40 dark:bg-[#232145]/55"
                            : "border-[#E9EAF0] bg-[#F7F8FC]/75 dark:border-[#272B3D] dark:bg-[#0F111A]",
                        )}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#737789] dark:text-[#8B90A3]">
                              {isBest ? "Best match" : `Candidate ${idx + 1}`}
                            </span>
                            <Badge variant={strength.tone}>{strength.label}</Badge>
                          </div>
                          <p className="mt-1.5 text-[14px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                            {c.name}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-[#52576A] dark:text-[#B6BAC9]">
                            <span className="font-code">{c.sku}</span>
                            <span>·</span>
                            <span>{c.pack_size}</span>
                            <span>·</span>
                            <span className="font-semibold tabular-nums text-[#171923] dark:text-[#F1F2F7]">
                              {formatINR(c.selling_price)}
                            </span>
                          </div>
                          <div className="mt-3 space-y-1">
                            <div className="flex items-center justify-between text-[11.5px] text-[#737789] dark:text-[#8B90A3]">
                              <span>Confidence</span>
                              <span className="font-semibold tabular-nums text-[#171923] dark:text-[#F1F2F7]">
                                {Math.round(c.final_confidence * 100)}%
                              </span>
                            </div>
                            <ConfidenceBar confidence={c.final_confidence} />
                          </div>
                        </div>

                        <p className="mt-3 border-t border-[#E9EAF0]/80 pt-2.5 text-[11.5px] leading-relaxed text-[#52576A] dark:border-[#272B3D] dark:text-[#B6BAC9]">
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
                  <span className="ml-2 font-medium text-[#9C6610] dark:text-[#FCD34D]">
                    · {catalogueSummary.lowStock} low stock
                  </span>
                )}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-[#E9EAF0] bg-[#F5F6FA] p-0.5 dark:border-[#272B3D] dark:bg-[#0F111A]">
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  aria-label="List view"
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors",
                    viewMode === "list"
                      ? "bg-white text-[#625BDB] shadow-2xs dark:bg-[#232145] dark:text-[#C5C1FF]"
                      : "text-[#52576A] hover:text-[#171923] dark:text-[#8B90A3]",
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
                    "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors",
                    viewMode === "grid"
                      ? "bg-white text-[#625BDB] shadow-2xs dark:bg-[#232145] dark:text-[#C5C1FF]"
                      : "text-[#52576A] hover:text-[#171923] dark:text-[#8B90A3]",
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
                <Search className="pointer-events-none absolute top-3 left-3 h-3.5 w-3.5 text-[#737789]" />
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
                  "inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-[12.5px] font-medium transition-colors",
                  stockOnlyLow
                    ? "border-[#E5A33D]/50 bg-[#FEF8EC] text-[#9C6610] dark:bg-[#2A2112] dark:text-[#FCD34D]"
                    : "border-[#E9EAF0] bg-white text-[#52576A] hover:bg-[#F5F6FA] dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#B6BAC9]",
                )}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-[#E5A33D]" />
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
                        "rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors",
                        active
                          ? "border-[#625BDB] bg-[#625BDB] text-white dark:border-[#837AF4] dark:bg-[#837AF4]"
                          : "border-[#E9EAF0] bg-[#F5F6FA] text-[#52576A] hover:bg-white hover:text-[#171923] dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#B6BAC9]",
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
                    : "Add your first wholesale SKU so OrderSaathi can verify retailer orders."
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
                    <div className="flex h-full flex-col justify-between rounded-[10px] border border-[#E9EAF0] bg-white p-4 transition-colors hover:border-[#D7DAE5] dark:border-[#272B3D] dark:bg-[#161925] dark:hover:border-[#353B52]">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-medium text-[#737789] dark:text-[#8B90A3]">
                              <span>{p.category}</span>
                              {p.brand && (
                                <>
                                  <span>·</span>
                                  <span>{p.brand}</span>
                                </>
                              )}
                            </div>
                            <h3 className="font-display mt-1 text-[15px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                              {p.name}
                            </h3>
                            <p className="font-code mt-0.5 text-[11.5px] text-[#737789] dark:text-[#8B90A3]">
                              {p.sku} · {p.pack_size} ({p.unit})
                            </p>
                          </div>

                          <Badge variant={p.has_embedding ? "success" : "neutral"} dot>
                            {p.has_embedding ? "AI ready" : "Standard"}
                          </Badge>
                        </div>

                        <div className="mt-4 flex items-baseline justify-between border-t border-[#E9EAF0] pt-3 dark:border-[#272B3D]">
                          <div>
                            <span className="text-[11.5px] text-[#737789] dark:text-[#8B90A3]">
                              Wholesale rate
                            </span>
                            <p className="font-display text-lg font-semibold tabular-nums text-[#171923] dark:text-[#F1F2F7]">
                              {formatINR(p.selling_price)}
                            </p>
                          </div>
                          <div className="text-right text-[11.5px] text-[#737789] dark:text-[#8B90A3]">
                            <div>{p.units_per_box} unit/box</div>
                            {p.min_bulk_qty && p.bulk_discount_pct > 0 && (
                              <div className="font-medium text-[#16A36A] dark:text-[#6EE7B7]">
                                {p.min_bulk_qty}+ {p.unit}: {p.bulk_discount_pct}% off
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="mt-3">
                          <div className="mb-1 flex items-center justify-between text-[12px]">
                            <span className="text-[#52576A] dark:text-[#B6BAC9]">
                              Stock:{" "}
                              <strong className="font-semibold tabular-nums text-[#171923] dark:text-[#F1F2F7]">
                                {p.available_stock}
                              </strong>{" "}
                              {p.unit}
                            </span>
                            {p.available_stock === 0 ? (
                              <Badge variant="danger">Out of stock</Badge>
                            ) : isLow ? (
                              <Badge variant="warning">Low stock</Badge>
                            ) : (
                              <span className="text-[11.5px] text-[#737789] dark:text-[#8B90A3]">Healthy</span>
                            )}
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECEEF4] dark:bg-[#272B3D]">
                            <div
                              className={cn("h-full rounded-full transition-all", stockBarColor(p))}
                              style={{ width: `${Math.max(4, stockRatio(p))}%` }}
                            />
                          </div>
                        </div>

                        <div className="mt-3.5">
                          <div className="mb-1.5 flex items-center gap-1 text-[11.5px] font-medium text-[#737789] dark:text-[#8B90A3]">
                            <Tag className="h-3 w-3" />
                            <span>Shopkeeper nicknames</span>
                          </div>
                          {renderAliasChips(p)}
                        </div>
                      </div>

                      <div className="mt-4 border-t border-[#E9EAF0] pt-3 dark:border-[#272B3D]">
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
                    <tr className="border-b border-[#E9EAF0] bg-[#F5F6FA] text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#737789] dark:border-[#272B3D] dark:bg-[#0F111A] dark:text-[#8B90A3]">
                      <th className="px-5 py-3">Product & SKU</th>
                      <th className="px-4 py-3">Rate & Pack</th>
                      <th className="px-4 py-3">Stock level</th>
                      <th className="px-4 py-3">Shopkeeper nicknames</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9EAF0] dark:divide-[#272B3D]">
                    {filteredProducts.map((p) => {
                      const isLow = p.available_stock <= LOW_STOCK_THRESHOLD;
                      return (
                        <tr
                          key={p.id}
                          className="transition-colors hover:bg-[#F7F8FC] dark:hover:bg-[#1E2232]"
                        >
                          <td className="px-5 py-3.5 align-top">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-semibold text-[#171923] dark:text-[#F1F2F7]">
                                  {p.name}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[#737789] dark:text-[#8B90A3]">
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
                            <div className="font-semibold tabular-nums text-[#171923] dark:text-[#F1F2F7]">
                              {formatINR(p.selling_price)}
                            </div>
                            <div className="mt-0.5 text-[12px] text-[#737789] dark:text-[#8B90A3]">
                              {p.pack_size} · {p.unit}
                              {p.min_bulk_qty && p.bulk_discount_pct > 0
                                ? ` · ${p.min_bulk_qty}+ (${p.bulk_discount_pct}% off)`
                                : ""}
                            </div>
                          </td>

                          <td className="min-w-[175px] px-4 py-3.5 align-top">
                            <div className="flex items-center justify-between gap-2 text-[12.5px]">
                              <span className="font-medium text-[#171923] dark:text-[#F1F2F7]">
                                <span className="font-semibold tabular-nums">{p.available_stock}</span>{" "}
                                {p.unit}
                              </span>
                              {p.available_stock === 0 ? (
                                <Badge variant="danger">Out</Badge>
                              ) : isLow ? (
                                <Badge variant="warning">Low</Badge>
                              ) : (
                                <span className="text-[11.5px] text-[#737789] dark:text-[#8B90A3]">
                                  In stock
                                </span>
                              )}
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#ECEEF4] dark:bg-[#272B3D]">
                              <div
                                className={cn("h-full rounded-full", stockBarColor(p))}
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
              <div className="divide-y divide-[#E9EAF0] md:hidden dark:divide-[#272B3D]">
                {filteredProducts.map((p) => {
                  const isLow = p.available_stock <= LOW_STOCK_THRESHOLD;
                  return (
                    <div key={p.id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#171923] dark:text-[#F1F2F7]">
                            {p.name}
                          </div>
                          <div className="text-[12px] text-[#737789] dark:text-[#8B90A3]">
                            <span className="font-code">{p.sku}</span> · {p.pack_size}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold tabular-nums text-[#171923] dark:text-[#F1F2F7]">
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
                            <span className="text-[11.5px] text-[#737789] dark:text-[#8B90A3]">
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
        subtitle="Nicknames help OrderSaathi match Bengali, Hindi, and informal spellings automatically."
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-[#E45B66]/25 bg-[#FEF1F2] px-3 py-2 text-[12.5px] font-medium text-[#B9323E] dark:bg-[#2F161B] dark:text-[#FCA5A5]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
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
              <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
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
            <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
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
              <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                Brand *
              </label>
              <Input
                value={form.brand}
                onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                placeholder="e.g. Fortune"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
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
              <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
                Pack size *
              </label>
              <Input
                value={form.pack_size}
                onChange={(e) => setForm((f) => ({ ...f, pack_size: e.target.value }))}
                placeholder="e.g. 25 kg"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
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
              <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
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
              <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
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
              <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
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
              <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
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
              <label className="mb-1 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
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
          <div className="rounded-xl border border-[#E9EAF0] bg-[#F7F8FC] p-3.5 dark:border-[#272B3D] dark:bg-[#0F111A]">
            <label className="mb-1.5 block text-[12px] font-semibold text-[#171923] dark:text-[#F1F2F7]">
              Shopkeeper nicknames ({form.aliases.length})
            </label>

            {form.aliases.length > 0 && (
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {form.aliases.map((a, idx) => (
                  <span
                    key={`${a.alias}-${idx}`}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border border-[#E9EAF0] bg-white px-2.5 py-0.5 text-[12px] font-medium text-[#171923] dark:border-[#272B3D] dark:bg-[#161925] dark:text-[#F1F2F7]",
                      hasIndicScript(a.alias) && "font-indic",
                    )}
                  >
                    <span>{a.alias}</span>
                    <span className="text-[10.5px] text-[#737789]">{getLanguageChip(a.language).short}</span>
                    <button
                      type="button"
                      onClick={() => removeAliasAt(idx)}
                      aria-label={`Remove nickname ${a.alias}`}
                      className="rounded-full p-0.5 text-[#737789] hover:bg-[#F5F6FA] hover:text-[#E45B66]"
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
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#737789] dark:text-[#8B90A3]">
              Press Enter or click Add. You can also paste comma-separated Bengali, Hindi, or Romanized spellings.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E9EAF0] pt-4 dark:border-[#272B3D]">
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
