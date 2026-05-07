import { apiClient as api } from "./client";

// ── Types matching the backend's EmailLog + template catalog ────────────────
export interface EmailTemplateVar {
  name: string;
  label: string;
  sample: string;
  multiline?: boolean;
  list?: boolean;
}

export interface EmailTemplate {
  key: string;
  label: string;
  description: string;
  defaultSubject: string;
  variables: EmailTemplateVar[];
}

export interface TemplateListResponse {
  mockMode: boolean;
  testMode: boolean;
  testRecipient: string;
  fromName: string;
  fromEmail: string;
  templates: EmailTemplate[];
}

export interface PreviewResponse {
  html: string;
  subject: string;
}

export interface SendResponse {
  ok: boolean;
  status: "SENT" | "MOCKED" | "FAILED";
  emailLogId: string;
  messageId?: string;
  errorMessage?: string;
  finalRecipient: string;
  wasTestRedirect: boolean;
  wasMocked: boolean;
}

export interface SuggestResponse {
  subject: string;
  intro: string;
  ai: boolean;
}

// Customer detail bundle returned by /admin/email/customer/:userId
export interface CustomerBundle {
  user: {
    id: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    avatar: string | null;
    role: string;
    createdAt: string;
    defaultAddress: {
      fullName: string;
      addressLine1: string;
      addressLine2: string | null;
      city: string;
      state: string;
      pincode: string;
      country: string;
      phone: string;
    } | null;
  };
  stats: {
    totalOrders: number;
    totalSpent: number;
  };
  orders: Array<{
    id: string;
    orderNumber: string;
    total: number;
    status: string;
    createdAt: string;
    itemCount: number;
    firstItem: { name: string; image: string | null } | null;
  }>;
  emails: Array<{
    id: string;
    templateKey: string;
    subject: string;
    toEmail: string;
    status: string;
    wasMocked: boolean;
    wasTestRedirect: boolean;
    triggeredBy: string | null;
    createdAt: string;
    sentAt: string | null;
  }>;
}

export interface EmailLog {
  id: string;
  templateKey: string;
  subject: string;
  toEmail: string;
  intendedEmail: string | null;
  orderId: string | null;
  userId: string | null;
  status: "PENDING" | "SENT" | "FAILED" | "MOCKED";
  messageId: string | null;
  errorMessage: string | null;
  wasMocked: boolean;
  wasTestRedirect: boolean;
  variables: any;
  triggeredBy: string | null;
  createdAt: string;
  sentAt: string | null;
}

// Helper: most admin endpoints wrap their payload as { success, data }.
function unwrap<T>(res: any): T {
  return (res?.data?.data ?? res?.data) as T;
}

// ── API methods ──────────────────────────────────────────────────────────────
export const emailService = {
  async listTemplates(): Promise<TemplateListResponse> {
    const res = await api.get("/admin/email/templates");
    return unwrap<TemplateListResponse>(res);
  },

  async preview(templateKey: string, variables: Record<string, any> = {}, subjectOverride?: string): Promise<PreviewResponse> {
    const res = await api.post("/admin/email/preview", {
      templateKey,
      variables,
      subjectOverride,
    });
    return unwrap<PreviewResponse>(res);
  },

  // Preview using a SPECIFIC order's real data (customer name, address,
  // items + images, totals — pulled live from the DB). What you see is
  // exactly what the customer will receive when you press Send.
  async previewForOrder(
    orderId: string,
    payload: { templateKey: string; subjectOverride?: string; variableOverrides?: Record<string, any> }
  ): Promise<PreviewResponse & { variables: Record<string, any> }> {
    const res = await api.post(`/admin/email/orders/${orderId}/preview`, payload);
    return unwrap(res);
  },

  async sendForOrder(
    orderId: string,
    payload: { templateKey: string; subjectOverride?: string; variableOverrides?: Record<string, any> }
  ): Promise<SendResponse> {
    const res = await api.post(`/admin/email/orders/${orderId}/send`, payload);
    return unwrap<SendResponse>(res);
  },

  async suggestForOrder(
    orderId: string,
    payload: { templateKey: string; intent?: string }
  ): Promise<SuggestResponse> {
    const res = await api.post(`/admin/email/orders/${orderId}/suggest`, payload);
    return unwrap<SuggestResponse>(res);
  },

  // Same Navya AI flow but for marketing broadcasts (no order context).
  // Used by the BroadcastEmailModal subject hint card.
  async suggestBroadcast(payload: {
    templateKey: string;
    intent?: string;
    variables?: Record<string, any>;
  }): Promise<{ subject: string; ai: boolean }> {
    const res = await api.post("/admin/email/suggest-broadcast", payload);
    return unwrap<{ subject: string; ai: boolean }>(res);
  },

  async listLogs(filters: { orderId?: string; userId?: string; status?: string; templateKey?: string; limit?: number; offset?: number; from?: string; to?: string } = {}): Promise<{ items: EmailLog[]; total: number; limit: number; offset: number }> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
    });
    const res = await api.get(`/admin/email/logs?${params.toString()}`);
    return unwrap(res);
  },

  // Bundle for the customer detail drawer — user info + stats + orders + emails.
  async getCustomerBundle(userId: string): Promise<CustomerBundle> {
    const res = await api.get(`/admin/email/customer/${userId}`);
    return unwrap<CustomerBundle>(res);
  },
};
