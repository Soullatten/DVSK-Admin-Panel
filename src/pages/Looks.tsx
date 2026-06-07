import { useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  Plus,
  Trash2,
  Loader2,
  ImagePlus,
  X,
  Check,
  Star,
  Eye,
  EyeOff,
  Search as SearchIcon,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import { lookService, type AdminLook, type LookItemPayload } from "../api/lookService";
import { productService } from "../api/productService";
import { uploadProductImage } from "../api/uploadService";

interface MiniProduct {
  id: string;
  name: string;
  basePrice: string;
  images?: Array<{ url: string }>;
}

export default function Looks() {
  const [looks, setLooks] = useState<AdminLook[]>([]);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<MiniProduct[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLook, setEditingLook] = useState<AdminLook | null>(null);

  const fetchLooks = async () => {
    try {
      setLoading(true);
      const data = await lookService.list(true);
      setLooks(data);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Failed to load looks");
    } finally {
      setLoading(false);
    }
  };

  const fetchProducts = async () => {
    try {
      const res = await productService.listProducts({ limit: 100 });
      const list = (res as any)?.data?.products ?? (res as any)?.products ?? (res as any)?.data ?? [];
      setProducts(Array.isArray(list) ? list : []);
    } catch (err) {
      console.warn("Failed to load products for look picker", err);
    }
  };

  useEffect(() => {
    fetchLooks();
    fetchProducts();
  }, []);

  const openCreate = () => {
    setEditingLook(null);
    setModalOpen(true);
  };

  const openEdit = (look: AdminLook) => {
    setEditingLook(look);
    setModalOpen(true);
  };

  const handleDelete = async (look: AdminLook) => {
    if (!window.confirm(`Delete the look "${look.name}"? This can't be undone.`)) return;
    try {
      await lookService.remove(look.id);
      setLooks((prev) => prev.filter((l) => l.id !== look.id));
      toast.success("Look deleted");
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Failed to delete look");
    }
  };

  const toggleFeatured = async (look: AdminLook) => {
    try {
      const updated = await lookService.update(look.id, { isFeatured: !look.isFeatured });
      setLooks((prev) => prev.map((l) => (l.id === look.id ? updated : l)));
      toast.success(updated.isFeatured ? "Featured on home" : "Removed from featured");
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Failed to update look");
    }
  };

  const toggleActive = async (look: AdminLook) => {
    try {
      const updated = await lookService.update(look.id, { isActive: !look.isActive });
      setLooks((prev) => prev.map((l) => (l.id === look.id ? updated : l)));
      toast.success(updated.isActive ? "Look is now live" : "Look hidden from store");
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Failed to update look");
    }
  };

  return (
    <div className="min-h-full p-6 lg:p-8 max-w-[1200px] mx-auto text-[#ececec]">
      {/* HEADER */}
      <div className="flex items-start justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <h1 className="text-[24px] font-bold text-white tracking-tight">Looks</h1>
            <p className="text-[14px] text-[#888] mt-1">
              Curate styled outfits. One hero photo of the model + the products that make the fit.
            </p>
          </div>
        </div>
        <button
          onClick={openCreate}
          className="bg-[#ffebab] hover:bg-[#ffe199] text-black px-4 py-2 rounded-xl text-[13px] font-semibold transition-colors flex items-center gap-2 shadow-[0_0_15px_rgba(255,235,171,0.2)]"
        >
          <Plus className="w-4 h-4" /> Create new look
        </button>
      </div>

      {/* GRID */}
      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-6 h-6 text-[#ffebab] animate-spin" />
        </div>
      ) : looks.length === 0 ? (
        <div className="rounded-xl border border-white/[0.06] bg-[#0e0e0e] p-12 text-center">
          <Sparkles className="w-7 h-7 text-[#ffebab] mx-auto mb-3" />
          <h3 className="text-[16px] text-white font-medium mb-1">No looks yet</h3>
          <p className="text-[13px] text-[#666] mb-5">Build your first fit and customers can shop the whole outfit in one click.</p>
          <button onClick={openCreate} className="bg-[#ffebab] hover:bg-[#ffe199] text-black px-4 py-2 rounded-lg text-[13px] font-semibold">
            Create your first look
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence mode="popLayout">
            {looks.map((look) => (
              <motion.div
                key={look.id}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="group relative rounded-xl overflow-hidden bg-[#0e0e0e] border border-white/[0.06] hover:border-white/15 transition-colors"
              >
                <div className="aspect-[3/4] bg-[#161616] overflow-hidden relative">
                  {look.heroImage ? (
                    <img src={look.heroImage} alt={look.name} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#444] text-[10px] tracking-[0.3em] uppercase">No image</div>
                  )}
                  {/* status badges */}
                  <div className="absolute top-3 left-3 flex gap-2">
                    {look.isFeatured && (
                      <span className="px-2 py-1 rounded-full text-[9px] tracking-[0.15em] uppercase bg-[#ffebab] text-black font-semibold">Featured</span>
                    )}
                    {!look.isActive && (
                      <span className="px-2 py-1 rounded-full text-[9px] tracking-[0.15em] uppercase bg-black/60 backdrop-blur text-white">Hidden</span>
                    )}
                  </div>
                </div>

                <div className="p-4">
                  <h3 className="text-[15px] text-white font-medium mb-1 truncate">{look.name}</h3>
                  <p className="text-[12px] text-[#666] mb-3">
                    {look.items.length} {look.items.length === 1 ? "piece" : "pieces"}
                  </p>

                  {/* product thumbnails */}
                  {look.items.length > 0 && (
                    <div className="flex -space-x-2 mb-3">
                      {look.items.slice(0, 5).map((item) => (
                        <div
                          key={item.id}
                          className="w-7 h-7 rounded-full border-2 border-[#0e0e0e] bg-[#1a1a1a] overflow-hidden"
                          title={item.product.name}
                        >
                          {item.product.images?.[0]?.url ? (
                            <img src={item.product.images[0].url} className="w-full h-full object-cover" alt="" />
                          ) : null}
                        </div>
                      ))}
                      {look.items.length > 5 && (
                        <div className="w-7 h-7 rounded-full border-2 border-[#0e0e0e] bg-[#1a1a1a] flex items-center justify-center text-[9px] text-[#888]">
                          +{look.items.length - 5}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 pt-2 border-t border-white/[0.04]">
                    <button
                      onClick={() => openEdit(look)}
                      className="flex-1 px-2 py-1.5 rounded-md text-[11px] text-[#bbb] hover:text-white hover:bg-white/[0.04] transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => toggleFeatured(look)}
                      title={look.isFeatured ? "Unfeature" : "Feature on home"}
                      className={`p-1.5 rounded-md transition-colors ${
                        look.isFeatured ? "text-[#ffebab] bg-[#ffebab]/10" : "text-[#666] hover:text-[#ffebab] hover:bg-[#ffebab]/5"
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" fill={look.isFeatured ? "#ffebab" : "transparent"} />
                    </button>
                    <button
                      onClick={() => toggleActive(look)}
                      title={look.isActive ? "Hide from store" : "Show on store"}
                      className="p-1.5 rounded-md text-[#666] hover:text-white hover:bg-white/[0.04] transition-colors"
                    >
                      {look.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => handleDelete(look)}
                      className="p-1.5 rounded-md text-[#666] hover:text-red-300 hover:bg-red-500/5 transition-colors"
                      title="Delete look"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* MODAL */}
      <AnimatePresence>
        {modalOpen && (
          <LookModal
            initial={editingLook}
            products={products}
            onClose={() => setModalOpen(false)}
            onSaved={(saved) => {
              setLooks((prev) => {
                const idx = prev.findIndex((l) => l.id === saved.id);
                if (idx >= 0) {
                  const copy = [...prev];
                  copy[idx] = saved;
                  return copy;
                }
                return [saved, ...prev];
              });
              setModalOpen(false);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Modal ──────────────────────────────────────────────────────────────────
function LookModal({
  initial,
  products,
  onClose,
  onSaved,
}: {
  initial: AdminLook | null;
  products: MiniProduct[];
  onClose: () => void;
  onSaved: (l: AdminLook) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [heroImage, setHeroImage] = useState(initial?.heroImage ?? "");
  const [isFeatured, setIsFeatured] = useState(initial?.isFeatured ?? false);
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  // Each item tracks its hotspot coords on the hero (0-100% based).
  const [items, setItems] = useState<LookItemPayload[]>(
    initial?.items?.map((i) => ({
      productId: i.product.id,
      hotspotX: i.hotspotX,
      hotspotY: i.hotspotY,
    })) ?? []
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  // Which selected product is currently being placed onto the hero?
  const [placingProductId, setPlacingProductId] = useState<string | null>(null);

  const selectedIds = items.map((it) => it.productId);

  const filteredProducts = useMemo(() => {
    if (!productSearch.trim()) return products;
    const q = productSearch.toLowerCase();
    return products.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, productSearch]);

  const toggleProduct = (id: string) => {
    setItems((prev) => {
      const exists = prev.find((it) => it.productId === id);
      if (exists) return prev.filter((it) => it.productId !== id);
      return [...prev, { productId: id, hotspotX: null, hotspotY: null }];
    });
  };

  // Click on hero preview → place the active product's hotspot here.
  const placeHotspot = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!placingProductId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setItems((prev) =>
      prev.map((it) =>
        it.productId === placingProductId
          ? { ...it, hotspotX: Number(x.toFixed(2)), hotspotY: Number(y.toFixed(2)) }
          : it
      )
    );
    setPlacingProductId(null);
  };

  const clearHotspot = (productId: string) => {
    setItems((prev) =>
      prev.map((it) =>
        it.productId === productId ? { ...it, hotspotX: null, hotspotY: null } : it
      )
    );
  };

  const onUploadHero = async (file: File) => {
    setUploading(true);
    try {
      const res = await uploadProductImage(file);
      const body = (res as any).data;
      const url: string | undefined = body?.data?.url ?? body?.url;
      if (!url) throw new Error("Upload returned no URL");
      setHeroImage(url);
      toast.success("Hero image uploaded");
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || err?.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) { toast.error("Name is required"); return; }
    if (!heroImage) { toast.error("Hero image is required"); return; }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        heroImage,
        isFeatured,
        isActive,
        items,
      };
      const saved = initial
        ? await lookService.update(initial.id, payload)
        : await lookService.create(payload);
      toast.success(initial ? "Look updated" : "Look created");
      onSaved(saved);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || err?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="bg-[#0c0c0c] border border-white/10 rounded-2xl w-full max-w-4xl max-h-[88vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#ffebab]" />
            <h2 className="text-[15px] text-white font-medium">{initial ? "Edit look" : "Create a new look"}</h2>
          </div>
          <button onClick={onClose} className="text-[#888] hover:text-white"><X className="w-4 h-4" /></button>
        </div>

        {/* body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* left — hero + meta */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <label className="text-[11px] tracking-[0.18em] uppercase text-[#888]">Hero photo (full outfit)</label>
              {placingProductId && (
                <span className="text-[10px] text-[#ffebab] tracking-[0.18em] uppercase animate-pulse">
                  Click to pin →
                </span>
              )}
            </div>
            <div
              className={`relative aspect-[3/4] rounded-lg border border-dashed border-white/10 bg-[#0e0e0e] overflow-hidden flex items-center justify-center ${
                placingProductId ? "cursor-crosshair ring-2 ring-[#ffebab]/30" : ""
              }`}
              onClick={heroImage ? placeHotspot : undefined}
            >
              {heroImage ? (
                <>
                  <img src={heroImage} className="w-full h-full object-cover pointer-events-none" alt="hero" />
                  <button
                    onClick={(e) => { e.stopPropagation(); setHeroImage(""); }}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white z-10"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  {/* Render existing hotspot dots */}
                  {items
                    .filter((it) => typeof it.hotspotX === "number" && typeof it.hotspotY === "number")
                    .map((it) => {
                      const prod = products.find((p) => p.id === it.productId);
                      return (
                        <div
                          key={it.productId}
                          className="absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ffebab] ring-2 ring-black/40 shadow-[0_0_12px_rgba(255,235,171,0.7)] pointer-events-none"
                          style={{ left: `${it.hotspotX}%`, top: `${it.hotspotY}%` }}
                          title={prod?.name || ""}
                        />
                      );
                    })}
                </>
              ) : (
                <label className="cursor-pointer flex flex-col items-center gap-2 text-[#666] hover:text-white transition-colors">
                  {uploading ? <Loader2 className="w-6 h-6 animate-spin text-[#ffebab]" /> : <ImagePlus className="w-7 h-7" />}
                  <span className="text-[11px] tracking-[0.15em] uppercase">{uploading ? "Uploading…" : "Upload hero photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadHero(f);
                    }}
                  />
                </label>
              )}
            </div>

            {/* Hotspot placement controls — list of selected products with
                Pin / Move / Clear actions. Pin → enters click-to-place mode. */}
            {heroImage && items.length > 0 && (
              <div className="rounded-lg border border-white/[0.06] bg-[#0a0a0a] p-3">
                <p className="text-[10px] tracking-[0.18em] uppercase text-[#888] mb-2">
                  Pin products on the photo (optional)
                </p>
                <ul className="flex flex-col gap-1.5">
                  {items.map((it) => {
                    const p = products.find((pp) => pp.id === it.productId);
                    if (!p) return null;
                    const placed = typeof it.hotspotX === "number" && typeof it.hotspotY === "number";
                    const isPlacing = placingProductId === it.productId;
                    return (
                      <li key={it.productId} className="flex items-center gap-2 text-[11px]">
                        <div className="w-6 h-8 rounded bg-[#1a1a1a] overflow-hidden flex-shrink-0">
                          {p.images?.[0]?.url && <img src={p.images[0].url} alt="" className="w-full h-full object-cover" />}
                        </div>
                        <span className="flex-1 text-[#bbb] truncate">{p.name}</span>
                        {placed && (
                          <span className="text-[10px] text-emerald-400 tracking-[0.15em]">PINNED</span>
                        )}
                        <button
                          onClick={() => setPlacingProductId(isPlacing ? null : it.productId)}
                          className={`px-2 py-1 rounded text-[10px] tracking-[0.1em] uppercase transition-colors ${
                            isPlacing
                              ? "bg-[#ffebab] text-black"
                              : placed
                                ? "text-[#888] hover:text-white hover:bg-white/[0.04]"
                                : "bg-[#ffebab]/10 text-[#ffebab] hover:bg-[#ffebab]/15"
                          }`}
                        >
                          {isPlacing ? "Cancel" : placed ? "Move" : "Pin"}
                        </button>
                        {placed && (
                          <button
                            onClick={() => clearHotspot(it.productId)}
                            className="p-1 rounded text-[#666] hover:text-red-300"
                            title="Remove pin"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div>
              <label className="text-[11px] tracking-[0.18em] uppercase text-[#888]">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder='e.g. "Off-Duty Saturday"'
                className="mt-2 w-full bg-[#0e0e0e] border border-white/[0.08] rounded-lg px-3 py-2.5 text-[13px] text-white placeholder:text-[#555] focus:outline-none focus:border-[#ffebab]/40"
              />
            </div>

            <div>
              <label className="text-[11px] tracking-[0.18em] uppercase text-[#888]">Description (optional)</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="The story of the look in one or two sentences."
                rows={3}
                className="mt-2 w-full bg-[#0e0e0e] border border-white/[0.08] rounded-lg px-3 py-2.5 text-[13px] text-white placeholder:text-[#555] focus:outline-none focus:border-[#ffebab]/40 resize-none"
              />
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="accent-[#ffebab]"
                />
                <span className="text-[12px] text-[#bbb]">Feature on home</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-[#ffebab]"
                />
                <span className="text-[12px] text-[#bbb]">Live on store</span>
              </label>
            </div>
          </div>

          {/* right — product picker */}
          <div className="flex flex-col min-h-0">
            <label className="text-[11px] tracking-[0.18em] uppercase text-[#888] mb-2">
              Products in this look
              <span className="ml-2 text-[#ffebab]">{selectedIds.length} selected</span>
            </label>
            <div className="relative mb-3">
              <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#555]" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search products…"
                className="w-full bg-[#0e0e0e] border border-white/[0.08] rounded-lg pl-9 pr-3 py-2 text-[12px] text-white placeholder:text-[#555] focus:outline-none focus:border-[#ffebab]/40"
              />
            </div>
            <div className="flex-1 overflow-y-auto rounded-lg border border-white/[0.06] bg-[#0a0a0a]">
              {filteredProducts.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#666]">No products match</div>
              ) : (
                <ul>
                  {filteredProducts.map((p) => {
                    const checked = selectedIds.includes(p.id);
                    return (
                      <li
                        key={p.id}
                        onClick={() => toggleProduct(p.id)}
                        className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors border-b border-white/[0.03] last:border-b-0 ${
                          checked ? "bg-[#ffebab]/[0.06]" : "hover:bg-white/[0.02]"
                        }`}
                      >
                        <div className="w-9 h-12 rounded bg-[#1a1a1a] overflow-hidden flex-shrink-0">
                          {p.images?.[0]?.url && (
                            <img src={p.images[0].url} alt={p.name} className="w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[12px] text-white truncate">{p.name}</p>
                          <p className="text-[10px] text-[#666]">₹{Number(p.basePrice).toLocaleString()}</p>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                            checked ? "bg-[#ffebab] text-black" : "border border-white/15"
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* footer */}
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-white/[0.06]">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-[12px] text-[#888] hover:text-white transition-colors">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || uploading}
            className="px-5 py-2 rounded-lg bg-[#ffebab] hover:bg-[#ffe199] text-black text-[12px] font-semibold disabled:opacity-50 flex items-center gap-2"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {initial ? "Save changes" : "Create look"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
