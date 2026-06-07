// GOALS PAGE TEST — added 2026-06-07
// New file on branch `admin-goals-test`. Delete src/components/goals/ to revert.
//
// Reusable progress bar. Spring-animates from 0 -> target % on mount and
// whenever the value changes (e.g. after profit updates). Respects reduced
// motion (jumps instantly instead of springing).
import { motion, useSpring, useTransform, useReducedMotion } from "framer-motion";
import { useEffect } from "react";

interface ProgressBarProps {
  percentage: number;
  height?: number;
  achieved?: boolean;
  className?: string;
}

export default function ProgressBar({
  percentage,
  height = 4,
  achieved = false,
  className = "",
}: ProgressBarProps) {
  const reduce = useReducedMotion();
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percentage) ? percentage : 0));
  const spring = useSpring(0, { stiffness: 90, damping: 20 });

  useEffect(() => {
    if (reduce) spring.jump(clamped);
    else spring.set(clamped);
  }, [clamped, reduce, spring]);

  const width = useTransform(spring, (v) => `${v}%`);
  const fill = achieved
    ? "linear-gradient(90deg, #E8B339 0%, #FFD479 100%)" // gold when funded
    : "linear-gradient(90deg, #FF8C32 0%, #FFB055 100%)"; // amber otherwise

  return (
    <div
      className={`w-full overflow-hidden rounded-full ${className}`}
      style={{ height, background: "rgba(255,255,255,0.1)" }}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.div style={{ width, height: "100%", background: fill, borderRadius: 999 }} />
    </div>
  );
}
