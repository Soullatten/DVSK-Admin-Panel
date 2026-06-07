import { apiClient } from "./client";

export const uploadProductImage = (file: File) => {
  const formData = new FormData();
  formData.append("image", file);
  return apiClient.post("/upload/product-image", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
};

// send multiple images with positions (0 = cover)
export const attachProductImages = (
  productId: string,
  images: { url: string; alt?: string }[]
) => apiClient.post(`/products/${productId}/images`, { images });

// Add variants for a product. Supports either:
//  - sizesStock: { S: 5, M: 3, L: 0 } — per-size stock map (recommended)
//  - sizes: ['S','M','L'] + stock: 5 — legacy shared-stock mode
export const addProductVariants = (
  productId: string,
  payload: {
    sizesStock?: Record<string, number>;
    sizes?: string[];
    color: string;
    colorHex?: string;
    priceOverride?: string;
    stock?: number;
  }
) => apiClient.post(`/products/${productId}/variants`, payload);