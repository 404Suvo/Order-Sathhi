import type {
  AuditLog,
  CatalogueMatchResult,
  DashboardStats,
  DemoScenario,
  Message,
  MessageProcessResponse,
  OrderDetail,
  OrderSummary,
  Product,
  Retailer,
  RetailerDetail,
} from "@/types";

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
export const WS_BASE_URL =
  process.env.NEXT_PUBLIC_WS_URL || API_BASE_URL.replace(/^http/, "ws");

async function performFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Network error";
    const isLocal =
      API_BASE_URL.includes("localhost") || API_BASE_URL.includes("127.0.0.1");
    throw new Error(
      isLocal
        ? `Cannot reach OrderSaathi backend at ${API_BASE_URL} (${detail}). Start FastAPI with: uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload`
        : `Cannot reach OrderSaathi backend at ${API_BASE_URL} (${detail}). Please verify the backend deployment and NEXT_PUBLIC_API_URL.`,
    );
  }
}

async function parseErrorDetail(res: Response): Promise<string> {
  try {
    const payload = await res.json();
    return payload.detail || JSON.stringify(payload);
  } catch {
    return (await res.text()) || `HTTP ${res.status}`;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await performFetch(`${API_BASE_URL}${path}`, init);
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res));
  }
  return res.json() as Promise<T>;
}

export function mediaUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_BASE_URL}${path}`;
}

let inflightDashboardStats: Promise<DashboardStats> | null = null;

export const api = {
  getDashboardStats: () => {
    if (!inflightDashboardStats) {
      inflightDashboardStats = apiFetch<DashboardStats>("/api/v1/dashboard/stats").finally(() => {
        inflightDashboardStats = null;
      });
    }
    return inflightDashboardStats;
  },
  getHealth: () => apiFetch<Record<string, unknown>>("/api/v1/health"),
  getAgentActivity: (params?: { order_id?: string; provider_mode?: string }) => {
    const qs = new URLSearchParams();
    if (params?.order_id) qs.set("order_id", params.order_id);
    if (params?.provider_mode) qs.set("provider_mode", params.provider_mode);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<AuditLog[]>(`/api/v1/agent/activity${suffix}`);
  },
  listRetailers: () => apiFetch<Retailer[]>("/api/v1/retailers"),
  getRetailer: (id: string) => apiFetch<RetailerDetail>(`/api/v1/retailers/${encodeURIComponent(id)}`),
  listProducts: (search?: string) =>
    apiFetch<Product[]>(`/api/v1/products${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  createProduct: (payload: Record<string, unknown>) =>
    apiFetch<Product>("/api/v1/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  updateProduct: (id: string, payload: Record<string, unknown>) =>
    apiFetch<Product>(`/api/v1/products/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  matchCatalogue: (payload: { query: string; unit_hint?: string; brand_hint?: string; pack_size_hint?: string }) =>
    apiFetch<CatalogueMatchResult>("/api/v1/catalogue/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  listOrders: (params?: { status?: string; retailer_id?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set("status", params.status);
    if (params?.retailer_id) qs.set("retailer_id", params.retailer_id);
    if (params?.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<OrderSummary[]>(`/api/v1/orders${suffix}`);
  },
  getOrder: (id: string) => apiFetch<OrderDetail>(`/api/v1/orders/${encodeURIComponent(id)}`),
  approveOrder: (
    orderId: string,
    payload: {
      actor: string;
      notes?: string;
      items?: Array<{ order_item_id: number; approved_quantity: number }>;
      confirmed: boolean;
    },
  ) =>
    apiFetch<OrderDetail>(`/api/v1/orders/${encodeURIComponent(orderId)}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  rejectOrder: (
    orderId: string,
    payload: { actor: string; reason: string; hold_instead?: boolean; confirmed: boolean },
  ) =>
    apiFetch<OrderDetail>(`/api/v1/orders/${encodeURIComponent(orderId)}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  clarifyOrder: (orderId: string, payload: { retailer_id: string; message_text: string; language_hint?: string }) =>
    apiFetch<MessageProcessResponse>(`/api/v1/orders/${encodeURIComponent(orderId)}/clarify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  listMessages: (retailerId?: string) =>
    apiFetch<Message[]>(`/api/v1/messages${retailerId ? `?retailer_id=${encodeURIComponent(retailerId)}` : ""}`),
  sendTextMessage: (payload: { retailer_id: string; text: string; language_hint?: string }) =>
    apiFetch<MessageProcessResponse>("/api/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, input_type: "text" }),
    }),
  retryMessage: (messageId: string, languageHint?: string) =>
    apiFetch<MessageProcessResponse>(
      `/api/v1/messages/${encodeURIComponent(messageId)}/retry${languageHint ? `?language_hint=${encodeURIComponent(languageHint)}` : ""}`,
      { method: "POST" },
    ),
  sendFileMessage: async (formData: FormData): Promise<MessageProcessResponse> => {
    const res = await performFetch(`${API_BASE_URL}/api/v1/messages`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      throw new Error(await parseErrorDetail(res));
    }
    return res.json() as Promise<MessageProcessResponse>;
  },
  listDemoScenarios: () => apiFetch<{ scenarios: DemoScenario[] }>("/api/v1/demo/scenarios"),
  fetchDemoAssetFile: async (assetUrl: string, filename: string, mimeType: string): Promise<File> => {
    const res = await performFetch(`${API_BASE_URL}${assetUrl}`);
    if (!res.ok) throw new Error(`Failed to load demo asset (${res.status})`);
    const blob = await res.blob();
    return new File([blob], filename, { type: mimeType || blob.type });
  },
};
