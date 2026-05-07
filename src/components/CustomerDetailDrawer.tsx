import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Package,
  IndianRupee,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Clock,
  User as UserIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import { emailService, type CustomerBundle } from "../api/emailService";

interface CustomerDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string | null;
}

/**
 * Right-side drawer that opens from the Email History (or anywhere) and shows
 * everything you need to know about a customer in one place:
 *  - profile (name / email / phone / avatar / joined date / default address)
 *  - lifetime stats (total orders, total spent)
 *  - last 20 orders with status pills + thumbnail
 *  - last 20 emails sent to them with status pills
 *
 * Portal'd to body so it floats above everything (sidebar, tabs, etc).
 */
export default function CustomerDetailDrawer({ isOpen, onClose, userId }: CustomerDetailDrawerProps) {
  const [data, setData] = useState<CustomerBundle | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !userId) return;
    setLoading(true);
    setData(null);
    emailService
      .getCustomerBundle(userId)
      .then(setData)
      .catch((e: any) => toast.error("Failed to load customer: " + e.message))
      .finally(() => setLoading(false));
  }, [isOpen, userId]);

  const formatINR = (n: number) =>
    `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
    } catch {
      return iso;
    }
  };

  const orderStatusPill = (s: string) => {
    const map: Record<string, string> = {
      DELIVERED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
      SHIPPED: "bg-blue-500/10 text-blue-400 border-blue-500/30",
      OUT_FOR_DELIVERY: "bg-blue-500/10 text-blue-400 border-blue-500/30",
      PROCESSING: "bg-purple-500/10 text-purple-400 border-purple-500/30",
      CONFIRMED: "bg-purple-500/10 text-purple-400 border-purple-500/30",
      PENDING: "bg-amber-500/10 text-amber-400 border-amber-500/30",
      CANCELLED: "bg-red-500/10 text-red-400 border-red-500/30",
      RETURNED: "bg-red-500/10 text-red-400 border-red-500/30",
      REFUNDED: "bg-red-500/10 text-red-400 border-red-500/30",
    };
    return (
      <span className={`inline-flex items-center text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${map[s] || "bg-gray-500/10 text-gray-400 border-gray-500/30"}`}>
        {s.replace(/_/g, " ")}
      </span>
    );
  };

  const emailStatusPill = (s: string) => {
    const map: Record<string, { Icon: any; cls: string; label: string }> = {
      SENT: { Icon: CheckCircle2, cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30", label: "Sent" },
      MOCKED: { Icon: AlertCircle, cls: "bg-amber-500/10 text-amber-400 border-amber-500/30", label: "Mocked" },
      FAILED: { Icon: AlertCircle, cls: "bg-red-500/10 text-red-400 border-red-500/30", label: "Failed" },
      PENDING: { Icon: Clock, cls: "bg-blue-500/10 text-blue-400 border-blue-500/30", label: "Pending" },
    };
    const cfg = map[s] || map.PENDING;
    const Icon = cfg.Icon;
    return (
      <span className={`inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${cfg.cls}`}>
        <Icon className="w-2.5 h-2.5" /> {cfg.label}
      </span>
    );
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[99996] bg-black/70 backdrop-blur-sm"
          />

          {/* Drawer (right side, ~520px wide) */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="fixed top-0 right-0 bottom-0 z-[99997] w-full max-w-[520px] bg-[#0a0a0a] border-l border-white/10 shadow-[-30px_0_80px_rgba(0,0,0,0.7)] flex flex-col"
          >
            {/* Header — right padding clears the Electron native title-bar
                buttons (min/max/close) that float over the top-right corner
                of the window. Without this, our X button is unreachable. */}
            <div className="flex items-center justify-between pl-5 pr-[150px] py-4 border-b border-white/10 bg-[#111] window-no-drag">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center">
                  <UserIcon className="w-4 h-4 text-purple-400" />
                </div>
                <h2 className="text-[15px] font-bold text-white">Customer Profile</h2>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-white/5 text-[#888] hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-5">
              {loading || !data ? (
                <div className="flex items-center justify-center py-20 text-[#888]">
                  <Loader2 className="w-6 h-6 animate-spin text-purple-400" />
                </div>
              ) : (
                <>
                  {/* Profile block */}
                  <div className="bg-[#111] border border-white/10 rounded-2xl p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/30 to-indigo-500/20 border border-white/10 flex items-center justify-center text-[18px] font-bold text-white flex-shrink-0">
                        {(data.user.name || data.user.email || "?").charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[15px] font-bold text-white truncate">
                          {data.user.name || "(no name)"}
                        </div>
                        <div className="text-[11px] text-[#888] uppercase tracking-wider mt-0.5">
                          {data.user.role}
                        </div>
                      </div>
                    </div>

                    {data.user.email && (
                      <div className="flex items-center gap-2 text-[13px] text-[#bbb]">
                        <Mail className="w-3.5 h-3.5 text-[#666]" />
                        <span className="font-mono truncate">{data.user.email}</span>
                      </div>
                    )}
                    {data.user.phone && (
                      <div className="flex items-center gap-2 text-[13px] text-[#bbb]">
                        <Phone className="w-3.5 h-3.5 text-[#666]" />
                        <span>{data.user.phone}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-[12px] text-[#888]">
                      <Calendar className="w-3.5 h-3.5 text-[#666]" />
                      <span>Joined {formatDate(data.user.createdAt)}</span>
                    </div>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-[#111] border border-white/10 rounded-xl p-3.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#666] uppercase tracking-wider mb-1.5">
                        <Package className="w-3 h-3" />
                        Total Orders
                      </div>
                      <div className="text-[22px] font-bold text-white">{data.stats.totalOrders}</div>
                    </div>
                    <div className="bg-[#111] border border-white/10 rounded-xl p-3.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#666] uppercase tracking-wider mb-1.5">
                        <IndianRupee className="w-3 h-3" />
                        Lifetime Spend
                      </div>
                      <div className="text-[22px] font-bold text-white">{formatINR(data.stats.totalSpent)}</div>
                    </div>
                  </div>

                  {/* Default address */}
                  {data.user.defaultAddress && (
                    <div className="bg-[#111] border border-white/10 rounded-2xl p-4 space-y-2">
                      <div className="flex items-center gap-2 text-[10px] font-bold text-[#666] uppercase tracking-wider">
                        <MapPin className="w-3 h-3" /> Default Address
                      </div>
                      <div className="text-[13px] text-white font-medium">
                        {data.user.defaultAddress.fullName}
                      </div>
                      <div className="text-[12px] text-[#aaa] leading-relaxed">
                        {data.user.defaultAddress.addressLine1}
                        {data.user.defaultAddress.addressLine2 ? `, ${data.user.defaultAddress.addressLine2}` : ""}
                        <br />
                        {data.user.defaultAddress.city}, {data.user.defaultAddress.state} – {data.user.defaultAddress.pincode}
                        <br />
                        {data.user.defaultAddress.country}
                      </div>
                    </div>
                  )}

                  {/* Recent orders */}
                  <div>
                    <div className="flex items-center gap-2 text-[10px] font-bold text-[#666] uppercase tracking-wider mb-2 px-1">
                      <Package className="w-3 h-3" />
                      Recent Orders ({data.orders.length})
                    </div>
                    {data.orders.length === 0 ? (
                      <div className="bg-[#111] border border-white/10 rounded-xl p-4 text-center text-[12px] text-[#666]">
                        No orders yet
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {data.orders.map((o) => (
                          <div
                            key={o.id}
                            className="flex items-center gap-3 bg-[#111] border border-white/10 rounded-xl p-3 hover:border-white/20 transition-colors"
                          >
                            {o.firstItem?.image ? (
                              <img
                                src={o.firstItem.image}
                                alt=""
                                className="w-10 h-10 rounded-lg object-cover bg-[#0a0a0a] flex-shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-[#0a0a0a] border border-white/5 flex items-center justify-center flex-shrink-0">
                                <Package className="w-4 h-4 text-[#444]" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[12px] font-bold text-purple-300">
                                  #{o.orderNumber}
                                </span>
                                {orderStatusPill(o.status)}
                              </div>
                              <div className="text-[11px] text-[#888] mt-0.5 truncate">
                                {o.itemCount} item{o.itemCount === 1 ? "" : "s"} · {formatDate(o.createdAt)}
                              </div>
                            </div>
                            <div className="text-[13px] font-bold text-white whitespace-nowrap">
                              {formatINR(o.total)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Emails sent to this customer */}
                  <div>
                    <div className="flex items-center gap-2 text-[10px] font-bold text-[#666] uppercase tracking-wider mb-2 px-1">
                      <Mail className="w-3 h-3" />
                      Emails Sent ({data.emails.length})
                    </div>
                    {data.emails.length === 0 ? (
                      <div className="bg-[#111] border border-white/10 rounded-xl p-4 text-center text-[12px] text-[#666]">
                        No emails sent yet
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {data.emails.map((e) => (
                          <div
                            key={e.id}
                            className="bg-[#111] border border-white/10 rounded-xl p-3 hover:border-white/20 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <span className="text-[11px] text-[#888] uppercase tracking-wider font-bold">
                                {e.templateKey}
                              </span>
                              {emailStatusPill(e.status)}
                            </div>
                            <div className="text-[12px] text-white font-medium truncate">{e.subject}</div>
                            <div className="text-[10px] text-[#666] mt-1 flex items-center justify-between gap-2">
                              <span className="font-mono truncate">→ {e.toEmail}</span>
                              <span className="whitespace-nowrap">{formatDate(e.sentAt || e.createdAt)}</span>
                            </div>
                            {e.triggeredBy && (
                              <div className="text-[10px] text-[#555] mt-1 font-mono">via {e.triggeredBy}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
