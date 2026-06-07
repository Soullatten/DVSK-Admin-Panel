import { apiClient } from "./client";

export interface LookItem {
  id: string;
  position: number;
  hotspotX: number | null;
  hotspotY: number | null;
  product: {
    id: string;
    name: string;
    slug: string;
    basePrice: string;
    salePrice: string | null;
    isActive: boolean;
    images: Array<{ url: string }>;
  };
}

export interface LookItemPayload {
  productId: string;
  hotspotX?: number | null;
  hotspotY?: number | null;
}

export interface AdminLook {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  heroImage: string;
  isActive: boolean;
  isFeatured: boolean;
  position: number;
  items: LookItem[];
  createdAt: string;
  updatedAt: string;
}

interface Envelope<T> { success: boolean; data: T }

export const lookService = {
  list: async (includeInactive = true) => {
    const res = await apiClient.get<Envelope<AdminLook[]>>("/looks", {
      params: includeInactive ? { includeInactive: "true" } : {},
    });
    return res.data.data;
  },
  get: async (id: string) => {
    const res = await apiClient.get<Envelope<AdminLook>>(`/looks/${id}`);
    return res.data.data;
  },
  create: async (payload: {
    name: string;
    description?: string;
    heroImage: string;
    isActive?: boolean;
    isFeatured?: boolean;
    items?: LookItemPayload[];
    productIds?: string[];
  }) => {
    const res = await apiClient.post<Envelope<AdminLook>>("/looks", payload);
    return res.data.data;
  },
  update: async (id: string, payload: Partial<{
    name: string;
    description: string;
    heroImage: string;
    isActive: boolean;
    isFeatured: boolean;
    items: LookItemPayload[];
    productIds: string[];
  }>) => {
    const res = await apiClient.put<Envelope<AdminLook>>(`/looks/${id}`, payload);
    return res.data.data;
  },
  remove: async (id: string) => {
    await apiClient.delete(`/looks/${id}`);
  },
};
