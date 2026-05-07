import { apiClient } from "./client";

// Matches the backend Coupon Prisma model
export interface BackendCoupon {
  id: string;
  code: string;
  description: string | null;
  discountType: "PERCENTAGE" | "FLAT";
  discountValue: string | number;
  maxDiscount: string | number | null;
  minOrderValue: string | number | null;
  usageLimit: number | null;
  usedCount: number;
  perUserLimit: number;
  validFrom: string;
  validUntil: string;
  isActive: boolean;
  createdAt: string;
}

export interface CreateCouponPayload {
  code: string;
  discountType: "PERCENTAGE" | "FLAT";
  discountValue: number;
  maxDiscount?: number;
  minOrderValue?: number;
  usageLimit?: number;
  perUserLimit?: number;
  validFrom: string; // ISO date
  validUntil: string; // ISO date
  description?: string;
}

function unwrap<T>(res: any): T {
  return (res?.data?.data ?? res?.data) as T;
}

export const couponService = {
  async list(): Promise<BackendCoupon[]> {
    const res = await apiClient.get("/admin/coupons");
    const data = unwrap<BackendCoupon[]>(res);
    return Array.isArray(data) ? data : [];
  },

  async create(payload: CreateCouponPayload): Promise<BackendCoupon> {
    const res = await apiClient.post("/admin/coupons", payload);
    return unwrap<BackendCoupon>(res);
  },

  async update(id: string, payload: Partial<CreateCouponPayload> & { isActive?: boolean }): Promise<BackendCoupon> {
    const res = await apiClient.put(`/admin/coupons/${id}`, payload);
    return unwrap<BackendCoupon>(res);
  },

  async delete(id: string): Promise<void> {
    await apiClient.delete(`/admin/coupons/${id}`);
  },
};
