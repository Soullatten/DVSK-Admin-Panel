// GOALS PAGE TEST — added 2026-06-07
// New file on branch `admin-goals-test`. Delete src/components/goals/ to revert.
//
// Add/Edit goal modal. Image can be provided two ways: upload a file, or paste
// an image URL (the backend re-hosts it — no hotlinking). Price auto-formats
// with Indian grouping. Validates name + image + positive price before saving.
import { useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { X, Upload, Link2, Loader2, ImageIcon } from "lucide-react";
import toast from "react-hot-toast";
import { goalsService, isVideoUrl, type Goal, type GoalPayload } from "../../api/goalsService";
import { formatINR } from "../../lib/inr";

const MAX_UPLOAD_BYTES = 60 * 1024 * 1024; // 60MB — photos + video

interface AddGoalModalProps {
  /** When set, the modal is in edit mode for this goal. */
  editing?: Goal | null;
  /** Prefill for the name field when adding (from the search bar). */
  initialName?: string;
  onClose: () => void;
  onSaved: () => void;
}

const CATEGORIES = ["Car", "Watch", "PC", "Travel", "Other"] as const;

export default function AddGoalModal({ editing, initialName, onClose, onSaved }: AddGoalModalProps) {
  const [name, setName] = useState(editing?.name ?? initialName ?? "");
  const [imageUrl, setImageUrl] = useState(editing?.image_url ?? "");
  const [imagePublicId, setImagePublicId] = useState<string | null>(editing?.image_public_id ?? null);
  const [priceDigits, setPriceDigits] = useState(
    editing ? String(Math.round(editing.target_price)) : ""
  );
  const [category, setCategory] = useState<string>(editing?.category ?? "");
  const [notes, setNotes] = useState(editing?.notes ?? "");

  const [urlInput, setUrlInput] = useState("");
  const [imgBusy, setImgBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const priceNumber = priceDigits ? parseInt(priceDigits, 10) : 0;

  // ── Image handlers ─────────────────────────────────────────────────────────
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("File must be under 60MB.");
      return;
    }
    setError(null);
    setImgBusy(true);
    try {
      const { url, publicId } = await goalsService.uploadImage(file);
      setImageUrl(url);
      setImagePublicId(publicId);
    } catch {
      setError("Upload failed. Please try a different image.");
    } finally {
      setImgBusy(false);
    }
  };

  const handleUrl = async () => {
    const url = urlInput.trim();
    if (!url) return;
    setError(null);
    setImgBusy(true);
    try {
      const { url: hosted, publicId } = await goalsService.fetchImage(url);
      setImageUrl(hosted);
      setImagePublicId(publicId);
      setUrlInput("");
    } catch (err: unknown) {
      // Backend returns 422 with a friendly message for bad/non-image URLs.
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || "Couldn't fetch that image. Try a different URL or upload directly.";
      setError(msg);
    } finally {
      setImgBusy(false);
    }
  };

  // ── Price input — keep raw digits, show grouped ────────────────────────────
  const onPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/[^\d]/g, "").slice(0, 13);
    setPriceDigits(digits);
  };

  // ── Save ────────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!name.trim()) return setError("Please enter a name.");
    if (!imageUrl) return setError("Please add an image (upload or URL).");
    if (!priceNumber || priceNumber <= 0) return setError("Enter a target price greater than 0.");

    setError(null);
    setSaving(true);
    const payload: GoalPayload = {
      name: name.trim(),
      image_url: imageUrl,
      image_public_id: imagePublicId,
      target_price: priceNumber,
      category: category || null,
      notes: notes.trim() || null,
    };
    try {
      if (editing) {
        await goalsService.update(editing.id, payload);
        toast.success("Goal updated");
      } else {
        await goalsService.create(payload);
        toast.success("Goal added");
      }
      onSaved();
    } catch {
      setError("Couldn't save the goal. Please try again.");
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[2100] flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:items-center">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="my-8 w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#0f0f0f] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
          <h2 className="text-lg font-semibold text-white">{editing ? "Edit Goal" : "Add Goal"}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-[#9a9a9a] hover:bg-white/5 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5">
          {/* Name */}
          <Field label="Product name">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Porsche 911 GT3 RS"
              className="inp"
            />
          </Field>

          {/* Image */}
          <Field label="Image">
            <div className="flex gap-3">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#080808]">
                {imgBusy ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#9a9a9a]" />
                ) : imageUrl ? (
                  isVideoUrl(imageUrl) ? (
                    <video src={imageUrl} muted loop autoPlay playsInline className="h-full w-full object-cover" />
                  ) : (
                    <img src={imageUrl} alt="" className="h-full w-full object-cover" />
                  )
                ) : (
                  <ImageIcon className="h-6 w-6 text-[#555]" />
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-[#d0d0d0] hover:bg-white/[0.07]">
                  <Upload className="h-4 w-4" /> Upload photo / video
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                    className="hidden"
                    onChange={handleFile}
                  />
                </label>
                <div className="flex gap-2">
                  <input
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleUrl())}
                    placeholder="…or paste a photo/video URL"
                    className="inp flex-1"
                  />
                  <button
                    onClick={handleUrl}
                    disabled={imgBusy || !urlInput.trim()}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-sm text-[#d0d0d0] hover:bg-white/[0.07] disabled:opacity-40"
                  >
                    <Link2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </Field>

          {/* Price */}
          <Field label="Target price (INR)">
            <input
              inputMode="numeric"
              value={priceDigits ? formatINR(priceNumber) : ""}
              onChange={onPriceChange}
              placeholder="₹45,00,000"
              className="inp"
              style={{ fontVariantNumeric: "tabular-nums" }}
            />
          </Field>

          {/* Category */}
          <Field label="Category (optional)">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="inp">
              <option value="">— None —</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>

          {/* Notes */}
          <Field label="Notes (optional)">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Shark Blue, 992 generation"
              rows={2}
              className="inp resize-none"
            />
          </Field>

          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 border-t border-white/5 px-5 py-4">
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-[#9a9a9a] hover:text-white">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || imgBusy}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-black transition-colors hover:bg-amber-300 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {editing ? "Save changes" : "Add goal"}
          </button>
        </div>
      </motion.div>

      {/* Local input styling (kept inline so the module is self-contained) */}
      <style>{`
        .inp {
          width: 100%;
          background: #080808;
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 0.5rem;
          padding: 0.5rem 0.75rem;
          font-size: 0.875rem;
          color: #e3e3e3;
          outline: none;
        }
        .inp::placeholder { color: #5a5a5a; }
        .inp:focus { border-color: rgba(245,158,11,0.5); }
        .inp option { background: #0f0f0f; }
      `}</style>
    </div>,
    document.body
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-[#8a8a8a]">{label}</span>
      {children}
    </label>
  );
}
