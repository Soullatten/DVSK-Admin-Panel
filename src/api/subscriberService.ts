// dvsk-admin/src/api/subscriberService.ts
import { apiClient } from "./client";

export interface ApiSubscriber {
  id: string;
  email: string;
  source: string;
  userId?: string | null;
  country?: string | null;
  confirmed: boolean;
  unsubscribedAt: string | null;
  tags?: string | null;
  subscribedAt: string;
  updatedAt: string;
}

export interface SubscriberStats {
  total: number;
  active: number;
  inactive: number;
  last30days: number;
  bySource: Array<{ source: string; count: number }>;
}

interface Envelope<T> {
  success: boolean;
  data: T;
  message?: string;
}

interface PageMeta {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

interface ListResponse {
  subscribers: ApiSubscriber[];
  pagination: PageMeta;
}

interface BroadcastResult {
  attempted: number;
  sent: number;
  failed: number;
  failures?: Array<{ email: string; error: string }>;
}

export const subscriberService = {
  list: async (params?: {
    page?: number;
    limit?: number;
    status?: "active" | "inactive" | "all";
    source?: string;
    search?: string;
  }): Promise<ListResponse> => {
    const res = await apiClient.get<Envelope<ListResponse>>("/admin/subscribers", { params });
    return res.data?.data ?? { subscribers: [], pagination: { page: 1, limit: 50, total: 0, pages: 0 } };
  },

  stats: async (): Promise<SubscriberStats> => {
    const res = await apiClient.get<Envelope<SubscriberStats>>("/admin/subscribers/stats");
    return res.data?.data ?? { total: 0, active: 0, inactive: 0, last30days: 0, bySource: [] };
  },

  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/admin/subscribers/${id}`);
  },

  // Send a single email to every active subscriber. Returns counts.
  broadcast: async (payload: {
    templateKey: string;
    variables?: Record<string, any>;
    subjectOverride?: string;
    sourceFilter?: string;
  }): Promise<BroadcastResult> => {
    const res = await apiClient.post<Envelope<BroadcastResult>>("/admin/subscribers/broadcast", payload);
    return res.data?.data ?? { attempted: 0, sent: 0, failed: 0 };
  },
};
