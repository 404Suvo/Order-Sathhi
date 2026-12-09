export type SemanticTone = "success" | "warning" | "danger" | "info" | "ai" | "neutral";

export interface LabelDescriptor {
  label: string;
  tone: SemanticTone;
  description?: string;
}

export function humanizeCode(code?: string | null): string {
  if (!code) return "Updated";
  const cleaned = code.replace(/[_-]+/g, " ").trim().toLowerCase();
  if (!cleaned) return "Updated";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

const ORDER_STATUS_LABELS: Record<string, LabelDescriptor> = {
  NEEDS_CLARIFICATION: {
    label: "Needs your reply",
    tone: "warning",
    description: "One or more items need clearer brand, size, or quantity before approval.",
  },
  PENDING_APPROVAL: {
    label: "Waiting for your approval",
    tone: "info",
    description: "Matched and checked against rules. Needs human sign-off to reserve stock.",
  },
  CONFIRMED: {
    label: "Confirmed",
    tone: "success",
    description: "Approved by wholesaler; stock reserved and ledger updated.",
  },
  APPROVED: {
    label: "Approved",
    tone: "success",
    description: "Approved by wholesaler.",
  },
  HELD: {
    label: "On hold",
    tone: "danger",
    description: "Paused by business rules (such as credit limit) or held by wholesaler.",
  },
  ON_HOLD: {
    label: "On hold",
    tone: "danger",
    description: "Paused for wholesaler review before stock can be reserved.",
  },
  PARTIALLY_FULFILLED: {
    label: "Partially confirmed",
    tone: "info",
    description: "Approved for available stock quantities.",
  },
  REJECTED: {
    label: "Rejected",
    tone: "danger",
    description: "Declined by wholesaler; no stock or credit balance changed.",
  },
  RECEIVED: {
    label: "Message received",
    tone: "neutral",
  },
  NORMALIZED: {
    label: "Message cleaned up",
    tone: "neutral",
  },
  EXTRACTED: {
    label: "Read the order lines",
    tone: "ai",
  },
  MATCHED: {
    label: "Matched to catalogue",
    tone: "ai",
  },
  VALIDATED: {
    label: "Rules checked",
    tone: "neutral",
  },
  PROCESSED: {
    label: "Processed",
    tone: "success",
  },
  SENT_GUARDED: {
    label: "Reply sent (safety-checked)",
    tone: "success",
    description: "Checked by the safety filter before sending to the retailer.",
  },
  PROVIDER_UNAVAILABLE: {
    label: "Reader offline",
    tone: "danger",
    description: "Voice or photo AI reader is not connected yet.",
  },
  FAILED: {
    label: "Could not read",
    tone: "danger",
  },
  RETRYABLE_FAILURE: {
    label: "Paused — ready to retry",
    tone: "warning",
    description: "AI request hit a temporary rate limit. Original message is safely preserved for retry.",
  },
  PASSED: {
    label: "Safety check passed",
    tone: "success",
  },
  REWRITTEN: {
    label: "Adjusted for safety",
    tone: "warning",
  },
  BLOCKED: {
    label: "Blocked by safety rule",
    tone: "danger",
  },
  AVAILABLE: {
    label: "In stock",
    tone: "success",
  },
  PARTIAL: {
    label: "Partial stock",
    tone: "warning",
  },
  OUT_OF_STOCK: {
    label: "Out of stock",
    tone: "danger",
  },
  ACTIVE: {
    label: "Active",
    tone: "success",
  },
  PENDING: {
    label: "Waiting",
    tone: "info",
  },
  NOT_READY: {
    label: "Needs reply first",
    tone: "warning",
  },
};

export function getStatusLabel(code?: string | null): LabelDescriptor {
  if (!code) return { label: "Updated", tone: "neutral" };
  const key = code.trim().toUpperCase();
  if (ORDER_STATUS_LABELS[key]) {
    return ORDER_STATUS_LABELS[key];
  }
  return {
    label: humanizeCode(code),
    tone: "neutral",
  };
}

const PROVIDER_MODE_LABELS: Record<string, LabelDescriptor> = {
  real_inference: {
    label: "AI understood",
    tone: "ai",
    description: "Processed using live AI reading and smart catalogue matching.",
  },
  deterministic: {
    label: "Rule check",
    tone: "neutral",
    description: "Checked strictly by fixed arithmetic and wholesaler policy rules — never guessed by AI.",
  },
  local_fallback: {
    label: "Backup matcher",
    tone: "warning",
    description: "Used local word matching because the cloud AI matcher was unavailable.",
  },
  unavailable: {
    label: "Tool offline",
    tone: "danger",
    description: "Required AI reader could not run, so nothing was guessed.",
  },
};

export function getProviderLabel(mode?: string | null): LabelDescriptor {
  if (!mode) return PROVIDER_MODE_LABELS.deterministic;
  const key = mode.trim().toLowerCase();
  if (PROVIDER_MODE_LABELS[key]) {
    return PROVIDER_MODE_LABELS[key];
  }
  return {
    label: humanizeCode(mode),
    tone: "neutral",
  };
}

const STEP_LABELS: Record<string, string> = {
  MESSAGE_RECEIVED: "Message received",
  LANGUAGE_DETECTED: "Detected language",
  EXTRACTION_COMPLETED: "Read the order lines",
  CATALOGUE_SEARCHED: "Matched to catalogue",
  SIE_RERANKING_COMPLETED: "Ranked closest product options",
  STOCK_CHECKED: "Credit and stock checked — Stock check",
  CREDIT_CHECKED: "Credit check",
  BUSINESS_RULES_EVALUATED: "Checked business rules",
  GUARD_EXECUTED: "Safety check",
  CLARIFICATION_REQUESTED: "Asked retailer to clarify",
  APPROVAL_REQUESTED: "Ready for your approval",
  ORDER_HELD: "Placed order on hold",
  ORDER_APPROVED: "Approved and reserved stock",
  ORDER_REJECTED: "Rejected by wholesaler",
  APPROVAL_VALIDATION_FAILED: "Approval stopped by safety rule",
  MULTIMODAL_INGESTION_UNAVAILABLE: "Could not read attachment",
  GEMINI_RATE_LIMITED: "AI quota paused — message saved",
  EXTRACTION_FAILED: "AI reading failed — message saved",
};

export function getStepLabel(stepName?: string | null): string {
  if (!stepName) return "Completed step";
  const key = stepName.trim().toUpperCase();
  if (key === "STOCK_CHECKED") return "Stock check";
  return STEP_LABELS[key] || humanizeCode(stepName);
}

export function getMatchStrengthLabel(confidence: number, decision?: string): LabelDescriptor {
  if (decision === "AUTO_MATCHED" || confidence >= 0.9) {
    return {
      label: "Strong match",
      tone: "success",
      description: "Product brand, pack size, and unit closely match the retailer phrase.",
    };
  }
  if (decision === "NEEDS_CONFIRMATION" || confidence >= 0.7) {
    return {
      label: "Please check",
      tone: "warning",
      description: "Close match found, or multiple variants exist — worth confirming.",
    };
  }
  return {
    label: "Could not match",
    tone: "danger",
    description: "Not confident enough to pick a SKU automatically — asked retailer to clarify.",
  };
}

export function getMatchingMethodLabel(method?: string | null): { label: string; isAi: boolean } {
  switch (method) {
    case "sie_encode_score":
      return { label: "AI smart match", isAi: true };
    case "sie_encode_only":
      return { label: "AI meaning match", isAi: true };
    case "fallback_local_lexical":
      return { label: "Backup matcher", isAi: false };
    default:
      return { label: humanizeCode(method), isAi: false };
  }
}

export function getLanguageChip(code?: string | null): { short: string; full: string } {
  switch ((code || "").toLowerCase()) {
    case "bn":
      return { short: "বাংলা", full: "Bengali (বাংলা)" };
    case "hi":
      return { short: "हिन्दी", full: "Hindi (हिन्दी)" };
    case "en":
      return { short: "English", full: "English" };
    default:
      return { short: code ? code.toUpperCase() : "Text", full: "Auto" };
  }
}

export const TECHNICAL_TOOLTIPS = {
  aiUnderstood:
    "AI read the retailer's informal message or found matching catalogue products by meaning, even across Hindi/Bengali slang.",
  ruleCheck:
    "Checked using fixed shop math (live stock counts, fixed selling prices, and credit limits). AI never overrides these numbers.",
  backupMatcher:
    "When the cloud AI matcher is offline, OrderSathhi falls back to local word matching so you know the difference.",
  creditLimit:
    "Maximum unpaid credit allowed for this shop. Available credit = Credit limit minus unpaid dues.",
  matchConfidence:
    "How sure OrderSathhi is that the retailer's phrase refers to a specific SKU. Below 90%, it asks instead of guessing.",
  safetyGuard:
    "Every outgoing message is safety-checked so OrderSathhi never quotes wrong totals or promises confirmation before you approve.",
  aiReadyCatalog:
    "This product and all its retailer nicknames are indexed in memory so AI can match slang like '12 wala box' accurately.",
};

export function formatPlainCurrencyText(text?: string | null): string {
  if (!text) return "";
  return text.replace(/\bINR\s+([0-9,]+(?:\.[0-9]{1,2})?)/gi, "₹$1");
}

export function formatPlainMatchExplanation(raw?: string | null): string {
  if (!raw) return "Matched based on product name, brand, and pack size.";
  const cleaned = raw
    .replace(/Stage 1:\s*SIE Encode\s*\([^)]*\)\s*\|\s*Stage 2:\s*SIE Score\s*\([^)]*\)/gi, "AI meaning & size match")
    .replace(/Stage 1:\s*SIE Encode\s*\([^)]*\)\s*\|\s*Stage 2 unavailable\s*\([^)]*\)/gi, "AI meaning match (backup size check)")
    .replace(/Local lexical \+ trigram fallback\s*\([^)]*\)/gi, "Backup word similarity match")
    .replace(/Top candidate score \([0-9.]+\) is below confirmation threshold \([0-9.]+\)\.\s*Clarification required\./gi, "Not certain enough to auto-pick — needs confirmation.")
    .replace(/pack\/size cue \[([^\]]+)\] verified against/gi, "pack size ($1) matches")
    .replace(/alias cue '([^']+)' matched/gi, "matched nickname '$1'")
    .replace(/brand token '([^']+)' verified in query/gi, "brand '$1' matched")
    .replace(/unit '([^']+)' matches requested '([^']+)'/gi, "unit '$1' matches");
  return cleaned.trim();
}

export function formatPlainClarificationReason(reason?: string | null): string {
  if (!reason) return "Need clearer product details before reserving stock.";
  if (reason.toLowerCase().includes("below confirmation threshold")) {
    return "No exact catalogue item found — asked the retailer to clarify brand or pack size.";
  }
  return formatPlainCurrencyText(reason)
    .replace(/\bNEEDS_CONFIRMATION\b/g, "please confirm")
    .replace(/\bUNMATCHED\b/g, "could not match");
}

export function formatPlainAuditSummary(log: {
  step_name: string;
  provider_mode?: string | null;
  summary: string;
  details_json?: Record<string, unknown> | null;
}): string {
  const step = (log.step_name || "").toUpperCase();
  const s = log.summary || "";
  const isFallback = (log.provider_mode || "").toLowerCase() === "local_fallback";

  if (step === "MESSAGE_RECEIVED") {
    return formatPlainCurrencyText(s.replace(/\s*\(RET-\d+\)/g, ""));
  }

  if (step === "LANGUAGE_DETECTED") {
    const langCode = String(log.details_json?.detected_language || "");
    if (langCode) {
      return `Detected ${getLanguageChip(langCode).full} message.`;
    }
    const m = s.match(/Detected language '([^']+)'/i);
    if (m) return `Detected ${getLanguageChip(m[1]).full} message.`;
    return "Detected message language.";
  }

  if (step === "EXTRACTION_COMPLETED") {
    const countMatch = s.match(/Extracted (\d+) order line/i);
    const count = countMatch ? countMatch[1] : "the";
    if (isFallback || s.includes("local_rule_fallback")) {
      return `Backup rule reader found ${count} item line(s).`;
    }
    return `AI read ${count} item line(s) from the message.`;
  }

  if (step === "CATALOGUE_SEARCHED") {
    const countMatch = s.match(/Matched (\d+) item/i);
    const count = countMatch ? countMatch[1] : "the";
    if (isFallback || s.toLowerCase().includes("local lexical fallback")) {
      return `Backup word matcher checked ${count} item(s) against your catalogue.`;
    }
    return `AI matched ${count} item(s) against your product catalogue.`;
  }

  if (step === "SIE_RERANKING_COMPLETED") {
    const countMatch = s.match(/for (\d+) item/i);
    const count = countMatch ? countMatch[1] : "the";
    return `AI double-checked closest pack sizes for ${count} item(s).`;
  }

  if (step === "STOCK_CHECKED") {
    return s.replace(/inventory/i, "godown stock");
  }

  if (step === "CREDIT_CHECKED") {
    if (s.includes("INR 0.00")) {
      return "Credit limit checked (final order value pending item clarification).";
    }
    return formatPlainCurrencyText(s);
  }

  if (step === "BUSINESS_RULES_EVALUATED") {
    const rec = String(log.details_json?.recommended_status || "");
    const statusLabel = rec ? getStatusLabel(rec).label : "";
    const totalMatch = s.match(/Total=INR\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    const totalNum = totalMatch ? Number(totalMatch[1].replace(/,/g, "")) : null;
    const creditOk = s.includes("Credit=PASS");
    const clarMatch = s.match(/Clarifications=(\d+)/i);
    const parts: string[] = [];
    if (statusLabel) parts.push(`Outcome: ${statusLabel}`);
    if (totalNum !== null) {
      parts.push(totalNum === 0 ? "Price pending" : `Total ₹${totalMatch?.[1]}`);
    }
    parts.push(creditOk ? "Credit OK" : "Credit review needed");
    if (clarMatch) parts.push(`${clarMatch[1]} item(s) need clarity`);
    return parts.join(" · ");
  }

  if (step === "GUARD_EXECUTED") {
    if (s.includes("BLOCKED")) return "Blocked an unsafe draft message before sending.";
    if (s.includes("REWRITTEN")) return "Rewrote reply automatically to obey shop pricing and approval rules.";
    return "Outgoing reply passed all safety checks.";
  }

  if (step === "CLARIFICATION_REQUESTED") {
    const totalMatch = s.match(/Total:\s*INR\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    const totalNum = totalMatch ? Number(totalMatch[1].replace(/,/g, "")) : 0;
    return totalNum > 0
      ? `Asked retailer to clarify remaining item(s) (subtotal ₹${totalMatch?.[1]}).`
      : "Asked retailer to clarify unclear item(s) before pricing.";
  }

  if (step === "APPROVAL_REQUESTED") {
    const totalMatch = s.match(/Total:\s*INR\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
    return totalMatch
      ? `Order (₹${totalMatch[1]}) passed all rule checks and is waiting for your approval.`
      : "Order passed all rule checks and is waiting for your approval.";
  }

  if (step === "ORDER_HELD") {
    return formatPlainCurrencyText(s.replace(/\bHELD\b/g, "On hold"));
  }

  return formatPlainCurrencyText(
    s
      .replace(/\bNEEDS_CLARIFICATION\b/g, "Needs your reply")
      .replace(/\bPENDING_APPROVAL\b/g, "Waiting for your approval")
      .replace(/\bPARTIALLY_FULFILLED\b/g, "Partially confirmed")
      .replace(/\bCONFIRMED\b/g, "Confirmed")
      .replace(/\bREJECTED\b/g, "Rejected")
      .replace(/\bHELD\b/g, "On hold")
      .replace(/\bPASSED\b/g, "passed"),
  );
}
