// GOALS PAGE TEST — added 2026-06-07
// New file on branch `admin-goals-test`. Delete src/pages/Goals.tsx +
// src/components/goals/ + src/api/goalsService.ts + src/lib/inr.ts to revert,
// and remove the route in App.tsx + the nav entry in Layout.tsx.
//
// Visual savings tracker: aspirational purchases vs DVSK total sales. The
// counter is LIVE — it reads the sum of all orders and auto-refreshes, so every
// goal bar fills as sales come in. Clicking a card morphs into a detail view.
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Target, Plus, Loader2, Search, TrendingUp, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { goalsService, type Goal, type ProfitInfo } from "../api/goalsService";
import GoalCard from "../components/goals/GoalCard";
import GoalDetail from "../components/goals/GoalDetail";
import AddGoalModal from "../components/goals/AddGoalModal";
import ProgressBar from "../components/goals/ProgressBar";
import AnimatedINR from "../components/goals/AnimatedINR";

type ModalState = { mode: "add"; initialName: string } | { mode: "edit"; goal: Goal } | null;

const POLL_MS = 20000; // re-pull live sales every 20s

export default function Goals() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [profit, setProfit] = useState<ProfitInfo>({ current_profit: 0, total_revenue: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [deleteTarget, setDeleteTarget] = useState<Goal | null>(null);

  const mountedRef = useRef(true);

  const load = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const [g, p] = await Promise.all([goalsService.list(), goalsService.getProfit()]);
      if (!mountedRef.current) return;
      setGoals(g);
      setProfit(p);
    } catch {
      if (mountedRef.current) toast.error("Couldn't load goals. Is the backend running?");
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Initial load + live polling
  useEffect(() => {
    mountedRef.current = true;
    load();
    const id = window.setInterval(() => load(), POLL_MS);
    return () => {
      mountedRef.current = false;
      window.clearInterval(id);
    };
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return goals;
    return goals.filter((g) => g.name.toLowerCase().includes(q));
  }, [goals, query]);

  // Combined progress: how much of every target the current sales cover.
  const combined = useMemo(() => {
    const target = goals.reduce((s, g) => s + g.target_price, 0);
    const covered = goals.reduce((s, g) => s + Math.min(g.current_profit, g.target_price), 0);
    return { covered, target, pct: target > 0 ? (covered / target) * 100 : 0 };
  }, [goals]);

  const selected = goals.find((g) => g.id === selectedId) || null;

  const handleSaved = async () => {
    setModal(null);
    await load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    setSelectedId(null);
    try {
      await goalsService.remove(id);
      toast.success("Goal deleted");
      await load();
    } catch {
      toast.error("Couldn't delete the goal.");
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#0a0a0a] px-6 py-8 text-[#e3e3e3] md:px-10">
        {/* ── Header ── */}
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.03]">
              <Target className="h-5 w-5 text-amber-400" strokeWidth={1.6} />
            </span>
            <div>
              <h1 className="text-2xl font-semibold text-white">Goals</h1>
              <p className="text-sm text-[#8a8a8a]">Track aspirational buys against live DVSK sales.</p>
            </div>
          </div>

          {/* Live total-sales stat */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative overflow-hidden rounded-2xl border border-amber-500/20 bg-gradient-to-br from-[#15110a] to-[#0f0f0f] px-5 py-4"
          >
            {/* soft moving sheen */}
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-[0.07]"
              style={{ background: "radial-gradient(60% 80% at 30% 10%, #FFB055, transparent 70%)" }}
              animate={{ opacity: [0.05, 0.12, 0.05] }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            />
            <div className="relative">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-[#9a8a6a]">
                <TrendingUp className="h-3.5 w-3.5" /> Total Sales
                <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  </span>
                  LIVE
                </span>
                <button
                  onClick={() => load(true)}
                  className="ml-1 rounded p-0.5 text-[#9a9a9a] hover:bg-white/5 hover:text-white"
                  aria-label="Refresh sales"
                >
                  <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
                </button>
              </div>
              <AnimatedINR
                value={profit.current_profit}
                className="mt-1 block bg-gradient-to-r from-[#FFE9B0] to-[#FFB055] bg-clip-text text-2xl font-bold text-transparent"
              />
              {goals.length > 0 && (
                <div className="mt-2 w-60 max-w-full">
                  <ProgressBar percentage={combined.pct} height={3} />
                  <p className="mt-1 text-[11px] text-[#8a8a8a]" style={{ fontVariantNumeric: "tabular-nums" }}>
                    <AnimatedINR value={combined.covered} compact /> of{" "}
                    <AnimatedINR value={combined.target} compact /> across all goals
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>

        {/* No-sales hint */}
        {!loading && profit.current_profit === 0 && (
          <div className="mb-6 flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-200">
            <TrendingUp className="h-4 w-4 shrink-0" />
            No sales yet — the counter fills automatically as orders come in.
          </div>
        )}

        {/* ── Search / Add bar ── */}
        <div className="mb-8 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6a6a6a]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && query.trim()) setModal({ mode: "add", initialName: query.trim() });
              }}
              placeholder="Search goals, or type a product to add…"
              className="w-full rounded-lg border border-white/10 bg-[#0f0f0f] py-2.5 pl-9 pr-3 text-sm text-[#e3e3e3] outline-none placeholder:text-[#5a5a5a] focus:border-amber-500/40"
            />
          </div>
          <button
            onClick={() => setModal({ mode: "add", initialName: query.trim() })}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-amber-300"
          >
            <Plus className="h-4 w-4" /> Add Goal
          </button>
        </div>

        {/* ── Grid / states ── */}
        {loading ? (
          <div className="flex items-center justify-center py-24 text-[#8a8a8a]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading goals…
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState hasGoals={goals.length > 0} onAdd={() => setModal({ mode: "add", initialName: "" })} />
        ) : (
          <motion.div layout className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence>
              {filtered.map((goal, i) => (
                <GoalCard key={goal.id} goal={goal} index={i} onClick={() => setSelectedId(goal.id)} />
              ))}
            </AnimatePresence>
          </motion.div>
        )}

        {/* ── Detail overlay (shared-element morph) ── */}
        <AnimatePresence>
          {selected && (
            <GoalDetail
              key={selected.id}
              goal={selected}
              onClose={() => setSelectedId(null)}
              onEdit={() => setModal({ mode: "edit", goal: selected })}
              onDelete={() => setDeleteTarget(selected)}
            />
          )}
        </AnimatePresence>

        {/* ── Add / Edit modal ── */}
        <AnimatePresence>
          {modal && (
            <AddGoalModal
              key="goal-modal"
              editing={modal.mode === "edit" ? modal.goal : null}
              initialName={modal.mode === "add" ? modal.initialName : undefined}
              onClose={() => setModal(null)}
              onSaved={handleSaved}
            />
          )}
        </AnimatePresence>

        {/* ── Delete confirm ── */}
        <AnimatePresence>
          {deleteTarget && (
            <ConfirmDialog
              key="confirm-delete"
              title="Delete this goal?"
              body={`"${deleteTarget.name}" will be removed from your goals.`}
              onCancel={() => setDeleteTarget(null)}
              onConfirm={confirmDelete}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────
function EmptyState({ hasGoals, onAdd }: { hasGoals: boolean; onAdd: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 py-24 text-center"
    >
      <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.02]">
        <Target className="h-7 w-7 text-[#6a6a6a]" strokeWidth={1.4} />
      </span>
      <p className="mt-4 text-[#cfcfcf]">{hasGoals ? "No goals match your search." : "No goals yet."}</p>
      {!hasGoals && (
        <>
          <p className="mt-1 text-sm text-[#7a7a7a]">Add one to start tracking.</p>
          <button
            onClick={onAdd}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-black hover:bg-amber-300"
          >
            <Plus className="h-4 w-4" /> Add your first goal
          </button>
        </>
      )}
    </motion.div>
  );
}

// ── Confirm dialog ────────────────────────────────────────────────────────────
function ConfirmDialog({
  title,
  body,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return createPortal(
    <div className="fixed inset-0 z-[2200] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0f0f0f] p-5"
      >
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        <p className="mt-1 text-sm text-[#9a9a9a]">{body}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onCancel} className="rounded-lg px-4 py-2 text-sm text-[#9a9a9a] hover:text-white">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="rounded-lg bg-red-500/90 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500"
          >
            Delete
          </button>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
