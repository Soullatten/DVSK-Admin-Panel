import { io, type Socket } from "socket.io-client";
import { auth } from "./firebase";
import { getAuthToken, API_BASE_URL } from "../api/client";

// Derive the Socket.IO host from the same VITE_API_URL the REST client uses,
// so both connect to the same backend (local in dev, Render in production).
// Strip trailing /api since the socket server is mounted at the root.
// Bulletproof fallback: even if API_BASE_URL is somehow empty, default to
// the live Render backend so the packaged app still works.
const SOCKET_URL =
  (API_BASE_URL || "https://dvsk-backend.onrender.com/api").replace(/\/api\/?$/, "") ||
  "https://dvsk-backend.onrender.com";

export async function connectLiveFeed(): Promise<Socket> {
  let token = getAuthToken();
  try {
    if (auth.currentUser) {
      token = await auth.currentUser.getIdToken();
    }
  } catch {
    // fall back to whatever's stored
  }

  const socket = io(`${SOCKET_URL}/live`, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 2000,
  });

  return socket;
}
