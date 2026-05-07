import { useEffect, useMemo, useState } from "react";
import {
  Truck,
  Package,
  Search,
  Clock,
  Loader2,
  ChevronRight,
  X,
  Copy,
  ExternalLink,
  Save,
  MapPin,
  Hash,
  PackageCheck,
  PackageX,
  Sparkles,
  Calendar,
  User as UserIcon,
  Mail,
  Phone,
  Filter,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import { orderService, type ApiOrder } from "../api/orderService";
import type { Socket } from "socket.io-client";
import { connectLiveFeed } from "../lib/liveSocket";

// ─── Status configuration ──────────────────────────────────────────────────
// Each row carries its display tone (text), bg, border, and the order's
// position in the 6-step happy-path flow (-1 = terminal/cancelled).
const STATUS_FLOW: Record<string, { label: string; tone: string; bg: string; border: string; step: number }> = {
  PENDING:          { label: "Pending",          tone: "#ffd166", bg: "rgba(255,209,102,0.08)", border: "rgba(255,209,102,0.3)",  step: 0 },
  CONFIRMED:        { label: "Confirmed",        tone: "#7dd3fc", bg: "rgba(125,211,252,0.08)", border: "rgba(125,211,252,0.3)",  step: 1 },
  PROCESSING:       { label: "Processing",       tone: "#a78bfa", bg: "rgba(167,139,250,0.08)", border: "rgba(167,139,250,0.3)",  step: 2 },
  SHIPPED:          { label: "Shipped",          tone: "#ffebab", bg: "rgba(255,235,171,0.1)",  border: "rgba(255,235,171,0.4)",  step: 3 },
  OUT_FOR_DELIVERY: { label: "Out for Delivery", tone: "#fbbf24", bg: "rgba(251,191,36,0.1)",   border: "rgba(251,191,36,0.45)",  step: 4 },
  DELIVERED:        { label: "Delivered",        tone: "#34d399", bg: "rgba(52,211,153,0.08)",  border: "rgba(52,211,153,0.35)",  step: 5 },
  CANCELLED:        { label: "Cancelled",        tone: "#fca5a5", bg: "rgba(252,165,165,0.06)", border: "rgba(252,165,165,0.25)",  step: -1 },
  RETURNED:         { label: "Returned",         tone: "#fca5a5", bg: "rgba(252,165,165,0.06)", border: "rgba(252,165,165,0.25)",  step: -1 },
  REFUNDED:         { label: "Refunded",         tone: "#a78bfa", bg: "rgba(167,139,250,0.06)", border: "rgba(167,139,250,0.25)",  step: -1 },
};

const TIMELINE_STAGES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"];

// ─── Carriers — branded chip dropdown ──────────────────────────────────────
// Each carrier knows its colour theme so the drawer can show a "branded"
// chip when it's selected (visual hook so admin immediately sees which
// courier is set on the order without reading text).
const CARRIERS: { name: string; tone: string; bg: string }[] = [
  { name: "BlueDart",     tone: "#60a5fa", bg: "rgba(96,165,250,0.1)" },
  { name: "Delhivery",    tone: "#f87171", bg: "rgba(248,113,113,0.1)" },
  { name: "DTDC",         tone: "#fb923c", bg: "rgba(251,146,60,0.1)" },
  { name: "Ecom Express", tone: "#34d399", bg: "rgba(52,211,153,0.1)" },
  { name: "Shadowfax",    tone: "#a78bfa", bg: "rgba(167,139,250,0.1)" },
  { name: "XpressBees",   tone: "#fbbf24", bg: "rgba(251,191,36,0.1)" },
  { name: "India Post",   tone: "#f97316", bg: "rgba(249,115,22,0.1)" },
  { name: "FedEx",        tone: "#a855f7", bg: "rgba(168,85,247,0.1)" },
  { name: "DHL",          tone: "#facc15", bg: "rgba(250,204,21,0.1)" },
  { name: "UPS",          tone: "#92400e", bg: "rgba(146,64,14,0.15)" },
  { name: "Aramex",       tone: "#ef4444", bg: "rgba(239,68,68,0.1)" },
];

function buildTrackingUrl(carrier: string, trackingNumber: string): string | null {
  if (!carrier || !trackingNumber) return null;
  const c = carrier.toLowerCase();
  const t = encodeURIComponent(trackingNumber.trim());
  if (c.includes("bluedart"))    return `https://www.bluedart.com/tracking?awbNo=${t}`;
  if (c.includes("delhivery"))   return `https://www.delhivery.com/track-v2/package/${t}`;
  if (c.includes("dtdc"))        return `https://www.dtdc.in/tracking/tracking_results.asp?GO=Track&Type=awb&strCnno=${t}`;
  if (c.includes("ecom"))        return `https://ecomexpress.in/tracking/?awb_field=${t}`;
  if (c.includes("shadowfax"))   return `https://shadowfax.in/tracking/${t}`;
  if (c.includes("xpressbees"))  return `https://www.xpressbees.com/track?trackid=${t}`;
  if (c.includes("india post") || c.includes("post"))
                                 return `https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx?TrackingNo=${t}`;
  if (c.includes("fedex"))       return `https://www.fedex.com/fedextrack/?trknbr=${t}`;
  if (c.includes("dhl"))         return `https://www.dhl.com/in-en/home/tracking.html?tracking-id=${t}`;
  if (c.includes("ups"))         return `https://www.ups.com/track?tracknum=${t}`;
  if (c.includes("aramex"))      return `https://www.aramex.com/in/en/track/results?ShipmentNumber=${t}`;
  return null;
}

const formatINR = (n: number | string) =>
  `₹${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

const formatDateLong = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const initials = (name?: string | null) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

// Deterministic avatar gradient by name so the same customer always gets
// the same avatar tint across the page.
const avatarGradients = [
  "linear-gradient(135deg, #ffebab 0%, #d4b572 100%)",
  "linear-gradient(135deg, #a78bfa 0%, #6d28d9 100%)",
  "linear-gradient(135deg, #60a5fa 0%, #2563eb 100%)",
  "linear-gradient(135deg, #34d399 0%, #047857 100%)",
  "linear-gradient(135deg, #f87171 0%, #b91c1c 100%)",
  "linear-gradient(135deg, #fbbf24 0%, #b45309 100%)",
];
const gradientFor = (key: string) => {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return avatarGradients[Math.abs(h) % avatarGradients.length];
};

// ─── Component ─────────────────────────────────────────────────────────────
type FilterKey = "ACTIVE" | "PENDING" | "SHIPPED" | "DELIVERED" | "ALL";

const FILTER_TABS: { key: FilterKey; label: string; statuses: string[] }[] = [
  { key: "ACTIVE",    label: "Active",      statuses: ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY"] },
  { key: "PENDING",   label: "Need Action", statuses: ["PENDING", "CONFIRMED", "PROCESSING"] },
  { key: "SHIPPED",   label: "In Transit",  statuses: ["SHIPPED", "OUT_FOR_DELIVERY"] },
  { key: "DELIVERED", label: "Delivered",   statuses: ["DELIVERED"] },
  { key: "ALL",       label: "All",         statuses: [] },
];

export default function Shipments() {
  const [orders, setOrders] = useState<ApiOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKey>("ACTIVE");
  const [search, setSearch] = useState("");
  const [activeOrder, setActiveOrder] = useState<ApiOrder | null>(null);

  // Drawer editor state
  const [shipForm, setShipForm] = useState({ carrier: "", trackingNumber: "" });
  const [carrierIsCustom, setCarrierIsCustom] = useState(false);
  const [savingShip, setSavingShip] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);

  const refresh = async () => {
    try {
      const list = await orderService.list();
      setOrders(list);
    } catch {
      toast.error("Failed to load orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    let socket: Socket | null = null;
    let cancelled = false;
    (async () => {
      try {
        socket = await connectLiveFeed();
        if (cancelled) return;
        socket.on("order:placed", refresh);
        socket.on("order:status:updated", refresh);
        socket.on("order:tracking:updated", refresh);
      } catch {
        /* socket optional */
      }
    })();
    return () => {
      cancelled = true;
      socket?.off("order:placed");
      socket?.off("order:status:updated");
      socket?.off("order:tracking:updated");
    };
  }, []);

  useEffect(() => {
    if (!activeOrder) return;
    const carrier = activeOrder.shippingProvider || "";
    const isPreset = carrier && CARRIERS.some((c) => c.name === carrier);
    setCarrierIsCustom(!!carrier && !isPreset);
    setShipForm({
      carrier,
      trackingNumber: activeOrder.trackingNumber || "",
    });
  }, [activeOrder?.id]);

  const filtered = useMemo(() => {
    const tab = FILTER_TABS.find((t) => t.key === filter);
    let list = orders;
    if (tab && tab.statuses.length) list = list.filter((o) => tab.statuses.includes(o.status));
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (o) =>
          o.orderNumber?.toLowerCase().includes(q) ||
          o.user?.name?.toLowerCase().includes(q) ||
          o.user?.email?.toLowerCase().includes(q) ||
          o.address?.fullName?.toLowerCase().includes(q) ||
          o.address?.city?.toLowerCase().includes(q) ||
          o.trackingNumber?.toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, filter, search]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const o of orders) c[o.status] = (c[o.status] || 0) + 1;
    return {
      pending: (c.PENDING || 0) + (c.CONFIRMED || 0) + (c.PROCESSING || 0),
      shipped: (c.SHIPPED || 0) + (c.OUT_FOR_DELIVERY || 0),
      delivered: c.DELIVERED || 0,
      total: orders.length,
      revenue: orders.reduce((sum, o) => sum + Number(o.total || 0), 0),
    };
  }, [orders]);

  // Counts per filter tab (for the chips)
  const filterCounts = useMemo(() => {
    const result: Record<FilterKey, number> = { ACTIVE: 0, PENDING: 0, SHIPPED: 0, DELIVERED: 0, ALL: orders.length };
    for (const t of FILTER_TABS) {
      if (!t.statuses.length) continue;
      result[t.key] = orders.filter((o) => t.statuses.includes(o.status)).length;
    }
    return result;
  }, [orders]);

  const saveShipment = async () => {
    if (!activeOrder) return;
    if (!shipForm.carrier.trim() || !shipForm.trackingNumber.trim()) {
      toast.error("Both carrier and tracking number are required");
      return;
    }
    setSavingShip(true);
    try {
      const updated = await orderService.updateTracking(
        activeOrder.id,
        shipForm.carrier.trim(),
        shipForm.trackingNumber.trim()
      );
      if (updated) {
        setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        setActiveOrder(updated);
        toast.success(`Shipped via ${shipForm.carrier}`, { icon: "🚚" });
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Couldn't save shipment");
    } finally {
      setSavingShip(false);
    }
  };

  const advanceStatus = async (newStatus: string) => {
    if (!activeOrder) return;
    setSavingStatus(true);
    try {
      const updated = await orderService.updateStatus(activeOrder.id, newStatus);
      if (updated) {
        setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        setActiveOrder(updated);
        toast.success(`Marked ${STATUS_FLOW[newStatus]?.label || newStatus}`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Couldn't update status");
    } finally {
      setSavingStatus(false);
    }
  };

  const copyTracking = async () => {
    if (!shipForm.trackingNumber) return;
    try {
      await navigator.clipboard.writeText(shipForm.trackingNumber);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy");
    }
  };

  const trackingUrl = buildTrackingUrl(shipForm.carrier, shipForm.trackingNumber);

  return (
    <div className="min-h-full font-sans text-[#ececec] p-6 lg:p-8 max-w-[1600px] mx-auto flex flex-col h-[calc(100vh-60px)]">
      {/* ── HEADER ── */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex items-center justify-between mb-7 shrink-0"
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#ffebab]/20 to-[#ffebab]/5 border border-[#ffebab]/30 flex items-center justify-center shadow-[0_0_20px_rgba(255,235,171,0.1)]">
            <Truck className="w-5 h-5 text-[#ffebab]" strokeWidth={1.5} />
          </div>
          <div>
            <h1 className="text-[26px] font-bold text-white tracking-tight leading-none">Shipments</h1>
            <p className="text-[13px] text-[#888] mt-1.5">
              Set carrier, tracking, and status for every customer order. Updates push live to their tracking page.
            </p>
          </div>
        </div>
      </motion.div>

      {/* ── KPI CARDS ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6 shrink-0">
        <KPICard
          label="Awaiting"
          value={counts.pending}
          icon={<Clock className="w-3.5 h-3.5" />}
          tone="#fbbf24"
          subtone="rgba(251,191,36,0.15)"
          delay={0}
        />
        <KPICard
          label="In Transit"
          value={counts.shipped}
          icon={<Truck className="w-3.5 h-3.5" />}
          tone="#ffebab"
          subtone="rgba(255,235,171,0.18)"
          delay={0.05}
        />
        <KPICard
          label="Delivered"
          value={counts.delivered}
          icon={<PackageCheck className="w-3.5 h-3.5" />}
          tone="#34d399"
          subtone="rgba(52,211,153,0.15)"
          delay={0.1}
        />
        <KPICard
          label="Total Revenue"
          value={formatINR(counts.revenue)}
          icon={<Sparkles className="w-3.5 h-3.5" />}
          tone="#a78bfa"
          subtone="rgba(167,139,250,0.15)"
          delay={0.15}
          isText
        />
      </div>

      {/* ── FILTER + SEARCH ── */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.2 }}
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5 shrink-0"
      >
        <div className="flex flex-wrap gap-2 items-center">
          <Filter className="w-3.5 h-3.5 text-[#666] mr-1" />
          {FILTER_TABS.map((t) => {
            const isActive = t.key === filter;
            const count = filterCounts[t.key];
            return (
              <button
                key={t.key}
                onClick={() => setFilter(t.key)}
                className={`group relative px-3.5 py-1.5 rounded-full text-[12px] font-bold tracking-wider uppercase transition-all duration-200 ${
                  isActive
                    ? "bg-[#ffebab] text-black shadow-[0_4px_12px_rgba(255,235,171,0.25)]"
                    : "bg-white/5 text-[#aaa] hover:bg-white/10 border border-white/10"
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                    isActive ? "bg-black/15 text-black" : "bg-white/10 text-[#666]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#666]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order #, customer, city, tracking…"
            className="bg-[#111111] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-[13px] text-white placeholder-[#555] outline-none focus:border-[#ffebab]/40 focus:bg-[#161616] transition-all w-full lg:w-[340px]"
          />
        </div>
      </motion.div>

      {/* ── ORDERS LIST ── */}
      <div className="bg-[#0d0d0d] rounded-2xl border border-white/[0.06] flex-1 flex flex-col min-h-0 overflow-hidden">
        <div className="overflow-y-auto custom-scrollbar flex-1">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 text-[#888]">
              <Loader2 className="w-8 h-8 mb-3 animate-spin text-[#ffebab]" />
              <span className="text-[13px]">Loading shipments…</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-24 text-[#666]">
              <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-4">
                <Package className="w-7 h-7 opacity-40" />
              </div>
              <p className="text-[13px] mb-1">No orders match this filter</p>
              <p className="text-[11px] text-[#444]">
                {filter !== "ALL" && "Try the All tab"}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.04]">
              {filtered.map((o, idx) => (
                <OrderRow key={o.id} order={o} index={idx} onClick={() => setActiveOrder(o)} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── DRAWER ── */}
      <AnimatePresence>
        {activeOrder && (
          <ShipmentDrawer
            order={activeOrder}
            shipForm={shipForm}
            setShipForm={setShipForm}
            carrierIsCustom={carrierIsCustom}
            setCarrierIsCustom={setCarrierIsCustom}
            savingShip={savingShip}
            savingStatus={savingStatus}
            saveShipment={saveShipment}
            advanceStatus={advanceStatus}
            copyTracking={copyTracking}
            trackingUrl={trackingUrl}
            onClose={() => setActiveOrder(null)}
          />
        )}
      </AnimatePresence>

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.08); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.18); }
      `}} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// KPI CARD
// ═══════════════════════════════════════════════════════════════════════════
function KPICard({
  label,
  value,
  icon,
  tone,
  subtone,
  delay,
  isText,
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  tone: string;
  subtone: string;
  delay: number;
  isText?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
      className="relative bg-[#0d0d0d] border border-white/[0.06] rounded-2xl p-5 overflow-hidden group hover:border-white/15 transition-colors"
    >
      {/* Top-left tone bar */}
      <div
        className="absolute top-0 left-0 right-0 h-px"
        style={{ background: `linear-gradient(90deg, ${tone} 0%, transparent 80%)` }}
      />
      {/* Subtle radial glow on hover */}
      <div
        className="absolute -top-1/2 -right-1/4 w-32 h-32 rounded-full opacity-0 group-hover:opacity-30 transition-opacity duration-500 pointer-events-none"
        style={{ background: `radial-gradient(circle, ${subtone} 0%, transparent 60%)` }}
      />
      <div className="flex items-center justify-between mb-3">
        <span className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: tone }}>
          {label}
        </span>
        <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: subtone, color: tone }}>
          {icon}
        </div>
      </div>
      <div className={`font-bold text-white tracking-tight ${isText ? "text-[18px]" : "text-[28px]"}`}>
        {value}
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// ORDER ROW
// ═══════════════════════════════════════════════════════════════════════════
function OrderRow({ order, index, onClick }: { order: ApiOrder; index: number; onClick: () => void }) {
  const cfg = STATUS_FLOW[order.status] || STATUS_FLOW.PENDING;
  const itemCount = order.items?.reduce((sum, it) => sum + it.quantity, 0) || 0;
  const customerName = order.address?.fullName || order.user?.name || "Guest";
  const thumbs = (order.items || []).slice(0, 3);
  const extra = Math.max(0, itemCount - thumbs.length);

  return (
    <motion.button
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.02, 0.3) }}
      onClick={onClick}
      className="w-full text-left p-5 hover:bg-white/[0.02] transition-colors group flex items-center gap-5"
    >
      {/* THUMBNAIL STACK */}
      <div className="flex-shrink-0 w-[72px] h-[72px] relative">
        {thumbs.length > 0 ? (
          thumbs.map((it, i) => (
            <img
              key={it.id}
              src={it.image || ""}
              alt=""
              className="absolute w-12 h-14 object-cover border border-black"
              style={{
                top: i * 5,
                left: i * 8,
                zIndex: thumbs.length - i,
                background: "rgba(255,255,255,0.04)",
              }}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.opacity = "0";
              }}
            />
          ))
        ) : (
          <div className="absolute inset-0 bg-white/5 border border-white/10 rounded-md flex items-center justify-center">
            <Package className="w-5 h-5 text-[#444]" />
          </div>
        )}
        {extra > 0 && (
          <span
            className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#ffebab] text-black z-20"
            style={{ boxShadow: "0 2px 6px rgba(0,0,0,0.4)" }}
          >
            +{extra}
          </span>
        )}
      </div>

      {/* MAIN CONTENT */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-3 mb-2">
          <span
            className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider whitespace-nowrap"
            style={{ background: cfg.bg, color: cfg.tone, border: `1px solid ${cfg.border}` }}
          >
            {cfg.label}
          </span>
          <span className="text-[12px] font-mono text-[#666]">#{order.orderNumber}</span>
          {order.shippingProvider && (
            <span className="text-[11px] text-[#888] flex items-center gap-1">
              <Truck className="w-3 h-3" /> {order.shippingProvider}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {/* Customer avatar */}
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-black text-[10px] font-bold flex-shrink-0"
            style={{ background: gradientFor(customerName) }}
          >
            {initials(customerName)}
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-white truncate">
              {customerName}
            </div>
            <div className="text-[11px] text-[#666] flex items-center gap-2 mt-0.5">
              {order.address?.city && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> {order.address.city}
                </span>
              )}
              <span>·</span>
              <span>{itemCount} {itemCount === 1 ? "item" : "items"}</span>
              <span>·</span>
              <span>{formatDate(order.createdAt)}</span>
            </div>
          </div>
        </div>

        {/* Status dot strip — visualizes position in flow */}
        {cfg.step >= 0 && (
          <div className="flex items-center gap-1 mt-3">
            {TIMELINE_STAGES.map((s, i) => {
              const stageCfg = STATUS_FLOW[s];
              const isComplete = i < cfg.step;
              const isCurrent = i === cfg.step;
              return (
                <div
                  key={s}
                  className="flex-1 h-1 rounded-full transition-colors"
                  style={{
                    background: isComplete || isCurrent ? stageCfg.tone : "rgba(255,255,255,0.06)",
                    opacity: isCurrent ? 1 : isComplete ? 0.7 : 1,
                    maxWidth: 40,
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* TOTAL + CHEVRON */}
      <div className="text-right flex items-center gap-3 flex-shrink-0">
        <div>
          <div className="text-[15px] font-bold text-white font-mono">{formatINR(order.total)}</div>
          {order.payment?.method && (
            <div className="text-[10px] text-[#666] uppercase tracking-wider mt-0.5">
              {order.payment.method}
            </div>
          )}
        </div>
        <ChevronRight className="w-5 h-5 text-[#444] group-hover:text-[#ffebab] group-hover:translate-x-1 transition-all" />
      </div>
    </motion.button>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// SHIPMENT DRAWER
// ═══════════════════════════════════════════════════════════════════════════
function ShipmentDrawer({
  order,
  shipForm,
  setShipForm,
  carrierIsCustom,
  setCarrierIsCustom,
  savingShip,
  savingStatus,
  saveShipment,
  advanceStatus,
  copyTracking,
  trackingUrl,
  onClose,
}: {
  order: ApiOrder;
  shipForm: { carrier: string; trackingNumber: string };
  setShipForm: React.Dispatch<React.SetStateAction<{ carrier: string; trackingNumber: string }>>;
  carrierIsCustom: boolean;
  setCarrierIsCustom: React.Dispatch<React.SetStateAction<boolean>>;
  savingShip: boolean;
  savingStatus: boolean;
  saveShipment: () => void;
  advanceStatus: (s: string) => void;
  copyTracking: () => void;
  trackingUrl: string | null;
  onClose: () => void;
}) {
  const cfg = STATUS_FLOW[order.status] || STATUS_FLOW.PENDING;
  const customerName = order.address?.fullName || order.user?.name || "Guest";
  const itemCount = order.items?.reduce((sum, it) => sum + it.quantity, 0) || 0;
  const selectedCarrierMeta = CARRIERS.find((c) => c.name === shipForm.carrier);

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/75 backdrop-blur-sm z-40"
        onClick={onClose}
      />
      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="fixed top-0 right-0 bottom-0 w-full sm:w-[480px] bg-gradient-to-b from-[#0a0a0a] to-[#050505] border-l border-white/10 z-50 flex flex-col shadow-[-20px_0_40px_rgba(0,0,0,0.5)]"
      >
        {/* HERO */}
        <div className="relative px-6 pt-6 pb-5 border-b border-white/[0.06] shrink-0 overflow-hidden">
          {/* Status accent */}
          <div
            className="absolute top-0 left-0 right-0 h-px"
            style={{ background: `linear-gradient(90deg, ${cfg.tone} 0%, transparent 80%)` }}
          />
          <div className="absolute top-4 right-4 z-10">
            <button onClick={onClose} className="p-1.5 hover:bg-white/5 rounded-lg text-[#888] transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Status pill + order # */}
          <div className="flex items-center gap-2 mb-3">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider"
              style={{ background: cfg.bg, color: cfg.tone, border: `1px solid ${cfg.border}` }}
            >
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: cfg.tone }} />
              {cfg.label}
            </span>
            <span className="text-[11px] text-[#666] font-mono">#{order.orderNumber}</span>
          </div>

          {/* Customer */}
          <div className="flex items-center gap-3 mb-1">
            <div
              className="w-11 h-11 rounded-full flex items-center justify-center text-black text-[14px] font-bold flex-shrink-0 shadow-lg"
              style={{ background: gradientFor(customerName) }}
            >
              {initials(customerName)}
            </div>
            <div className="min-w-0">
              <div className="text-[16px] font-bold text-white truncate">{customerName}</div>
              <div className="text-[12px] text-[#888] flex items-center gap-2 mt-0.5">
                <Calendar className="w-3 h-3" /> {formatDateLong(order.createdAt)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 mt-4">
            <div className="flex-1 bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2">
              <div className="text-[9px] uppercase tracking-wider text-[#666] font-bold">Items</div>
              <div className="text-[15px] font-bold text-white">{itemCount}</div>
            </div>
            <div className="flex-1 bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2">
              <div className="text-[9px] uppercase tracking-wider text-[#666] font-bold">Total</div>
              <div className="text-[15px] font-bold text-[#ffebab] font-mono">{formatINR(order.total)}</div>
            </div>
          </div>
        </div>

        {/* SCROLL AREA */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6">
          {/* TIMELINE VISUALIZATION */}
          {cfg.step >= 0 && (
            <div>
              <div className="text-[10px] font-bold text-[#666] uppercase tracking-[0.18em] mb-4">
                Order Journey
              </div>
              <div className="relative">
                <div className="absolute left-4 top-4 bottom-4 w-px bg-white/[0.06]" />
                <div
                  className="absolute left-4 top-4 w-px transition-all duration-500"
                  style={{
                    height: `${(cfg.step / (TIMELINE_STAGES.length - 1)) * 100}%`,
                    background: "linear-gradient(180deg, #ffebab 0%, rgba(255,235,171,0.3) 100%)",
                  }}
                />
                {TIMELINE_STAGES.map((s, i) => {
                  const stageCfg = STATUS_FLOW[s];
                  const isComplete = i < cfg.step;
                  const isCurrent = i === cfg.step;
                  return (
                    <div key={s} className="relative flex items-center gap-3 pb-3 last:pb-0">
                      <div
                        className={`relative w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${
                          isComplete || isCurrent ? "bg-[#0a0a0a]" : "bg-[#0a0a0a]"
                        }`}
                        style={{
                          border: `1.5px solid ${isComplete || isCurrent ? stageCfg.tone : "rgba(255,255,255,0.1)"}`,
                          color: isComplete || isCurrent ? stageCfg.tone : "rgba(255,255,255,0.3)",
                        }}
                      >
                        {isCurrent && (
                          <motion.div
                            animate={{ scale: [1, 1.4, 1], opacity: [0.5, 0, 0.5] }}
                            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                            className="absolute inset-0 rounded-full"
                            style={{ border: `1.5px solid ${stageCfg.tone}` }}
                          />
                        )}
                        <span className="text-[10px] font-bold">{i + 1}</span>
                      </div>
                      <div>
                        <div
                          className="text-[12px] font-semibold"
                          style={{ color: isComplete || isCurrent ? "#fff" : "rgba(255,255,255,0.4)" }}
                        >
                          {stageCfg.label}
                        </div>
                        {isCurrent && (
                          <div className="text-[10px] text-[#ffebab] uppercase tracking-wider font-bold mt-0.5">
                            Current
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SHIP TO CARD */}
          {order.address && (
            <div className="bg-white/[0.02] border border-white/[0.06] rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <MapPin className="w-3.5 h-3.5 text-[#ffebab]" />
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#aaa]">
                  Ship to
                </span>
              </div>
              <div className="text-[13px] text-white font-semibold mb-1">{order.address.fullName}</div>
              <div className="text-[12px] text-[#888] leading-relaxed">
                {order.address.addressLine1}
                {order.address.addressLine2 && `, ${order.address.addressLine2}`}
                <br />
                {order.address.city}, {order.address.state} {order.address.pincode}
                <br />
                {order.address.country || "India"}
              </div>
              <div className="flex flex-wrap gap-3 mt-3 pt-3 border-t border-white/[0.05]">
                {order.address.phone && (
                  <a
                    href={`tel:${order.address.phone}`}
                    className="text-[11px] text-[#aaa] hover:text-[#ffebab] flex items-center gap-1.5 transition-colors"
                  >
                    <Phone className="w-3 h-3" /> {order.address.phone}
                  </a>
                )}
                {order.user?.email && (
                  <a
                    href={`mailto:${order.user.email}`}
                    className="text-[11px] text-[#aaa] hover:text-[#ffebab] flex items-center gap-1.5 transition-colors"
                  >
                    <Mail className="w-3 h-3" /> {order.user.email}
                  </a>
                )}
              </div>
            </div>
          )}

          {/* CARRIER + TRACKING EDITOR */}
          <div className="bg-gradient-to-br from-[#ffebab]/[0.04] to-transparent border border-[#ffebab]/[0.15] rounded-xl p-4">
            <div className="flex items-center gap-2 mb-4">
              <Truck className="w-4 h-4 text-[#ffebab]" />
              <h4 className="text-[13px] font-bold text-white">Set Carrier &amp; Tracking</h4>
              {selectedCarrierMeta && (
                <span
                  className="ml-auto px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider"
                  style={{ background: selectedCarrierMeta.bg, color: selectedCarrierMeta.tone }}
                >
                  {selectedCarrierMeta.name}
                </span>
              )}
            </div>

            {/* Carrier chips */}
            <div className="text-[10px] font-bold text-[#666] uppercase tracking-[0.16em] mb-2">Carrier</div>
            {!carrierIsCustom ? (
              <div className="flex flex-wrap gap-1.5 mb-3">
                {CARRIERS.map((c) => {
                  const isSelected = c.name === shipForm.carrier;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setShipForm((f) => ({ ...f, carrier: c.name }))}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                        isSelected ? "shadow-md" : "hover:bg-white/[0.04]"
                      }`}
                      style={{
                        background: isSelected ? c.bg : "rgba(255,255,255,0.02)",
                        color: isSelected ? c.tone : "#888",
                        border: `1px solid ${isSelected ? c.tone : "rgba(255,255,255,0.06)"}`,
                      }}
                    >
                      {c.name}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => { setCarrierIsCustom(true); setShipForm((f) => ({ ...f, carrier: "" })); }}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all border border-dashed border-white/[0.15] text-[#888] hover:bg-white/[0.04]"
                >
                  + Custom
                </button>
              </div>
            ) : (
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={shipForm.carrier}
                  onChange={(e) => setShipForm((f) => ({ ...f, carrier: e.target.value }))}
                  placeholder="Custom carrier name"
                  className="flex-1 bg-[#1a1a1a] border border-white/10 rounded-xl px-3 py-2.5 text-[13px] text-white outline-none focus:border-[#ffebab]/50"
                />
                <button
                  type="button"
                  onClick={() => { setCarrierIsCustom(false); setShipForm((f) => ({ ...f, carrier: "" })); }}
                  className="px-3 bg-white/5 border border-white/10 rounded-xl text-[#888] text-[11px] hover:bg-white/10"
                >
                  Presets
                </button>
              </div>
            )}

            {/* Tracking */}
            <div className="text-[10px] font-bold text-[#666] uppercase tracking-[0.16em] mb-2 flex items-center gap-1.5">
              <Hash className="w-2.5 h-2.5" /> Tracking Number
            </div>
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={shipForm.trackingNumber}
                onChange={(e) => setShipForm((f) => ({ ...f, trackingNumber: e.target.value }))}
                placeholder="AWB123456789"
                className="flex-1 bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2.5 text-[13px] text-white font-mono outline-none focus:border-[#ffebab]/50 transition-colors"
              />
              <button
                type="button"
                onClick={copyTracking}
                disabled={!shipForm.trackingNumber}
                className="px-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-[#888] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                title="Copy"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>

            {trackingUrl && (
              <a
                href={trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[11px] text-[#ffebab] hover:underline mb-3"
              >
                Open on {shipForm.carrier} <ExternalLink className="w-3 h-3" />
              </a>
            )}

            <button
              onClick={saveShipment}
              disabled={savingShip}
              className="w-full py-3 bg-[#ffebab] hover:bg-[#ffe199] disabled:opacity-60 disabled:cursor-not-allowed text-black rounded-xl text-[12px] font-bold flex items-center justify-center gap-2 transition-all hover:shadow-[0_8px_24px_rgba(255,235,171,0.2)] tracking-wider uppercase"
            >
              {savingShip ? (
                <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving</>
              ) : (
                <><Save className="w-3.5 h-3.5" /> Save &amp; Mark Shipped</>
              )}
            </button>

            <p className="text-[10px] text-[#666] mt-2 leading-relaxed">
              Auto-sets status to <span className="text-[#ffebab]">SHIPPED</span> · live-pushes to customer's tracking page.
            </p>
          </div>

          {/* QUICK STATUS */}
          <div>
            <div className="text-[10px] font-bold text-[#666] uppercase tracking-[0.18em] mb-3">
              Quick Status Updates
            </div>
            <div className="grid grid-cols-2 gap-2">
              <StatusButton
                label="Out for Delivery"
                icon={<Truck className="w-3.5 h-3.5" />}
                tone="#fbbf24"
                bg="rgba(251,191,36,0.1)"
                border="rgba(251,191,36,0.3)"
                disabled={savingStatus || ["DELIVERED", "CANCELLED"].includes(order.status)}
                onClick={() => advanceStatus("OUT_FOR_DELIVERY")}
              />
              <StatusButton
                label="Delivered"
                icon={<PackageCheck className="w-3.5 h-3.5" />}
                tone="#34d399"
                bg="rgba(52,211,153,0.1)"
                border="rgba(52,211,153,0.3)"
                disabled={savingStatus || ["DELIVERED", "CANCELLED"].includes(order.status)}
                onClick={() => advanceStatus("DELIVERED")}
              />
              <StatusButton
                label="Processing"
                icon={<Package className="w-3.5 h-3.5" />}
                tone="#a78bfa"
                bg="rgba(167,139,250,0.1)"
                border="rgba(167,139,250,0.3)"
                disabled={savingStatus || ["DELIVERED", "CANCELLED", "OUT_FOR_DELIVERY"].includes(order.status)}
                onClick={() => advanceStatus("PROCESSING")}
              />
              <StatusButton
                label="Cancel"
                icon={<PackageX className="w-3.5 h-3.5" />}
                tone="#fca5a5"
                bg="rgba(252,165,165,0.1)"
                border="rgba(252,165,165,0.3)"
                disabled={savingStatus || ["DELIVERED", "CANCELLED"].includes(order.status)}
                onClick={() => advanceStatus("CANCELLED")}
              />
            </div>
          </div>

          {/* ITEMS PREVIEW */}
          {order.items && order.items.length > 0 && (
            <div>
              <div className="text-[10px] font-bold text-[#666] uppercase tracking-[0.18em] mb-3">
                Items ({order.items.length})
              </div>
              <div className="space-y-2">
                {order.items.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center gap-3 p-2.5 bg-white/[0.02] border border-white/[0.05] rounded-lg"
                  >
                    <img
                      src={it.image || ""}
                      alt={it.productName}
                      className="w-10 h-12 object-cover bg-white/[0.04] rounded flex-shrink-0"
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.opacity = "0"; }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-[12px] font-semibold text-white truncate">{it.productName}</div>
                      <div className="text-[10px] text-[#666] mt-0.5">
                        {it.size} · {it.color} · Qty {it.quantity}
                      </div>
                    </div>
                    <div className="text-[12px] font-mono text-[#aaa] flex-shrink-0">
                      {formatINR(it.totalPrice)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </>
  );
}

function StatusButton({
  label,
  icon,
  tone,
  bg,
  border,
  disabled,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  tone: string;
  bg: string;
  border: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="px-3 py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-wider disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 transition-all hover:-translate-y-0.5"
      style={{ background: bg, color: tone, border: `1px solid ${border}` }}
    >
      {icon} {label}
    </button>
  );
}
