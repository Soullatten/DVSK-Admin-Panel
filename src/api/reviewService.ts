import { apiClient } from "./client";

export interface AdminReview {
  id: string;
  rating: number;
  title: string | null;
  text: string;
  isApproved: boolean;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string | null;
    email: string | null;
    avatar: string | null;
  } | null;
  product: {
    id: string;
    name: string;
    slug: string;
    images: Array<{ url: string }>;
  } | null;
}

export interface ReviewStats {
  pendingCount: number;
  approvedCount: number;
}

interface Envelope<T> {
  success: boolean;
  data: T;
  meta?: { page: number; limit: number; total: number; totalPages: number };
}

export const reviewService = {
  list: async (status: "all" | "pending" | "approved" = "all") => {
    const params = status === "all" ? undefined : { status };
    const res = await apiClient.get<Envelope<{ reviews: AdminReview[]; stats: ReviewStats }>>(
      "/reviews/admin/all",
      { params }
    );
    return res.data.data;
  },

  approve: async (id: string, isApproved: boolean) => {
    const res = await apiClient.put<Envelope<AdminReview>>(`/reviews/admin/${id}/approve`, { isApproved });
    return res.data.data;
  },

  remove: async (id: string) => {
    await apiClient.delete(`/reviews/admin/${id}`);
  },
};
