// GOALS PAGE TEST — added 2026-06-07
// New file on branch `admin-goals-test`. Delete src/components/goals/ to revert.
//
// A single goal card. Staggers in on load, lifts + amber rim-glow on hover,
// and shares a `layoutId` with GoalDetail so it morphs open (shared element).
import { motion } from "framer-motion";
import { CheckCircle2 } from "lucide-react";
import type { Goal } from "../../api/goalsService";
import { isVideoUrl } from "../../api/goalsService";
import { formatINR } from "../../lib/inr";
import ProgressBar from "./ProgressBar";
import AnimatedINR from "./AnimatedINR";

interface GoalCardProps {
  goal: Goal;
  index: number;
  onClick: () => void;
}

const cardVariants = {
  hidden: { opacity: 0, y: 24 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.05, duration: 0.45, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

export default function GoalCard({ goal, index, onClick }: GoalCardProps) {
  const achieved = goal.status === "achieved" || goal.progress_percentage >= 100;

  return (
    <motion.button
      layoutId={`goal-card-${goal.id}`}
      custom={index}
      variants={cardVariants}
      initial="hidden"
      animate="show"
      onClick={onClick}
      className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-[#0f0f0f] text-left transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 ${
        achieved
          ? "border-amber-400/40 shadow-[0_0_0_1px_rgba(245,158,11,0.25),0_14px_40px_-14px_rgba(245,158,11,0.45)]"
          : "border-white/[0.08] hover:border-amber-500/50 hover:shadow-[0_0_0_1px_rgba(245,158,11,0.25),0_18px_50px_-12px_rgba(245,158,11,0.3)]"
      }`}
      style={{ aspectRatio: "3 / 4" }}
    >
      {/* Product media — top ~60% (image or silently-looping video) */}
      <div className="relative h-[60%] w-full overflow-hidden bg-[#080808]">
        {isVideoUrl(goal.image_url) ? (
          // No layoutId on video (its morph distorts the frame) — see GoalDetail.
          <video
            src={goal.image_url}
            muted
            loop
            playsInline
            autoPlay
            preload="metadata"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <motion.img
            layoutId={`goal-image-${goal.id}`}
            src={goal.image_url}
            alt={goal.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        )}
        {/* gradient for legibility + depth */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0f0f0f] via-transparent to-transparent opacity-70" />
        {achieved && (
          <motion.span
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 320, damping: 18 }}
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-amber-400/95 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-black shadow"
          >
            <CheckCircle2 className="h-3 w-3" /> Achieved
          </motion.span>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-[#f0f0f0]">{goal.name}</h3>
          <p className="mt-0.5 text-sm text-[#9a9a9a]" style={{ fontVariantNumeric: "tabular-nums" }}>
            {formatINR(goal.target_price)}
          </p>
        </div>

        <div className="mt-auto">
          <ProgressBar percentage={goal.progress_percentage} achieved={achieved} height={4} />
          <p className="mt-2 text-[11px] text-[#8a8a8a]" style={{ fontVariantNumeric: "tabular-nums" }}>
            <AnimatedINR value={goal.current_profit} compact /> of{" "}
            <AnimatedINR value={goal.target_price} compact /> · {Math.round(goal.progress_percentage)}%
            {!achieved && (
              <>
                {" "}
                · <AnimatedINR value={goal.amount_to_go} compact /> to go
              </>
            )}
          </p>
        </div>
      </div>
    </motion.button>
  );
}
