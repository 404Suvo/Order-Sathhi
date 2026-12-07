export type OrderStatus =
  | "RECEIVED"
  | "EXTRACTED"
  | "MATCHED"
  | "VALIDATED"
  | "NEEDS_CLARIFICATION"
  | "HELD"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "CONFIRMED"
  | "PARTIALLY_FULFILLED";

export interface Retailer {
  id: string;
  name: string;
  shop_name: string;
  city: string;
  gstin?: string | null;
  phone: string;
  preferred_language: string;
  credit_limit: number;
  outstanding_amount: number;
  available_credit: number;
  account_status: string;
  is_synthetic: boolean;
  created_at: string;
}

export interface OrderBrief {
  order_id: string;
  status: OrderStatus;
  approval_status: string;
  total_amount: number;
  delivery_date?: string | null;
  created_at: string;
}

export interface RetailerDetail extends Retailer {
  orders: OrderBrief[];
}

export interface ProductAlias {
  id: number;
  product_id: string;
  alias: string;
  language: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  brand: string;
  variant?: string | null;
  pack_size: string;
  units_per_box: number;
  unit: string;
  selling_price: number;
  available_stock: number;
  category: string;
  min_bulk_qty?: number | null;
  bulk_discount_pct: number;
  embedding_model?: string | null;
  has_embedding: boolean;
  is_synthetic: boolean;
  aliases: ProductAlias[];
}

export interface CatalogueCandidate {
  product_id: string;
  sku: string;
  name: string;
  brand: string;
  pack_size: string;
  unit: string;
  units_per_box: number;
  selling_price: number;
  available_stock: number;
  stage1_similarity: number;
  rerank_score: number;
  final_confidence: number;
  match_explanation: string;
}

export interface CatalogueMatchResult {
  mentioned_name: string;
  suggested_product?: CatalogueCandidate | null;
  sku?: string | null;
  confidence_score: number;
  decision: "AUTO_MATCHED" | "NEEDS_CONFIRMATION" | "UNMATCHED";
  matching_method: string;
  provider_mode: "real_inference" | "local_fallback";
  explanation: string;
  alternatives: CatalogueCandidate[];
}

export interface Message {
  id: string;
  retailer_id: string;
  direction: "inbound" | "outbound";
  input_type: "text" | "audio" | "image" | "pdf";
  original_content: string;
  media_filename?: string | null;
  media_mime_type?: string | null;
  extracted_raw_text?: string | null;
  normalized_text?: string | null;
  detected_language?: string | null;
  processing_status: string;
  retry_count?: number;
  error_message?: string | null;
  extracted_payload_json?: Record<string, unknown> | null;
  order_id?: string | null;
  timestamp: string;
}

export interface OrderItem {
  id: number;
  order_id: string;
  product_id?: string | null;
  product_name?: string | null;
  sku?: string | null;
  mentioned_name: string;
  requested_quantity: number;
  requested_unit?: string | null;
  approved_quantity: number;
  unit_price: number;
  discount_amount: number;
  line_total: number;
  match_confidence: number;
  match_method: string;
  match_explanation?: string | null;
  candidates_json?: CatalogueCandidate[] | null;
  fulfilment_status: string;
}

export interface AuditLog {
  id: number;
  order_id?: string | null;
  message_id?: string | null;
  retailer_id?: string | null;
  step_name: string;
  actor: string;
  provider_mode: "real_inference" | "local_fallback" | "deterministic" | "unavailable" | string;
  status: string;
  summary: string;
  details_json?: Record<string, unknown> | null;
  created_at: string;
}

export interface ApprovalLog {
  id: number;
  order_id: string;
  action: string;
  actor: string;
  notes?: string | null;
  previous_status: string;
  new_status: string;
  approved_items_snapshot_json?: Record<string, unknown>[] | null;
  created_at: string;
}

export interface GuardLog {
  id: number;
  order_id?: string | null;
  message_id?: string | null;
  retailer_id?: string | null;
  generated_message: string;
  guard_verdict: string;
  guard_reason: string;
  model_or_provider: string;
  sie_raw_verdict?: string | null;
  deterministic_checks_json?: Record<string, unknown> | null;
  timestamp: string;
}

export interface OrderSummary {
  order_id: string;
  retailer_id: string;
  retailer_name: string;
  shop_name: string;
  preferred_language: string;
  status: OrderStatus;
  approval_status: string;
  total_amount: number;
  item_count: number;
  delivery_date?: string | null;
  hold_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BusinessValidationReport {
  inventory_checks: Array<{
    product_id?: string | null;
    sku?: string | null;
    mentioned_name: string;
    requested_quantity: number;
    available_stock: number;
    allocatable_quantity: number;
    status: string;
    note: string;
  }>;
  pricing_breakdown: Array<{
    product_id?: string | null;
    sku?: string | null;
    name: string;
    quantity: number;
    catalogue_price: number;
    applied_unit_price: number;
    price_source: string;
    bulk_discount_pct: number;
    discount_amount: number;
    line_total: number;
  }>;
  subtotal_amount: number;
  total_discount_amount: number;
  total_amount: number;
  credit_check: {
    retailer_id: string;
    account_status: string;
    credit_limit: number;
    outstanding_amount: number;
    available_credit: number;
    order_amount: number;
    projected_outstanding: number;
    credit_exceeded_by: number;
    passed: boolean;
    reason: string;
  };
  minimum_order_value: number;
  minimum_order_met: boolean;
  recommended_status: OrderStatus;
  hold_reasons: string[];
  clarification_questions: Array<{
    mentioned_name: string;
    requested_quantity?: number | null;
    requested_unit?: string | null;
    decision?: string;
    confidence?: number;
    reason: string;
    candidates?: Array<{
      product_id: string;
      sku: string;
      name: string;
      pack_size: string;
      unit: string;
      price: number;
      confidence: number;
    }>;
  }>;
  validation_summary: string;
}

export interface OrderDetail extends OrderSummary {
  special_instructions?: string | null;
  validation_report_json?: BusinessValidationReport | null;
  clarification_questions_json?: BusinessValidationReport["clarification_questions"] | null;
  retailer?: Retailer | null;
  items: OrderItem[];
  messages: Message[];
  audit_logs: AuditLog[];
  approval_logs: ApprovalLog[];
  guard_logs: GuardLog[];
}

export interface MessageProcessResponse {
  message: Message;
  order?: OrderDetail | null;
  reply_message?: Message | null;
  guard_log?: GuardLog | null;
  activity_logs: AuditLog[];
  provider_status: Record<string, unknown>;
}

export interface DashboardStats {
  total_orders: number;
  pending_approvals: number;
  confirmed_orders: number;
  orders_on_hold: number;
  needs_clarification: number;
  rejected_orders: number;
  total_confirmed_revenue: number;
  pending_pipeline_value: number;
  low_stock_alerts: Product[];
  recent_orders: OrderSummary[];
  recent_messages: Message[];
  recent_activity: AuditLog[];
  system_capabilities: {
    gemini_configured: boolean;
    gemini_model: string;
    gemini_transcribe_model: string;
    sie_configured: boolean;
    sie_encode_model: string;
    sie_score_model: string;
    sie_guard_model: string;
    synthetic_seed_notice: string;
  };
}

export interface DemoScenario {
  id: string;
  title: string;
  retailer_id: string;
  input_type: "text" | "audio" | "image" | "pdf";
  language_hint: string;
  text?: string;
  asset_key?: string;
  asset_url?: string;
}

export interface OrderWsEvent {
  event: string;
  timestamp?: string;
  data: Record<string, unknown>;
}
