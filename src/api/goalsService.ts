// GOALS PAGE TEST — added 2026-06-07
// New file on branch `admin-goals-test`. Delete to revert.
//
// API client for the Goals feature. Mirrors the existing *Service.ts pattern
// (uses the shared apiClient with its Firebase-token interceptor). The backend
// wraps responses as { success, data, message }, so we unwrap `.data.data`.
import { apiClient } from "./client";

export interface Goal {
  id: string;
  name: string;
  image_url: string;
  image_public_id: string | null;
  target_price: number;
  current_profit: number;
  progress_percentage: number;
  amount_to_go: number;
  status: "active" | "achieved" | "archived";
  category: string | null;
  notes: string | null;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface ProfitInfo {
  current_profit: number;
  total_revenue: number;
}

export interface GoalPayload {
  name: string;
  image_url: string;
  image_public_id?: string | null;
  target_price: number;
  category?: string | null;
  notes?: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const unwrap = (res: any) => res?.data?.data ?? res?.data;

/** True if a goal's media URL points to a video (Cloudinary or by extension). */
export function isVideoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(url) || /\/video\/upload\//i.test(url);
}

export const goalsService = {
  list: async (): Promise<Goal[]> => unwrap(await apiClient.get("/admin/goals")) ?? [],

  get: async (id: string): Promise<Goal> => unwrap(await apiClient.get(`/admin/goals/${id}`)),

  create: async (payload: GoalPayload): Promise<Goal> =>
    unwrap(await apiClient.post("/admin/goals", payload)),

  update: async (id: string, payload: Partial<GoalPayload> & { status?: string }): Promise<Goal> =>
    unwrap(await apiClient.patch(`/admin/goals/${id}`, payload)),

  remove: async (id: string): Promise<void> => {
    await apiClient.delete(`/admin/goals/${id}`);
  },

  // Upload a local file -> returns { url, publicId } of the DVSK-hosted image.
  uploadImage: async (file: File): Promise<{ url: string; publicId: string }> => {
    const formData = new FormData();
    formData.append("image", file);
    return unwrap(
      await apiClient.post("/admin/goals/upload-image", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
    );
  },

  // Paste an image URL -> backend fetches + re-hosts it -> returns { url, publicId }.
  fetchImage: async (url: string): Promise<{ url: string; publicId: string }> =>
    unwrap(await apiClient.post("/admin/goals/fetch-image", { url })),

  getProfit: async (): Promise<ProfitInfo> => unwrap(await apiClient.get("/admin/profit")),

  setProfit: async (current_profit: number): Promise<{ current_profit: number }> =>
    unwrap(await apiClient.patch("/admin/profit", { current_profit })),
};
