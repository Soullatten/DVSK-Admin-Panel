import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X, Mail, Sparkles, Loader2, Send, Eye, AlertCircle, Users, Tag, Link2, Check } from "lucide-react";
import toast from "react-hot-toast";
import { emailService, type EmailTemplate, type TemplateListResponse } from "../api/emailService";
import { subscriberService } from "../api/subscriberService";
import { productService } from "../api/productService";

interface BroadcastEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  subscriberCount: number;
  // Optional source filter — when provided, broadcast only goes to subscribers
  // who joined via that source (e.g., "footer", "checkout"). Empty = all.
  sourceFilter?: string | null;
  onSent?: () => void;
}

/**
 * Broadcast email composer — same shape + UX as SendEmailModal but for
 * mass-emailing newsletter subscribers.
 *
 * Differences from SendEmailModal:
 *   - Recipient is "all active subscribers" (count shown), not a single order.
 *   - Template list is filtered to non-order templates (order-confirmation /
 *     order-tracking require an order context).
 *   - Has additional "drop variables" inputs (collection name, promo code,
 *     shop URL, promo copy) so the new-drop template renders properly.
 *   - Preview uses the generic /email/preview endpoint with the variables
 *     filled in — no order context.
 *   - Send hits subscriberService.broadcast which fans out to every active
 *     subscriber, returns counts for the toast.
 */
export default function BroadcastEmailModal({
  isOpen,
  onClose,
  subscriberCount,
  sourceFilter,
  onSent,
}: BroadcastEmailModalProps) {
  const [catalog, setCatalog] = useState<TemplateListResponse | null>(null);
  const [activeKey, setActiveKey] = useState<string>("new-drop");
  const [subject, setSubject] = useState<string>("");
  const [navyaIntent, setNavyaIntent] = useState<string>("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [resolvedSubject, setResolvedSubject] = useState<string>("");
  const [aiBusy, setAiBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);

  // Drop / campaign variables — filled into the template
  const [vCollection, setVCollection] = useState<string>("");
  const [vPromoCode, setVPromoCode] = useState<string>("");
  const [vPromoCopy, setVPromoCopy] = useState<string>("");
  const [vShopUrl, setVShopUrl] = useState<string>("https://dvsk.shop/men");

  // Featured-product picker — admin can hand-pick which products go into
  // the new-drop email (up to 3 because the template lays them out in a row).
  interface CatalogProduct {
    id: string;
    name: string;
    slug?: string;
    basePrice?: number | string;
    salePrice?: number | string | null;
    gender?: string;
    images?: Array<{ url: string }>;
  }
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState("");

  // Load the catalog the first time the modal opens.
  useEffect(() => {
    if (!isOpen || catalogProducts.length > 0) return;
    (async () => {
      try {
        const res = await productService.listProducts({ limit: 100 });
        const list =
          (res as any)?.data?.products ??
          (res as any)?.products ??
          (res as any)?.data ??
          [];
        if (Array.isArray(list)) setCatalogProducts(list);
      } catch (err) {
        console.warn("[BroadcastModal] product list failed:", err);
      }
    })();
  }, [isOpen, catalogProducts.length]);

  const selectedProducts = useMemo(
    () => catalogProducts.filter((p) => selectedProductIds.includes(p.id)),
    [catalogProducts, selectedProductIds]
  );

  // Templates that make sense for a broadcast — order-* templates require an
  // order context (totals, items, address) and would render with placeholder
  // junk if blasted to subscribers, so we hide them.
  const broadcastTemplates: EmailTemplate[] = useMemo(
    () => (catalog?.templates || []).filter((t) => !t.key.startsWith("order-")),
    [catalog]
  );

  const activeTemplate: EmailTemplate | null = useMemo(
    () => broadcastTemplates.find((t) => t.key === activeKey) || null,
    [broadcastTemplates, activeKey]
  );

  // Build the variables payload that goes into preview + send
  const variables = useMemo(() => {
    const v: Record<string, any> = {};
    if (vCollection) v.collectionName = vCollection;
    if (vPromoCode) v.promoCode = vPromoCode;
    if (vPromoCopy) v.promoCopy = vPromoCopy;
    if (vShopUrl) v.shopUrl = vShopUrl;
    // The unsubscribe URL is per-subscriber, but for preview we show a sample.
    v.unsubscribeUrl = "https://dvsk.shop/unsubscribe?email=preview@dvsk.shop";

    // Hand-picked products → shape matches what the new-drop Handlebars
    // template iterates over: {{#each products}} … {{imageUrl}} {{name}}
    // {{meta}} {{price}} {{shopUrl}} {{/each}}
    if (selectedProducts.length > 0) {
      v.products = selectedProducts.slice(0, 3).map((p) => ({
        imageUrl: p.images?.[0]?.url || "",
        name: p.name,
        meta:
          p.gender === "MEN" ? "Mens"
          : p.gender === "WOMEN" ? "Womens"
          : p.gender === "UNISEX" ? "Unisex"
          : "DVSK",
        price: `₹${Number(p.salePrice ?? p.basePrice ?? 0).toLocaleString("en-IN")}`,
        shopUrl: p.slug ? `https://dvsk.shop/product/${p.slug}` : (vShopUrl || "https://dvsk.shop"),
      }));
    }

    return v;
  }, [vCollection, vPromoCode, vPromoCopy, vShopUrl, selectedProducts]);

  // Load template catalog when opened, default to first broadcast-friendly one
  useEffect(() => {
    if (!isOpen) return;
    setSubject("");
    setNavyaIntent("");
    emailService
      .listTemplates()
      .then((c) => {
        setCatalog(c);
        const broadcasts = c.templates.filter((t) => !t.key.startsWith("order-"));
        if (!broadcasts.find((t) => t.key === activeKey)) {
          setActiveKey(broadcasts[0]?.key || "new-drop");
        }
      })
      .catch((e) => toast.error("Failed to load templates: " + e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Refresh preview when template / subject / variables change (debounced)
  useEffect(() => {
    if (!isOpen || !activeKey) return;
    const t = setTimeout(async () => {
      setLoadingPreview(true);
      try {
        const out = await emailService.preview(activeKey, variables, subject || undefined);
        setPreviewHtml(out.html);
        setResolvedSubject(out.subject);
      } catch (e: any) {
        toast.error("Preview failed: " + e.message);
      } finally {
        setLoadingPreview(false);
      }
    }, 280);
    return () => clearTimeout(t);
  }, [isOpen, activeKey, subject, variables]);

  useEffect(() => {
    const ifr = previewIframeRef.current;
    if (ifr && previewHtml) ifr.srcdoc = previewHtml;
  }, [previewHtml]);

  const handleAskNavya = async () => {
    if (!activeKey) return toast.error("Pick a template first");
    setAiBusy(true);
    try {
      // Real DVSK AI — calls the broadcast-suggest endpoint which uses the
      // same Groq llama pipeline as the order-aware suggest, but tailored
      // for marketing broadcasts (no order context, drop variables instead).
      const out = await emailService.suggestBroadcast({
        templateKey: activeKey,
        intent: navyaIntent || undefined,
        variables,
      });
      setSubject(out.subject);
      toast.success(out.ai ? "DVSK AI wrote a subject" : "Default subject applied (no AI key set)");
    } catch (e: any) {
      toast.error("DVSK AI failed: " + (e?.response?.data?.error?.message || e.message));
    } finally {
      setAiBusy(false);
    }
  };

  const handleSend = async () => {
    if (sending) return;
    if (!activeKey) return toast.error("Pick a template");
    if (
      !confirm(
        `Broadcast to all ${subscriberCount} active subscribers? This is irreversible.`
      )
    )
      return;

    setSending(true);
    try {
      const result = await subscriberService.broadcast({
        templateKey: activeKey,
        variables,
        subjectOverride: subject || undefined,
        sourceFilter: sourceFilter || undefined,
      });
      if (result.sent > 0) {
        toast.success(`Sent to ${result.sent}/${result.attempted} subscribers`);
      }
      if (result.failed > 0) {
        toast(`${result.failed} failed — see logs`, { icon: "⚠️" });
      }
      onClose();
      onSent?.();
    } catch (e: any) {
      toast.error("Broadcast failed: " + (e?.response?.data?.error?.message || e.message));
    } finally {
      setSending(false);
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[99998] bg-black/85 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[99999] pointer-events-none"
          >
            <div className="relative w-full h-full bg-[#0a0a0a] pointer-events-auto flex flex-col">
              {/* Header */}
              <div className="flex items-center justify-between pl-6 pr-[150px] py-4 border-b border-white/10 bg-[#111] window-no-drag">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#ffebab]/15 border border-[#ffebab]/30 flex items-center justify-center">
                    <Users className="w-4 h-4 text-[#ffebab]" />
                  </div>
                  <div>
                    <h2 className="text-[15px] font-bold text-white">Broadcast Email</h2>
                    <p className="text-[11px] text-[#888]">
                      To <span className="text-[#ffebab] font-bold">{subscriberCount}</span> active subscribers
                      {sourceFilter && (
                        <> · filtered by source <span className="text-[#a78bfa] font-bold">{sourceFilter}</span></>
                      )}
                    </p>
                  </div>
                </div>
                <button
                  onClick={onClose}
                  className="p-2 rounded-lg hover:bg-white/5 text-[#888] hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mode banner */}
              {catalog && (catalog.mockMode || catalog.testMode) && (
                <div className={`flex items-start gap-3 px-6 py-3 text-[12px] border-b ${catalog.mockMode ? "bg-amber-500/10 border-amber-500/20 text-amber-300" : "bg-purple-500/10 border-purple-500/20 text-purple-300"}`}>
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <div>
                    {catalog.mockMode ? (
                      <>
                        <span className="font-bold">Mock mode active.</span> SMTP creds aren't set — no real broadcast will be sent. Each send is logged so you can verify the flow.
                      </>
                    ) : (
                      <>
                        <span className="font-bold">Test-mode redirect.</span> All sends will go to <span className="font-mono font-bold">{catalog.testRecipient}</span> instead of real subscribers.
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Main split */}
              <div className="flex-1 flex min-h-0">
                {/* Left controls */}
                <div className="w-[420px] border-r border-white/10 overflow-y-auto custom-scrollbar p-5 space-y-5 flex-shrink-0">
                  {/* Template picker */}
                  <div>
                    <label className="block text-[10px] font-bold text-[#666] uppercase tracking-wider mb-2">
                      Template
                    </label>
                    <div className="space-y-2">
                      {broadcastTemplates.length === 0 ? (
                        <div className="p-3 rounded-xl border border-white/5 text-[12px] text-[#888]">
                          No broadcast-friendly templates available.
                        </div>
                      ) : (
                        broadcastTemplates.map((t) => (
                          <button
                            key={t.key}
                            onClick={() => setActiveKey(t.key)}
                            className={`w-full text-left p-3 rounded-xl border transition-all ${
                              activeKey === t.key
                                ? "bg-[#ffebab]/10 border-[#ffebab]/40"
                                : "bg-[#111] border-white/5 hover:border-white/15"
                            }`}
                          >
                            <div className={`text-[13px] font-bold ${activeKey === t.key ? "text-[#ffebab]" : "text-white"}`}>
                              {t.label}
                            </div>
                            <div className="text-[11px] text-[#888] mt-0.5 leading-relaxed">{t.description}</div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Subject editor */}
                  <div>
                    <label className="block text-[10px] font-bold text-[#666] uppercase tracking-wider mb-2">
                      Subject (leave blank to use template default)
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder={activeTemplate?.defaultSubject || "Subject..."}
                      className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-3.5 py-2.5 text-[13px] text-white placeholder-[#555] focus:outline-none focus:border-[#ffebab]/50"
                    />
                    <p className="text-[10px] text-[#666] mt-1">
                      Resolved: <span className="font-mono text-[#aaa]">{resolvedSubject || "—"}</span>
                    </p>
                  </div>

                  {/* DVSK AI suggest */}
                  <div className="bg-gradient-to-br from-[#ffebab]/8 to-purple-500/5 border border-[#ffebab]/20 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[#ffebab]" />
                      <span className="text-[11px] font-bold text-[#ffebab] uppercase tracking-wider">
                        Quick subject hint
                      </span>
                    </div>
                    <textarea
                      value={navyaIntent}
                      onChange={(e) => setNavyaIntent(e.target.value)}
                      placeholder="Optional intent — e.g. 'announce phantom drop' or 'EARLY15 promo for 24h'"
                      rows={2}
                      className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[12px] text-white placeholder-[#555] focus:outline-none focus:border-[#ffebab]/40 resize-none"
                    />
                    <button
                      onClick={handleAskNavya}
                      disabled={aiBusy}
                      className="w-full flex items-center justify-center gap-2 bg-[#ffebab]/15 hover:bg-[#ffebab]/25 disabled:opacity-50 border border-[#ffebab]/30 text-[#ffebab] rounded-lg py-2 text-[12px] font-bold transition-colors"
                    >
                      {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      {aiBusy ? "Thinking..." : "Apply subject"}
                    </button>
                  </div>

                  {/* Drop variables — what gets injected into {{collectionName}}, etc. */}
                  <div className="space-y-3 border-t border-white/5 pt-5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#666]">
                      Drop / Campaign Variables
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase text-[#888] mb-1.5">Collection name</label>
                      <input
                        value={vCollection}
                        onChange={(e) => setVCollection(e.target.value)}
                        placeholder="e.g. SS26 Phantom Drop"
                        className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[12px] text-white outline-none focus:border-[#ffebab]/40"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] uppercase text-[#888] mb-1.5 flex items-center gap-1">
                          <Tag className="w-2.5 h-2.5" /> Promo code
                        </label>
                        <input
                          value={vPromoCode}
                          onChange={(e) => setVPromoCode(e.target.value)}
                          placeholder="EARLY15"
                          className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[12px] text-white font-mono outline-none focus:border-[#ffebab]/40"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase text-[#888] mb-1.5 flex items-center gap-1">
                          <Link2 className="w-2.5 h-2.5" /> Shop URL
                        </label>
                        <input
                          value={vShopUrl}
                          onChange={(e) => setVShopUrl(e.target.value)}
                          className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[12px] text-white outline-none focus:border-[#ffebab]/40"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase text-[#888] mb-1.5">Promo copy</label>
                      <textarea
                        value={vPromoCopy}
                        onChange={(e) => setVPromoCopy(e.target.value)}
                        rows={3}
                        placeholder="Use code EARLY15 for 15% off the new drop. 24h only."
                        className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[12px] text-white outline-none focus:border-[#ffebab]/40 resize-none"
                      />
                    </div>
                  </div>

                  {/* Featured products — only shown for the new-drop template
                      (the only one that renders a products array). Admin
                      picks up to 3 real products from the live catalog. */}
                  {activeKey === "new-drop" && (
                    <div className="space-y-3 border-t border-white/5 pt-5">
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#666]">
                          Featured products (up to 3)
                        </div>
                        <button
                          type="button"
                          onClick={() => setProductPickerOpen((v) => !v)}
                          className="text-[10px] text-[#ffebab] hover:text-[#ffe199] uppercase tracking-wider"
                        >
                          {productPickerOpen ? "Done" : selectedProductIds.length > 0 ? "Edit" : "Pick products"}
                        </button>
                      </div>

                      {/* Selected products row */}
                      {selectedProducts.length > 0 && !productPickerOpen && (
                        <div className="grid grid-cols-3 gap-2">
                          {selectedProducts.map((p) => (
                            <div key={p.id} className="relative rounded-lg overflow-hidden bg-[#0a0a0a] border border-white/10">
                              <div className="aspect-[3/4] bg-[#161616]">
                                {p.images?.[0]?.url ? (
                                  <img src={p.images[0].url} alt={p.name} className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-[#444] text-[9px] tracking-[0.25em] uppercase">No image</div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => setSelectedProductIds((prev) => prev.filter((id) => id !== p.id))}
                                className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/60 hover:bg-black/80 text-white"
                                aria-label="Remove product"
                              >
                                <X className="w-3 h-3" />
                              </button>
                              <div className="px-2 py-1.5">
                                <p className="text-[10px] text-white truncate">{p.name}</p>
                                <p className="text-[10px] text-[#666]">
                                  ₹{Number(p.salePrice ?? p.basePrice ?? 0).toLocaleString("en-IN")}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Picker — collapsible list of catalog products */}
                      {productPickerOpen && (
                        <div className="bg-[#0a0a0a] border border-white/10 rounded-lg overflow-hidden">
                          <div className="p-2 border-b border-white/5">
                            <input
                              type="text"
                              value={productSearch}
                              onChange={(e) => setProductSearch(e.target.value)}
                              placeholder="Search products…"
                              className="w-full bg-transparent text-[12px] text-white placeholder:text-[#555] outline-none px-2 py-1"
                            />
                          </div>
                          <div className="max-h-[260px] overflow-y-auto">
                            {catalogProducts
                              .filter((p) => p.name.toLowerCase().includes(productSearch.toLowerCase()))
                              .map((p) => {
                                const checked = selectedProductIds.includes(p.id);
                                const atLimit = selectedProductIds.length >= 3 && !checked;
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    disabled={atLimit}
                                    onClick={() =>
                                      setSelectedProductIds((prev) =>
                                        prev.includes(p.id)
                                          ? prev.filter((id) => id !== p.id)
                                          : [...prev, p.id]
                                      )
                                    }
                                    className={`w-full flex items-center gap-2.5 px-3 py-2 border-b border-white/[0.03] last:border-b-0 text-left transition-colors ${
                                      checked ? "bg-[#ffebab]/[0.06]" : atLimit ? "opacity-40 cursor-not-allowed" : "hover:bg-white/[0.02]"
                                    }`}
                                  >
                                    <div className="w-8 h-10 rounded bg-[#161616] overflow-hidden flex-shrink-0">
                                      {p.images?.[0]?.url && <img src={p.images[0].url} alt="" className="w-full h-full object-cover" />}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-[12px] text-white truncate">{p.name}</p>
                                      <p className="text-[10px] text-[#666]">
                                        ₹{Number(p.salePrice ?? p.basePrice ?? 0).toLocaleString("en-IN")}
                                        {p.gender && <span className="ml-2 text-[#555]">{p.gender}</span>}
                                      </p>
                                    </div>
                                    <div
                                      className={`w-4 h-4 rounded-full flex items-center justify-center transition-colors ${
                                        checked ? "bg-[#ffebab] text-black" : "border border-white/15"
                                      }`}
                                    >
                                      {checked && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                                    </div>
                                  </button>
                                );
                              })}
                            {catalogProducts.length === 0 && (
                              <p className="px-3 py-6 text-center text-[11px] text-[#666]">Loading catalog…</p>
                            )}
                          </div>
                        </div>
                      )}

                      {selectedProductIds.length === 0 && !productPickerOpen && (
                        <p className="text-[10px] text-[#555]">
                          No products selected — the email won't show a product row.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Recipient confirmation */}
                  <div className="bg-[#111] border border-[#ffebab]/20 rounded-xl p-3.5">
                    <div className="text-[10px] font-bold text-[#ffebab]/70 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Users className="w-3 h-3" /> Will go to
                    </div>
                    <div className="flex items-center gap-2 text-[14px] text-white font-bold">
                      <Mail className="w-4 h-4 text-[#ffebab]" />
                      {subscriberCount} active subscribers
                    </div>
                    {sourceFilter && (
                      <div className="text-[10px] text-[#a78bfa] mt-1.5">
                        ↳ filtered by source: <span className="font-mono">{sourceFilter}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right preview */}
                <div className="flex-1 flex flex-col min-w-0 bg-[#050505]">
                  <div className="flex items-center justify-between px-5 py-3 border-b border-white/5">
                    <div className="flex items-center gap-2 text-[11px] font-bold text-[#888] uppercase tracking-wider">
                      <Eye className="w-3.5 h-3.5" />
                      Live Preview
                    </div>
                    {loadingPreview && <Loader2 className="w-3.5 h-3.5 text-[#ffebab] animate-spin" />}
                  </div>
                  <div className="flex-1 p-5 overflow-hidden">
                    <iframe
                      ref={previewIframeRef}
                      title="Broadcast preview"
                      className="w-full h-full bg-white rounded-lg border border-white/10"
                      sandbox=""
                    />
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-white/10 bg-[#0a0a0a]">
                <button
                  onClick={onClose}
                  disabled={sending}
                  className="px-4 py-2 text-[12px] font-bold text-[#888] hover:text-white transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSend}
                  disabled={sending || !subscriberCount}
                  className="flex items-center gap-2 bg-[#ffebab] hover:bg-[#ffe199] disabled:opacity-50 text-black px-5 py-2.5 rounded-xl text-[12px] font-bold tracking-wider uppercase transition-colors"
                >
                  {sending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Broadcasting…
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      Blast to {subscriberCount}
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
