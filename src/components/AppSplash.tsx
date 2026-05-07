import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import dvskLogo from "../assets/Secondary_logo.svg";
import introMp3 from "../assets/intro.mp3";
import splashVideo from "../assets/splash-bg.mp4";

// PIN that unlocks the app. Mirrors the value in PinGate so both behave the
// same — sessionStorage flag set here also satisfies PinGate downstream.
const PIN_VALUE = "8401";
const PIN_LENGTH = PIN_VALUE.length;
const SESSION_KEY = "dvsk_pin_unlocked";

// Audio fade-in / fade-out durations (ms). The fade-out only fires when the
// splash is unmounting (i.e. user entered the correct PIN), so the music
// keeps going as long as the user is on the gate.
const AUDIO_FADE_IN_MS = 1400;
const AUDIO_FADE_OUT_MS = 700;

// "Plays in the background" filter — quiet + lowpass so highs are rolled off
// (sounds like music through a wall).
const AUDIO_PEAK_GAIN = 0.32;
const AUDIO_LOWPASS_HZ = 2400;
const AUDIO_LOWPASS_Q = 0.7;
const AUDIO_BASS_BOOST_DB = 2.5;

function easeInOut(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function rampGain(node: GainNode, ctx: AudioContext, from: number, to: number, duration: number) {
  const t0 = ctx.currentTime;
  node.gain.cancelScheduledValues(t0);
  node.gain.setValueAtTime(from, t0);
  const steps = 30;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const eased = easeInOut(t);
    node.gain.linearRampToValueAtTime(from + (to - from) * eased, t0 + (duration / 1000) * t);
  }
}

interface AppSplashProps {
  /** Called once the user enters the correct PIN. Parent should remove
   *  the splash from the tree shortly after (giving the cleanup fade time). */
  onUnlock: () => void;
}

/**
 * Branded splash + login. A full-bleed video plays in the background with a
 * frosted-glass card centered over it. The card holds the DVSK logo cluster,
 * wordmark, and the 4-digit PIN entry. Background music ducks underneath.
 *
 * The splash stays mounted until the parent removes it after `onUnlock`.
 */
export default function AppSplash({ onUnlock }: AppSplashProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioGainRef = useRef<GainNode | null>(null);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

  const [digits, setDigits] = useState<string[]>(() => Array(PIN_LENGTH).fill(""));
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);

  // ── Audio: fade in on mount, fade out on unmount ──
  useEffect(() => {
    const audio = new Audio(introMp3);
    audio.volume = 1;
    audio.preload = "auto";
    audio.loop = true; // keep playing while user enters PIN
    audioRef.current = audio;

    let ctx: AudioContext | null = null;
    try {
      const Ctx =
        (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext })
          .AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) throw new Error("no AudioContext");
      ctx = new Ctx();
      audioCtxRef.current = ctx;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});

      const source = ctx.createMediaElementSource(audio);
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = AUDIO_LOWPASS_HZ;
      lowpass.Q.value = AUDIO_LOWPASS_Q;
      const bass = ctx.createBiquadFilter();
      bass.type = "lowshelf";
      bass.frequency.value = 250;
      bass.gain.value = AUDIO_BASS_BOOST_DB;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      audioGainRef.current = gain;

      source.connect(lowpass);
      lowpass.connect(bass);
      bass.connect(gain);
      gain.connect(ctx.destination);

      audio.play().catch(() => {});
      rampGain(gain, ctx, 0, AUDIO_PEAK_GAIN, AUDIO_FADE_IN_MS);
    } catch {
      // Fallback: plain audio without filters
      audio.volume = 0;
      audio.play().catch(() => {});
      const fadeIn = setInterval(() => {
        audio.volume = Math.min(AUDIO_PEAK_GAIN, audio.volume + 0.02);
        if (audio.volume >= AUDIO_PEAK_GAIN) clearInterval(fadeIn);
      }, AUDIO_FADE_IN_MS / 50);
    }

    return () => {
      // On unmount (PIN unlocked or app closing): fade audio out then stop.
      const a = audioRef.current;
      const c = audioCtxRef.current;
      const g = audioGainRef.current;
      if (a && c && g) {
        try {
          rampGain(g, c, g.gain.value, 0, AUDIO_FADE_OUT_MS);
        } catch {}
        setTimeout(() => {
          a.pause();
          a.src = "";
          c.close().catch(() => {});
        }, AUDIO_FADE_OUT_MS + 50);
      } else if (a) {
        a.pause();
        a.src = "";
      }
      audioRef.current = null;
      audioCtxRef.current = null;
      audioGainRef.current = null;
    };
  }, []);

  // ── PIN input handlers ──
  useEffect(() => {
    setTimeout(() => inputsRef.current[0]?.focus(), 800);
  }, []);

  const submit = (current: string[]) => {
    const entered = current.join("");
    if (entered.length !== PIN_LENGTH) return;
    if (entered === PIN_VALUE) {
      try {
        sessionStorage.setItem(SESSION_KEY, "1");
      } catch {}
      onUnlock();
    } else {
      setError("Wrong PIN");
      setShake(true);
      setTimeout(() => {
        setDigits(Array(PIN_LENGTH).fill(""));
        setShake(false);
        inputsRef.current[0]?.focus();
      }, 450);
      setTimeout(() => setError(null), 2200);
    }
  };

  const handleChange = (index: number, raw: string) => {
    const v = raw.replace(/\D/g, "").slice(0, 1);
    setDigits((prev) => {
      const next = [...prev];
      next[index] = v;
      if (raw.length > 1) {
        const cleaned = raw.replace(/\D/g, "").slice(0, PIN_LENGTH);
        for (let i = 0; i < PIN_LENGTH; i++) next[i] = cleaned[i] ?? "";
      }
      if (v && index < PIN_LENGTH - 1) {
        setTimeout(() => inputsRef.current[index + 1]?.focus(), 0);
      }
      if (next.every((d) => d !== "")) {
        setTimeout(() => submit(next), 80);
      }
      return next;
    });
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = "";
      setDigits(next);
      inputsRef.current[index - 1]?.focus();
      e.preventDefault();
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputsRef.current[index - 1]?.focus();
      e.preventDefault();
    } else if (e.key === "ArrowRight" && index < PIN_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus();
      e.preventDefault();
    } else if (e.key === "Enter") {
      submit(digits);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[99999] bg-[#0A0914] text-[#ececec] flex items-center justify-center overflow-hidden"
    >
      {/* Background video — looped, GPU-accelerated, no CSS filters
          (filters on a playing video re-render every frame and tank the
          GPU; the gradient overlay below already darkens nicely). */}
      <video
        src={splashVideo}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        style={{ willChange: "transform" }}
      />

      {/* Gradient overlay for type contrast */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/25 to-black/60 pointer-events-none" />

      {/* Brand-tinted glow blobs */}
      <div className="absolute top-[-20%] left-1/2 -translate-x-1/2 w-[60%] h-[60%] bg-purple-600/10 blur-[140px] rounded-full pointer-events-none" />
      <div className="absolute bottom-[-15%] right-[-10%] w-[40%] h-[40%] bg-indigo-600/10 blur-[120px] rounded-full pointer-events-none" />

      {/* Glass panel with logo + PIN entry. Lighter blur + higher opacity
          so the GPU isn't blurring 28px of moving video every frame. Still
          reads as frosted glass — just cheaper. */}
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex flex-col items-center px-12 py-10 rounded-3xl border border-white/10 shadow-[0_30px_80px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)]"
        style={{
          background: "rgba(10, 9, 20, 0.62)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          willChange: "transform, opacity",
        }}
      >
        {/* Logo + animated rings */}
        <div className="relative w-[140px] h-[140px] flex items-center justify-center mb-6">
          <motion.div
            animate={{ opacity: [0.35, 0.7, 0.35], scale: [1, 1.15, 1] }}
            transition={{ duration: 2.4, ease: "easeInOut", repeat: Infinity }}
            className="absolute inset-0 rounded-full bg-purple-500/25 blur-2xl"
          />
          <motion.svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full"
            animate={{ rotate: 360 }}
            transition={{ duration: 7, ease: "linear", repeat: Infinity }}
          >
            <defs>
              <linearGradient id="ringGradOuter" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#a855f7" stopOpacity="0" />
                <stop offset="55%" stopColor="#a855f7" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="48" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="0.6" />
            <circle cx="50" cy="50" r="48" fill="none" stroke="url(#ringGradOuter)" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="60 240" />
          </motion.svg>
          <motion.svg
            viewBox="0 0 100 100"
            className="absolute inset-[10px] w-[calc(100%-20px)] h-[calc(100%-20px)]"
            animate={{ rotate: -360 }}
            transition={{ duration: 4.5, ease: "linear", repeat: Infinity }}
          >
            <defs>
              <linearGradient id="ringGradInner" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0" />
                <stop offset="50%" stopColor="#a855f7" stopOpacity="1" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="46" fill="none" stroke="url(#ringGradInner)" strokeWidth="2" strokeLinecap="round" strokeDasharray="35 255" />
          </motion.svg>
          <div
            className="relative w-[78px] h-[78px] rounded-2xl border border-white/12 flex items-center justify-center shadow-[0_8px_32px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.06)]"
            style={{
              background: "linear-gradient(135deg, rgba(26,26,26,0.95), rgba(10,10,10,0.92))",
            }}
          >
            <img src={dvskLogo} alt="DVSK" className="w-11 h-11 object-contain" />
          </div>
        </div>

        {/* Wordmark */}
        <h1 className="text-[24px] font-bold tracking-tight text-white">DVSK Admin</h1>
        <p className="text-[10px] tracking-[0.4em] text-white/55 uppercase mt-2 mb-7">
          Enter PIN to continue
        </p>

        {/* PIN inputs */}
        <motion.div
          animate={shake ? { x: [0, -10, 10, -8, 8, -4, 4, 0] } : { x: 0 }}
          transition={{ duration: 0.45 }}
          className="flex items-center justify-center gap-3"
        >
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => {
                inputsRef.current[i] = el;
              }}
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={PIN_LENGTH}
              value={d}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              className={`w-12 h-14 text-center text-[22px] font-bold rounded-xl outline-none transition-all
                ${
                  error
                    ? "border border-red-500/60 ring-2 ring-red-500/20 text-red-400"
                    : d
                    ? "border border-purple-400/60 ring-2 ring-purple-400/15 text-white"
                    : "border border-white/12 hover:border-white/25 text-white"
                }`}
              style={{
                background: "rgba(10,10,10,0.7)",
              }}
              aria-label={`PIN digit ${i + 1}`}
            />
          ))}
        </motion.div>

        {/* Error message slot — fixed height so layout doesn't jump */}
        <div className="h-5 mt-3 flex items-center justify-center">
          {error && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-[11px] text-red-400 tracking-[0.18em] uppercase font-semibold"
            >
              {error}
            </motion.p>
          )}
        </div>
      </motion.div>

      <p className="absolute bottom-7 text-[9px] tracking-[0.3em] text-white/45 uppercase z-10">
        DVSK CLO. — Internal Tool
      </p>
    </motion.div>
  );
}
