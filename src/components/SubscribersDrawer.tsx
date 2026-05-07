import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Users,
  Mail,
  Search,
  Trash2,
  Send,
  Loader2,
  Sparkles,
  TrendingUp,
  Filter,
  Calendar,
  Globe,
} from "lucide-react";
import toast from "react-hot-toast";
import { subscriberService, type ApiSubscriber, type SubscriberStats } from "../api/subscriberService";
import BroadcastEmailModal from "./BroadcastEmailModal";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const SOURCE_LABELS: Record<string, { label: string; tone: string; bg: string }> = {
  footer:        { label: "Footer",        tone: "#ffebab", bg: "rgba(255,235,171,0.1)" },
  checkout:      { label: "Checkout",      tone: "#34d399", bg: "rgba(52,211,153,0.1)" },
  "drop-page":   { label: "Drop Page",     tone: "#a78bfa", bg: "rgba(167,139,250,0.1)" },
  account:       { label: "Account",       tone: "#7dd3fc", bg: "rgba(125,211,252,0.1)" },
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const sourceConfig = (source: string) =>
  SOURCE_LABELS[source] || { label: source, tone: "#888", bg: "rgba(255,255,255,0.04)" };

/**
 * Right-side drawer showing the newsletter subscriber list with stats,
 * filters, and a "Send Broadcast" button that opens an inline composer.
 *
 * Mounted via createPortal so it floats over any layout / tab containers.
 */
export default function SubscribersDrawer({ isOpen, onClose }: Props) {
  const [subscribers, setSubscribers] = useState<ApiSubscriber[]>([]);
  const [stats, setStats] = useState<SubscriberStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string | null>(null);

  // Broadcast modal — opens the polished BroadcastEmailModal (mirror of SendEmailModal)
  const [broadcastOpen, setBroadcastOpen] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const [list, st] = await Promise.all([
        subscriberService.list({ status: "active", limit: 200, search: search.trim(), source: sourceFilter || undefined }),
        subscriberService.stats(),
      ]);
      setSubscribers(list.subscribers);
      setStats(st);
    } catch (err: any) {
      toast.error("Failed to load subscribers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, sourceFilter]);

  // Debounced search
  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(refresh, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const handleDelete = async (id: string, email: string) => {
    if (!confirm(`Remove ${email} from the subscriber list?`)) return;
    try {
      await subscriberService.remove(id);
      setSubscribers((prev) => prev.filter((s) => s.id !== id));
      toast.success("Removed");
    } catch {
      toast.error("Failed to remove");
    }
  };

  const sources = useMemo(() => {
    const s = new Set<string>();
    subscribers.forEach((sub) => s.add(sub.source));
    return Array.from(s);
  }, [subscribers]);

  const drawer = (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm z-40"
          />
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="fixed top-0 right-0 bottom-0 w-full sm:w-[520px] bg-gradient-to-b from-[#0a0a0a] to-[#050505] border-l border-white/10 z-50 flex flex-col shadow-2xl"
          >
            {/* HEADER */}
            <div className="window-no-drag flex items-center justify-between p-5 pr-[150px] border-b border-white/10 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#ffebab]/10 border border-[#ffebab]/30 flex items-center justify-center">
                  <Users className="w-5 h-5 text-[#ffebab]" strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="text-[16px] font-bold text-white tracking-tight">Subscribers</h2>
                  <p className="text-[11px] text-[#888] mt-0.5">Newsletter signups + broadcast</p>
                </div>
              </div>
              <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-lg text-[#888] transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* STATS */}
            {stats && (
              <div className="grid grid-cols-3 gap-2 p-5 border-b border-white/[0.04] shrink-0">
                <div className="bg-[#0d0d0d] border border-white/[0.06] rounded-xl p-3">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-[#ffebab]/70 mb-1.5 flex items-center gap-1.5">
                    <Sparkles className="w-2.5 h-2.5" /> Active
                  </div>
                  <div className="text-[22px] font-bold text-white">{stats.active}</div>
                </div>
                <div className="bg-[#0d0d0d] border border-white/[0.06] rounded-xl p-3">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-[#34d399]/80 mb-1.5 flex items-center gap-1.5">
                    <TrendingUp className="w-2.5 h-2.5" /> 30d
                  </div>
                  <div className="text-[22px] font-bold text-white">{stats.last30days}</div>
                </div>
                <div className="bg-[#0d0d0d] border border-white/[0.06] rounded-xl p-3">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-[#fca5a5]/70 mb-1.5 flex items-center gap-1.5">
                    <X className="w-2.5 h-2.5" /> Unsubbed
                  </div>
                  <div className="text-[22px] font-bold text-white">{stats.inactive}</div>
                </div>
              </div>
            )}

            {/* SEARCH + FILTERS */}
            <div className="p-5 border-b border-white/[0.04] shrink-0">
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#666]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search emails…"
                  className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl pl-9 pr-4 py-2 text-[13px] text-white placeholder-[#555] outline-none focus:border-[#ffebab]/40 transition-colors"
                />
              </div>
              {(stats?.bySource?.length || 0) > 0 && (
                <div className="flex flex-wrap gap-1.5 items-center">
                  <Filter className="w-3 h-3 text-[#666] mr-1" />
                  <button
                    onClick={() => setSourceFilter(null)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-colors ${
                      !sourceFilter ? "bg-[#ffebab] text-black" : "bg-white/5 text-[#aaa] hover:bg-white/10"
                    }`}
                  >
                    All
                  </button>
                  {stats?.bySource.map((s) => {
                    const cfg = sourceConfig(s.source);
                    const isActive = sourceFilter === s.source;
                    return (
                      <button
                        key={s.source}
                        onClick={() => setSourceFilter(isActive ? null : s.source)}
                        className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-colors"
                        style={{
                          background: isActive ? cfg.tone : cfg.bg,
                          color: isActive ? "#000" : cfg.tone,
                        }}
                      >
                        {cfg.label} <span className="opacity-60">({s.count})</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* LIST */}
            <div className="flex-1 overflow-y-auto custom-scrollbar">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-20 text-[#888]">
                  <Loader2 className="w-7 h-7 mb-3 animate-spin text-[#ffebab]" />
                  <span className="text-[12px]">Loading subscribers…</span>
                </div>
              ) : subscribers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-[#666] text-center px-6">
                  <Mail className="w-10 h-10 mb-3 opacity-30" />
                  <p className="text-[13px] mb-1">No subscribers yet</p>
                  <p className="text-[11px] text-[#444]">When customers sign up via the footer, they'll appear here.</p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.04]">
                  {subscribers.map((sub) => {
                    const cfg = sourceConfig(sub.source);
                    return (
                      <div
                        key={sub.id}
                        className="px-5 py-3.5 hover:bg-white/[0.02] transition-colors flex items-center gap-3 group"
                      >
                        <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0">
                          <Mail className="w-3.5 h-3.5 text-[#888]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13px] text-white font-medium truncate">{sub.email}</div>
                          <div className="flex items-center gap-2 mt-1">
                            <span
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider"
                              style={{ background: cfg.bg, color: cfg.tone }}
                            >
                              {cfg.label}
                            </span>
                            <span className="text-[10px] text-[#666] flex items-center gap-1">
                              <Calendar className="w-2.5 h-2.5" /> {formatDate(sub.subscribedAt)}
                            </span>
                            {sub.country && (
                              <span className="text-[10px] text-[#666] flex items-center gap-1">
                                <Globe className="w-2.5 h-2.5" /> {sub.country}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => handleDelete(sub.id, sub.email)}
                          className="p-1.5 text-[#666] hover:text-red-400 hover:bg-red-500/10 rounded-md opacity-0 group-hover:opacity-100 transition-all"
                          title="Remove"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* BROADCAST FOOTER */}
            <div className="p-5 border-t border-white/10 shrink-0 bg-white/[0.02]">
              <button
                onClick={() => setBroadcastOpen(true)}
                disabled={!stats?.active}
                className="w-full py-3 bg-[#ffebab] hover:bg-[#ffe199] disabled:opacity-40 disabled:cursor-not-allowed text-black rounded-xl text-[12px] font-bold flex items-center justify-center gap-2 transition-all uppercase tracking-wider"
              >
                <Send className="w-3.5 h-3.5" /> Send Broadcast to {stats?.active || 0} Subscribers
              </button>
              <p className="text-[10px] text-[#666] mt-2 text-center">
                Pick a template + customise + live preview before blasting.
              </p>
            </div>

          </motion.div>
        </>
      )}
    </AnimatePresence>
  );

  return (
    <>
      {createPortal(drawer, document.body)}
      {/* Broadcast modal — full-screen polished composer with live preview.
          Same UX as SendEmailModal, just for subscribers instead of an order. */}
      <BroadcastEmailModal
        isOpen={broadcastOpen}
        onClose={() => setBroadcastOpen(false)}
        subscriberCount={stats?.active ?? subscribers.length}
        sourceFilter={sourceFilter}
        onSent={refresh}
      />
    </>
  );
}
