// src/config.ts
// Public-facing storefront URL (the React main website)
export const STOREFRONT_URL =
  (import.meta as { env?: { VITE_STOREFRONT_URL?: string } }).env?.VITE_STOREFRONT_URL ||
  "https://dvsk-alpha.vercel.app";
// DVSK main website backend — Render-hosted in production, override via
// VITE_API_URL for dev. Kept for any legacy importers; the canonical export
// for the API base now lives in src/api/client.ts.
export const API_BASE_URL =
  (import.meta as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL ||
  "https://dvsk-backend.onrender.com/api";