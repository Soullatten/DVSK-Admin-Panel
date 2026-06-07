import { useEffect, useMemo, useState } from "react";
import {
  Star,
  Search,
  Check,
  X,
  Trash2,
  Loader2,
  ShieldCheck,
  MessageSquare,
  Sparkles,
  Clock,
  Package as PackageIcon,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import { reviewService, type AdminReview, type ReviewStats } from "../api/reviewService";

// ─── Helpers ────────────────────────────────────────────────────────────────
const formatDate = (iso: string) => {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

const initialsOf = (name?: string | null, email?: string | null) => {
  const src = (name || email || "?").trim();
  if (!src) return "?";
  const parts = src.split(/[\s@]+/).filter(Boolean);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return ((parts[0]![0] || "") + (parts[1]![0] || "")).toUpperCase();
};

// Tinted star row — used both in the card and as a quick rating preview.
function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <div className="flex items-center gap-[3px]">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          strokeWidth={1.5}
          fill={n <= value ? "#ffebab" : "transparent"}
          color={n <= value ? "#ffebab" : "rgba(255,255,255,0.25)"}
        />
      ))}
    </div>
  );
}

type TabKey = "pending" | "approved" | "all";

export default function Reviews() {
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [stats, setStats] = useState<ReviewStats>({ pendingCount: 0, approvedCount: 0 });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [actingId, setActingId] = useState<string | null>(null);

  const fetchReviews = async (status: TabKey) => {
    try {
      setLoading(true);
      const data = await reviewService.list(status);
      setReviews(data.reviews);
      setStats(data.stats);
    } catch (err: any) {
      console.error("[Reviews] failed to load:", err);
      toast.error(err?.response?.data?.error?.message || "Failed to load reviews");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReviews(tab);
  }, [tab]);

  // Optimistic approve — flips the card, then calls the API.
  const handleApprove = async (id: string, isApproved: boolean) => {
    setActingId(id);
    try {
      await reviewService.approve(id, isApproved);
      setReviews((prev) =>
        prev
          .map((r) => (r.id === id ? { ...r, isApproved } : r))
          // If we're on the "pending" tab and just approved, drop it
          // from the visible list; the count updates from stats refresh.
          .filter((r) => (tab === "pending" ? !r.isApproved : tab === "approved" ? r.isApproved : true))
      );
      setStats((prev) => ({
        pendingCount: prev.pendingCount + (isApproved ? -1 : 1),
        approvedCount: prev.approvedCount + (isApproved ? 1 : -1),
      }));
      toast.success(isApproved ? "Review approved — now live" : "Review unapproved");
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Failed to update review");
    } finally {
      setActingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this review permanently? This can't be undone.")) return;
    setActingId(id);
    try {
      const target = reviews.find((r) => r.id === id);
      await reviewService.remove(id);
      setReviews((prev) => prev.filter((r) => r.id !== id));
      if (target) {
        setStats((prev) => ({
          pendingCount: prev.pendingCount + (target.isApproved ? 0 : -1),
          approvedCount: prev.approvedCount + (target.isApproved ? -1 : 0),
        }));
      }
      toast.success("Review deleted");
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Failed to delete review");
    } finally {
      setActingId(null);
    }
  };

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return reviews;
    const q = searchQuery.toLowerCase();
    return reviews.filter(
      (r) =>
        r.text?.toLowerCase().includes(q) ||
        r.title?.toLowerCase().includes(q) ||
        r.user?.name?.toLowerCase().includes(q) ||
        r.user?.email?.toLowerCase().includes(q) ||
        r.product?.name?.toLowerCase().includes(q)
    );
  }, [reviews, searchQuery]);

  return (
    <div className="min-h-full p-6 lg:p-8 max-w-[1200px] mx-auto text-[#ececec]">
      {/* ── HEADER ────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#ffebab]/10 border border-[#ffebab]/20 flex items-center justify-center">
            <MessageSquare className="w-5 h-5 text-[#ffebab]" />
          </div>
          <div>
            <h1 className="text-[24px] font-bold text-white tracking-tight">Reviews</h1>
            <p className="text-[14px] text-[#888] mt-1">
              Moderate customer reviews. Approved reviews appear on the storefront product page.
            </p>
          </div>
        </div>

        {/* ── Stat pills ── */}
        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl border border-[#ffd166]/20 bg-[#ffd166]/[0.06]">
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-[#ffd166]" />
              <span className="text-[11px] uppercase tracking-[0.18em] text-[#ffd166]/80">Pending</span>
            </div>
            <div className="text-[22px] font-semibold text-white mt-1">{stats.pendingCount}</div>
          </div>
          <div className="px-4 py-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-[11px] uppercase tracking-[0.18em] text-emerald-400/80">Approved</span>
            </div>
            <div className="text-[22px] font-semibold text-white mt-1">{stats.approvedCount}</div>
          </div>
        </div>
      </div>

      {/* ── TABS + SEARCH ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0e0e0e] border border-white/[0.06]">
          {(
            [
              { key: "pending", label: "Pending", count: stats.pendingCount, tone: "#ffd166" },
              { key: "approved", label: "Approved", count: stats.approvedCount, tone: "#34d399" },
              { key: "all", label: "All", count: stats.pendingCount + stats.approvedCount, tone: "#a78bfa" },
            ] as { key: TabKey; label: string; count: number; tone: string }[]
          ).map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`relative px-4 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  active ? "text-white" : "text-[#888] hover:text-white"
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="reviews-tab-pill"
                    className="absolute inset-0 rounded-lg"
                    style={{ background: `${t.tone}1A`, border: `1px solid ${t.tone}33` }}
                    transition={{ type: "spring", duration: 0.4, bounce: 0.2 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  {t.label}
                  <span
                    className="text-[10px] tabular-nums px-1.5 py-0.5 rounded-full"
                    style={{
                      background: active ? `${t.tone}33` : "rgba(255,255,255,0.05)",
                      color: active ? t.tone : "#666",
                    }}
                  >
                    {t.count}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#666]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by text, customer, or product…"
            className="w-full pl-10 pr-4 py-2.5 bg-[#0e0e0e] border border-white/[0.06] rounded-xl text-[13px] text-white placeholder:text-[#555] focus:outline-none focus:border-white/20 transition-colors"
          />
        </div>
      </div>

      {/* ── LIST ──────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-6 h-6 text-[#ffebab] animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState tab={tab} hasSearch={!!searchQuery.trim()} />
      ) : (
        <div className="flex flex-col gap-3">
          <AnimatePresence mode="popLayout">
            {filtered.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                acting={actingId === review.id}
                onApprove={() => handleApprove(review.id, true)}
                onUnapprove={() => handleApprove(review.id, false)}
                onDelete={() => handleDelete(review.id)}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

// ─── Review Card ────────────────────────────────────────────────────────────
function ReviewCard({
  review,
  acting,
  onApprove,
  onUnapprove,
  onDelete,
}: {
  review: AdminReview;
  acting: boolean;
  onApprove: () => void;
  onUnapprove: () => void;
  onDelete: () => void;
}) {
  const productImage = review.product?.images?.[0]?.url;
  const userName = review.user?.name || "Anonymous Customer";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="group relative rounded-xl border bg-[#0e0e0e] overflow-hidden"
      style={{
        borderColor: review.isApproved ? "rgba(52,211,153,0.18)" : "rgba(255,209,102,0.18)",
      }}
    >
      {/* Soft status accent strip on the left edge */}
      <div
        className="absolute left-0 top-0 bottom-0 w-[3px]"
        style={{ background: review.isApproved ? "#34d399" : "#ffd166" }}
      />

      <div className="p-5 pl-6 flex gap-5">
        {/* ── Product mini-card ── */}
        <div className="flex-shrink-0 w-[72px] flex flex-col items-center text-center">
          <div className="w-[72px] h-[90px] rounded-lg overflow-hidden bg-[#161616] border border-white/5">
            {productImage ? (
              <img src={productImage} alt={review.product?.name || ""} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <PackageIcon className="w-5 h-5 text-[#444]" />
              </div>
            )}
          </div>
          <p className="text-[10px] text-[#888] mt-2 leading-tight truncate w-full" title={review.product?.name || ""}>
            {review.product?.name || "Product"}
          </p>
        </div>

        {/* ── Main body ── */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-semibold flex-shrink-0"
                style={{ background: "rgba(167,139,250,0.15)", color: "#c4b5fd" }}
              >
                {initialsOf(review.user?.name, review.user?.email)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-[13px] font-medium text-white truncate">{userName}</p>
                  {review.isVerified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] uppercase tracking-[0.15em] bg-emerald-400/10 text-emerald-300 border border-emerald-400/20">
                      <ShieldCheck className="w-2.5 h-2.5" /> Verified buyer
                    </span>
                  )}
                  {review.isApproved ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] uppercase tracking-[0.15em] bg-emerald-400/10 text-emerald-300 border border-emerald-400/20">
                      Live
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] uppercase tracking-[0.15em] bg-[#ffd166]/10 text-[#ffd166] border border-[#ffd166]/20">
                      <Sparkles className="w-2.5 h-2.5" /> Awaiting your call
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#666] mt-0.5 truncate">
                  {review.user?.email || "—"} · {formatDate(review.createdAt)}
                </p>
              </div>
            </div>

            <Stars value={review.rating} size={16} />
          </div>

          {review.title && (
            <p className="text-[13px] font-medium text-white mt-3 italic" style={{ fontFamily: "'Cormorant Garamond', serif" }}>
              "{review.title}"
            </p>
          )}

          <p className="text-[13px] text-[#bbb] mt-2 leading-relaxed whitespace-pre-wrap">
            {review.text}
          </p>

          {/* ── Actions ── */}
          <div className="flex items-center gap-2 mt-4 pt-4 border-t border-white/[0.04]">
            {review.isApproved ? (
              <button
                onClick={onUnapprove}
                disabled={acting}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-[12px] font-medium bg-[#ffd166]/10 hover:bg-[#ffd166]/15 text-[#ffd166] border border-[#ffd166]/20 transition-colors disabled:opacity-50"
              >
                <Clock className="w-3.5 h-3.5" /> Move to pending
              </button>
            ) : (
              <button
                onClick={onApprove}
                disabled={acting}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-[12px] font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/30 transition-colors disabled:opacity-50"
              >
                {acting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Approve & publish
              </button>
            )}

            <button
              onClick={onDelete}
              disabled={acting}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-[12px] font-medium text-[#888] hover:text-red-300 hover:bg-red-500/5 transition-colors disabled:opacity-50"
              title="Delete review permanently"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>

            {review.product?.slug && (
              <a
                href={`https://dvsk.shop/product/${review.product.slug}`}
                target="_blank"
                rel="noreferrer"
                className="ml-auto text-[11px] text-[#666] hover:text-white transition-colors uppercase tracking-[0.15em]"
              >
                View on store →
              </a>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ─── Empty state ────────────────────────────────────────────────────────────
function EmptyState({ tab, hasSearch }: { tab: TabKey; hasSearch: boolean }) {
  const copy = hasSearch
    ? { title: "No reviews match your search", body: "Try a different name, product, or word from the review text." }
    : tab === "pending"
    ? { title: "Inbox zero — every review approved", body: "When customers leave a new review, it'll land here for your moderation." }
    : tab === "approved"
    ? { title: "No approved reviews yet", body: "Approve a pending review and it'll appear here, live on the storefront." }
    : { title: "No reviews yet", body: "Once customers start sharing their thoughts, you'll see everything here." };

  return (
    <div className="rounded-xl border border-white/[0.06] bg-[#0e0e0e] p-12 text-center">
      <div className="w-12 h-12 rounded-full bg-[#ffebab]/10 border border-[#ffebab]/15 flex items-center justify-center mx-auto mb-4">
        <MessageSquare className="w-5 h-5 text-[#ffebab]" />
      </div>
      <h3 className="text-[16px] text-white font-medium mb-1">{copy.title}</h3>
      <p className="text-[13px] text-[#666]">{copy.body}</p>
    </div>
  );
}
