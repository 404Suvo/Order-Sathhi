import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { getStatusLabel, type SemanticTone } from "./labels";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatOrderTotal(
  amount: number,
  status?: string | null,
  pendingLabel = "Price pending",
): { text: string; isPending: boolean } {
  if (amount <= 0 && (status === "NEEDS_CLARIFICATION" || status === "RECEIVED" || status === "EXTRACTED")) {
    return { text: pendingLabel, isPending: true };
  }
  return { text: formatINR(amount), isPending: false };
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function formatRelativeTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffSec = Math.round((Date.now() - d.getTime()) / 1000);
  if (Math.abs(diffSec) < 60) return "Just now";
  const mins = Math.round(diffSec / 60);
  if (Math.abs(mins) < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (Math.abs(hrs) < 24) return `${hrs}h ago`;
  return formatDateTime(iso);
}

export function languageLabel(code?: string | null): string {
  switch (code) {
    case "bn":
      return "Bengali (বাংলা)";
    case "hi":
      return "Hindi (हिन्दी)";
    case "en":
      return "English";
    default:
      return code ? code.toUpperCase() : "Auto";
  }
}

export function statusVariant(status: string): SemanticTone {
  return getStatusLabel(status).tone;
}

export function hasIndicScript(text?: string | null): boolean {
  if (!text) return false;
  return /[\u0980-\u09FF\u0900-\u097F]/.test(text);
}

export function getMessageDisplayText(m: {
  input_type: string;
  original_content: string;
  extracted_raw_text?: string | null;
  media_filename?: string | null;
}): string {
  if (m.input_type === "text") {
    return m.original_content;
  }
  if (m.extracted_raw_text) {
    return m.extracted_raw_text;
  }
  if (m.media_filename) {
    return `Uploaded ${m.input_type} file (${m.media_filename})`;
  }
  return m.original_content;
}
