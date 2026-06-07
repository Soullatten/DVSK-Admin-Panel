// GOALS PAGE TEST — added 2026-06-07
// New file on branch `admin-goals-test`. Delete src/components/goals/ to revert.
//
// Animated INR number — counts up from its previous value to the new one
// whenever `value` changes (and from 0 on mount). Respects reduced motion.
import { useEffect, useRef, useState } from "react";
import { animate, useMotionValue, useReducedMotion } from "framer-motion";
import { formatINR, formatCompactINR } from "../../lib/inr";

interface AnimatedINRProps {
  value: number;
  compact?: boolean;
  className?: string;
  style?: React.CSSProperties;
  /** seconds; default 0.9 */
  duration?: number;
}

export default function AnimatedINR({
  value,
  compact = false,
  className = "",
  style,
  duration = 0.9,
}: AnimatedINRProps) {
  const reduce = useReducedMotion();
  const fmt = compact ? formatCompactINR : formatINR;
  const mv = useMotionValue(0);
  const startedRef = useRef(false);
  const [text, setText] = useState(() => fmt(reduce ? value : 0));

  useEffect(() => {
    const unsub = mv.on("change", (v) => setText(fmt(v)));
    if (reduce) {
      mv.set(value);
      return unsub;
    }
    const controls = animate(mv, value, {
      duration: startedRef.current ? Math.min(duration, 0.6) : duration,
      ease: [0.22, 1, 0.36, 1],
    });
    startedRef.current = true;
    return () => {
      controls.stop();
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduce]);

  return (
    <span className={className} style={{ fontVariantNumeric: "tabular-nums", ...style }}>
      {text}
    </span>
  );
}
