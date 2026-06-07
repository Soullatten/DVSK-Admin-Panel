// GOALS PAGE TEST — added 2026-06-07
// New file on branch `admin-goals-test`. Delete src/components/goals/ to revert.
//
// Expanded detail view for one goal. Shares `layoutId`s with GoalCard so it
// morphs open from the clicked card. Large product image up top (the "I want
// this" moment), price + live counter + prominent progress below, edit/delete
// bottom-right, back button top-left. Full-screen overlay (also works on mobile).
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Pencil, Trash2, CheckCircle2, X } from "lucide-react";
import type { Goal } from "../../api/goalsService";
import { isVideoUrl } from "../../api/goalsService";
import ProgressBar from "./ProgressBar";
import AnimatedINR from "./AnimatedINR";

interface GoalDetailProps {
  goal: Goal;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export default function GoalDetail({ goal, onClose, onEdit, onDelete }: GoalDetailProps) {
  const achieved = goal.status === "achieved" || goal.progress_percentage >= 100;
  const pct = Math.round(goal.progress_percentage);

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Portal to <body> so the overlay escapes the admin's stacking context and
  // covers everything (including the top navbar) — otherwise the navbar paints
  // over the top of this view and hides the Back button.
  return createPortal(
    <motion.div
      className="fixed inset-0 z-[2000] overflow-y-auto bg-[#0a0a0a]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      {/* Ambient blurred backdrop of the media — fills the whole view, soft + dim */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {isVideoUrl(goal.image_url) ? (
          <video
            src={goal.image_url}
            muted
            loop
            autoPlay
            playsInline
            className="h-full w-full scale-125 object-cover opacity-25 blur-[60px]"
          />
        ) : (
          <img
            src={goal.image_url}
            alt=""
            className="h-full w-full scale-125 object-cover opacity-25 blur-[60px]"
          />
        )}
        <div className="absolute inset-0 bg-[#0a0a0a]/50" />
      </div>

      {/* Top — large product media (50vh), fading into the page below */}
      <div className="relative z-10 w-full" style={{ height: "50vh" }}>
        {isVideoUrl(goal.image_url) ? (
          // No layoutId morph for video — scaling the <video> box between the
          // card's 3:4 crop and this wide hero distorts it. Render sharp + fade.
          <motion.video
            src={goal.image_url}
            muted
            loop
            autoPlay
            playsInline
            preload="auto"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="h-full w-full object-cover"
          />
        ) : (
          <motion.img
            layoutId={`goal-image-${goal.id}`}
            src={goal.image_url}
            alt={goal.name}
            className="h-full w-full object-cover"
          />
        )}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, transparent 35%, rgba(10,10,10,0.55) 78%, #0a0a0a 100%)",
          }}
        />
        <button
          onClick={onClose}
          className="absolute left-4 top-4 z-20 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/70 px-4 py-2 text-sm font-medium text-white shadow-lg backdrop-blur transition-colors hover:bg-black/90"
        >
          <ArrowLeft className="h-4 w-4" /> Back to goals
        </button>

        <div className="absolute right-4 top-4 z-20 flex items-center gap-2">
          {achieved && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/95 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-black shadow">
              <CheckCircle2 className="h-3.5 w-3.5" /> Achieved
            </span>
          )}
          <button
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/70 text-white shadow-lg backdrop-blur transition-colors hover:bg-black/90"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="relative z-10 mx-auto -mt-12 max-w-3xl px-6 pb-28">
        <h1 className="text-4xl font-semibold leading-tight text-white md:text-5xl">{goal.name}</h1>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          {goal.category && (
            <span className="inline-block rounded-full border border-white/10 px-3 py-1 text-xs uppercase tracking-wide text-[#9a9a9a]">
              {goal.category}
            </span>
          )}
          <AnimatedINR value={goal.target_price} className="text-2xl text-amber-300" />
        </div>

        {/* Live counter + progress */}
        <div className="mt-8">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-[#9a9a9a]" style={{ fontVariantNumeric: "tabular-nums" }}>
              {pct}%
            </span>
            <span className="text-sm font-medium text-white" style={{ fontVariantNumeric: "tabular-nums" }}>
              {achieved ? (
                "Funded 🎉"
              ) : (
                <>
                  <AnimatedINR value={goal.amount_to_go} /> more to go
                </>
              )}
            </span>
          </div>
          <ProgressBar percentage={goal.progress_percentage} achieved={achieved} height={8} className="mt-2" />
          <p className="mt-3 text-sm text-[#8a8a8a]" style={{ fontVariantNumeric: "tabular-nums" }}>
            At current sales (<AnimatedINR value={goal.current_profit} />), you're {pct}% of the way
            {achieved ? " — and then some." : "."}
          </p>
        </div>

        {goal.notes && (
          <p className="mt-8 whitespace-pre-wrap border-t border-white/5 pt-5 text-sm leading-relaxed text-[#b0b0b0]">
            {goal.notes}
          </p>
        )}

        {/* Actions */}
        <div className="mt-12 flex justify-end gap-2">
          <button
            onClick={onEdit}
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-[#d0d0d0] transition-colors hover:bg-white/[0.07] hover:text-white"
          >
            <Pencil className="h-4 w-4" /> Edit
          </button>
          <button
            onClick={onDelete}
            className="inline-flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/[0.06] px-4 py-2 text-sm text-red-300 transition-colors hover:bg-red-500/15 hover:text-red-200"
          >
            <Trash2 className="h-4 w-4" /> Delete
          </button>
        </div>
      </div>
    </motion.div>,
    document.body
  );
}
