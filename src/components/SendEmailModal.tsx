import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X, Mail, Sparkles, Loader2, Send, Eye, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";
import { emailService, type EmailTemplate, type TemplateListResponse } from "../api/emailService";

interface SendEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Required: which order this email is for. We pass the order's id (cuid) and
  // the customer's email so the modal can show who'll receive it.
  orderId: string;
  orderNumber: string;
  customerEmail: string;
  customerName?: string;
  // Optional: the customer's User.id — surfaces the customer profile drawer
  // after a successful send so the admin can immediately see who they emailed.
  customerUserId?: string;
  onSent?: (userId: string | undefined) => void;
}

/**
 * Modal that lets the admin pick a template, optionally have DVSK AI generate a
 * subject + intro, see a live preview, and send the email to the customer of
 * a specific order. Test-mode redirect status is shown so it's never confusing
 * where the email is actually going.
 */
export default function SendEmailModal({
  isOpen,
  onClose,
  orderId,
  orderNumber,
  customerEmail,
  customerName,
  customerUserId,
  onSent,
}: SendEmailModalProps) {
  const [catalog, setCatalog] = useState<TemplateListResponse | null>(null);
  const [activeKey, setActiveKey] = useState<string>("order-confirmation");
  const [subject, setSubject] = useState<string>("");
  const [navyaIntent, setNavyaIntent] = useState<string>("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [resolvedSubject, setResolvedSubject] = useState<string>("");
  const [aiBusy, setAiBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);

  const activeTemplate: EmailTemplate | null = useMemo(
    () => catalog?.templates.find((t) => t.key === activeKey) || null,
    [catalog, activeKey]
  );

  // Load template catalog on open
  useEffect(() => {
    if (!isOpen) return;
    setSubject("");
    setNavyaIntent("");
    emailService
      .listTemplates()
      .then((c) => {
        setCatalog(c);
        if (!c.templates.find((t) => t.key === activeKey)) {
          setActiveKey(c.templates[0]?.key || "order-confirmation");
        }
      })
      .catch((e) => toast.error("Failed to load templates: " + e.message));
  }, [isOpen]);

  // Refresh preview whenever template/subject changes (debounced).
  // Uses the ORDER-AWARE preview endpoint so what the admin sees is the
  // exact rendered email that will be sent — real customer name, real
  // shipping address, real products + images, real totals.
  useEffect(() => {
    if (!isOpen || !activeKey) return;
    const t = setTimeout(async () => {
      setLoadingPreview(true);
      try {
        const out = orderId
          ? await emailService.previewForOrder(orderId, {
              templateKey: activeKey,
              subjectOverride: subject || undefined,
            })
          : await emailService.preview(activeKey, {}, subject || undefined);
        setPreviewHtml(out.html);
        setResolvedSubject(out.subject);
      } catch (e: any) {
        toast.error("Preview failed: " + e.message);
      } finally {
        setLoadingPreview(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [isOpen, activeKey, subject, orderId]);

  // When iframe content changes, re-write the srcDoc
  useEffect(() => {
    const ifr = previewIframeRef.current;
    if (ifr && previewHtml) {
      ifr.srcdoc = previewHtml;
    }
  }, [previewHtml]);

  const handleAskNavya = async () => {
    setAiBusy(true);
    try {
      const out = await emailService.suggestForOrder(orderId, {
        templateKey: activeKey,
        intent: navyaIntent || undefined,
      });
      setSubject(out.subject);
      toast.success(out.ai ? "DVSK AI wrote a subject" : "Default subject applied");
    } catch (e: any) {
      toast.error("DVSK AI failed: " + e.message);
    } finally {
      setAiBusy(false);
    }
  };

  const handleSend = async () => {
    if (sending) return;
    setSending(true);
    try {
      const result = await emailService.sendForOrder(orderId, {
        templateKey: activeKey,
        subjectOverride: subject || undefined,
      });
      if (result.status === "SENT") {
        toast.success(`Email sent to ${result.finalRecipient}`);
      } else if (result.status === "MOCKED") {
        toast.success(`Mock send logged (no SMTP creds yet) — would have gone to ${result.finalRecipient}`);
      } else {
        toast.error(`Send failed: ${result.errorMessage}`);
      }
      onClose();
      // Surface the customer profile so admin sees who they just emailed +
      // the full history with that customer.
      if (result.ok && onSent) onSent(customerUserId);
    } catch (e: any) {
      toast.error("Send failed: " + e.message);
    } finally {
      setSending(false);
    }
  };

  const finalRecipient =
    catalog?.testMode && catalog.testRecipient && catalog.testRecipient !== customerEmail
      ? catalog.testRecipient
      : customerEmail;

  // Render via createPortal so the modal escapes the Layout's stacking
  // context — covers the sidebar + everything else properly.
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop — full viewport */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[99998] bg-black/85 backdrop-blur-sm"
          />

          {/* Modal — TRUE full-screen, no max-width, no centering padding */}
          <motion.div
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[99999] pointer-events-none"
          >
            <div className="relative w-full h-full bg-[#0a0a0a] pointer-events-auto flex flex-col">
              {/* Header — right padding clears the Electron native title-bar
                  buttons (min/max/close) that float over the top-right corner
                  of the window. Without this, our X button is unreachable. */}
              <div className="flex items-center justify-between pl-6 pr-[150px] py-4 border-b border-white/10 bg-[#111] window-no-drag">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center">
                    <Mail className="w-4 h-4 text-purple-400" />
                  </div>
                  <div>
                    <h2 className="text-[15px] font-bold text-white">Send Email</h2>
                    <p className="text-[11px] text-[#888]">
                      Order #{orderNumber} · {customerName || "Customer"} · {customerEmail}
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

              {/* Banner — shown when in mock or test mode */}
              {catalog && (catalog.mockMode || catalog.testMode) && (
                <div className={`flex items-start gap-3 px-6 py-3 text-[12px] border-b ${catalog.mockMode ? "bg-amber-500/10 border-amber-500/20 text-amber-300" : "bg-purple-500/10 border-purple-500/20 text-purple-300"}`}>
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <div>
                    {catalog.mockMode ? (
                      <>
                        <span className="font-bold">Mock mode active.</span> SMTP creds aren't set — no real email will be sent. The send is logged so you can verify the flow works. Add <code className="bg-black/30 px-1.5 py-0.5 rounded">SMTP_USER</code> + <code className="bg-black/30 px-1.5 py-0.5 rounded">SMTP_PASS</code> in backend <code className="bg-black/30 px-1.5 py-0.5 rounded">.env</code> to go live.
                      </>
                    ) : (
                      <>
                        <span className="font-bold">Test-mode redirect.</span> Email will go to <span className="font-mono font-bold">{catalog.testRecipient}</span> instead of <span className="font-mono">{customerEmail}</span>. Set <code className="bg-black/30 px-1.5 py-0.5 rounded">EMAIL_TEST_MODE=false</code> when ready to email real customers.
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Main split: left controls / right preview */}
              <div className="flex-1 flex min-h-0">
                {/* Left controls column */}
                <div className="w-[420px] border-r border-white/10 overflow-y-auto custom-scrollbar p-5 space-y-5 flex-shrink-0">
                  {/* Template picker */}
                  <div>
                    <label className="block text-[10px] font-bold text-[#666] uppercase tracking-wider mb-2">
                      Template
                    </label>
                    <div className="space-y-2">
                      {catalog?.templates.map((t) => (
                        <button
                          key={t.key}
                          onClick={() => setActiveKey(t.key)}
                          className={`w-full text-left p-3 rounded-xl border transition-all ${
                            activeKey === t.key
                              ? "bg-purple-500/10 border-purple-500/40"
                              : "bg-[#111] border-white/5 hover:border-white/15"
                          }`}
                        >
                          <div className={`text-[13px] font-bold ${activeKey === t.key ? "text-purple-300" : "text-white"}`}>
                            {t.label}
                          </div>
                          <div className="text-[11px] text-[#888] mt-0.5 leading-relaxed">{t.description}</div>
                        </button>
                      ))}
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
                      className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl px-3.5 py-2.5 text-[13px] text-white placeholder-[#555] focus:outline-none focus:border-purple-500/50"
                    />
                    <p className="text-[10px] text-[#666] mt-1">
                      Resolved: <span className="font-mono text-[#aaa]">{resolvedSubject || "—"}</span>
                    </p>
                  </div>

                  {/* DVSK AI suggest */}
                  <div className="bg-gradient-to-br from-purple-500/8 to-indigo-500/5 border border-purple-500/20 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                      <span className="text-[11px] font-bold text-purple-300 uppercase tracking-wider">
                        Ask DVSK AI to write
                      </span>
                    </div>
                    <textarea
                      value={navyaIntent}
                      onChange={(e) => setNavyaIntent(e.target.value)}
                      placeholder="Optional intent — e.g. 'apologise for the shipping delay' or 'highlight the new collection'"
                      rows={2}
                      className="w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[12px] text-white placeholder-[#555] focus:outline-none focus:border-purple-500/40 resize-none"
                    />
                    <button
                      onClick={handleAskNavya}
                      disabled={aiBusy}
                      className="w-full flex items-center justify-center gap-2 bg-purple-500/15 hover:bg-purple-500/25 disabled:opacity-50 border border-purple-500/30 text-purple-300 rounded-lg py-2 text-[12px] font-bold transition-colors"
                    >
                      {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      {aiBusy ? "Thinking..." : "Generate subject"}
                    </button>
                  </div>

                  {/* Recipient confirmation */}
                  <div className="bg-[#111] border border-white/10 rounded-xl p-3.5">
                    <div className="text-[10px] font-bold text-[#666] uppercase tracking-wider mb-2">Will go to</div>
                    <div className="flex items-center gap-2 text-[13px] text-white font-mono">
                      <Mail className="w-3.5 h-3.5 text-emerald-400" />
                      {finalRecipient}
                    </div>
                    {finalRecipient !== customerEmail && (
                      <div className="text-[10px] text-amber-400 mt-1.5">
                        ↳ redirected from {customerEmail}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right preview column */}
                <div className="flex-1 flex flex-col min-w-0 bg-[#050505]">
                  <div className="flex items-center justify-between px-5 py-3 border-b border-white/5">
                    <div className="flex items-center gap-2 text-[11px] font-bold text-[#888] uppercase tracking-wider">
                      <Eye className="w-3.5 h-3.5" />
                      Live Preview
                    </div>
                    {loadingPreview && <Loader2 className="w-3.5 h-3.5 text-purple-400 animate-spin" />}
                  </div>
                  <div className="flex-1 p-5 overflow-hidden">
                    <iframe
                      ref={previewIframeRef}
                      title="Email preview"
                      className="w-full h-full bg-white rounded-lg border border-white/10"
                      sandbox=""
                    />
                  </div>
                </div>
              </div>

              {/* Footer actions */}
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
                  disabled={sending}
                  className="flex items-center gap-2 bg-purple-500 hover:bg-purple-400 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-[12px] font-bold transition-colors"
                >
                  {sending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      Send Email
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
