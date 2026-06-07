import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Mail,
  MapPin,
  Building2,
  Handshake,
  Factory,
  Package,
  StickyNote,
  Activity,
  Plus,
  ExternalLink,
  Loader2,
  Save,
  Truck,
  CheckCircle2,
} from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import { purchaseOrderService, type ApiPurchaseOrder } from "../api/purchaseOrderService";
import { companiesApi } from "../api/marketingService";

interface Company {
  id: string;
  name: string;
  type?: string;
  category?: string;        // SUPPLIER | SPONSOR
  status?: string;          // Pending | Active | Reviewing | …
  contact?: string;
  budgetOrTerms?: string;
  location?: string;
}

interface NoteEntry { id: string; text: string; at: string }
interface ActivityEntry { id: string; kind: "note" | "po" | "status" | "message"; text: string; at: string }

// ── localStorage helpers ──────────────────────────────────────────────────
const notesKey = (id: string) => `dvsk:admin:company:${id}:notes`;
const activityKey = (id: string) => `dvsk:admin:company:${id}:activity`;
const lsGet = <T,>(k: string, fallback: T): T => {
  try { const r = localStorage.getItem(k); return r ? JSON.parse(r) as T : fallback; } catch { return fallback; }
};
const lsSet = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

const statusPill = (status?: string) => {
  const map: Record<string, string> = {
    Active:    "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    Reviewing: "bg-blue-500/10    text-blue-400    border-blue-500/20",
    Pending:   "bg-yellow-500/10  text-yellow-400  border-yellow-500/20",
  };
  return map[status || ""] || "bg-white/5 text-[#888] border-white/10";
};

const poStatusTone = (status: ApiPurchaseOrder["status"]) => {
  switch (status) {
    case "DELIVERED":  return { c: "text-emerald-400", b: "bg-emerald-500/10", o: "border-emerald-500/20", l: "Delivered"   };
    case "IN_TRANSIT": return { c: "text-blue-400",    b: "bg-blue-500/10",    o: "border-blue-500/20",    l: "In transit"  };
    case "CUSTOMS":    return { c: "text-amber-400",   b: "bg-amber-500/10",   o: "border-amber-500/20",   l: "Customs"     };
    case "PROCESSING": return { c: "text-purple-400",  b: "bg-purple-500/10",  o: "border-purple-500/20",  l: "Processing"  };
    case "CANCELLED":  return { c: "text-red-400",     b: "bg-red-500/10",     o: "border-red-500/20",     l: "Cancelled"   };
    default:           return { c: "text-[#888]",      b: "bg-white/5",        o: "border-white/10",       l: status as string };
  }
};

type TabKey = "overview" | "orders" | "notes" | "activity";

export default function CompanyDetailDrawer({
  company,
  onClose,
  onUpdated,
}: {
  company: Company | null;
  onClose: () => void;
  onUpdated?: (c: Company) => void;
}) {
  const open = !!company;
  const navigate = useNavigate();

  const [tab, setTab] = useState<TabKey>("overview");
  const [orders, setOrders] = useState<ApiPurchaseOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [notes, setNotes] = useState<NoteEntry[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [draftNote, setDraftNote] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Reset state whenever a new company is opened.
  useEffect(() => {
    if (!company) return;
    setTab("overview");
    setNotes(lsGet<NoteEntry[]>(notesKey(company.id), []));
    setActivity(lsGet<ActivityEntry[]>(activityKey(company.id), []));
    setDraftNote("");
  }, [company]);

  // Fetch real purchase orders and filter by supplier name match.
  useEffect(() => {
    if (!open || !company) return;
    let cancelled = false;
    (async () => {
      try {
        setLoadingOrders(true);
        const all = await purchaseOrderService.list();
        if (cancelled) return;
        const mine = all.filter(
          (po) => po.supplier?.toLowerCase().trim() === company.name?.toLowerCase().trim()
        );
        setOrders(mine);
      } catch (err) {
        console.error("[CompanyDrawer] PO load failed:", err);
      } finally {
        if (!cancelled) setLoadingOrders(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, company]);

  // Derived KPIs
  const kpis = useMemo(() => {
    const totalCount = orders.length;
    const totalValue = orders.reduce((sum, po) => sum + Number(po.amount || 0), 0);
    const delivered = orders.filter((po) => po.status === "DELIVERED").length;
    const lastActivity = orders.reduce<string | null>((acc, po) => {
      const t = po.updatedAt || po.createdAt;
      if (!acc || (t && t > acc)) return t;
      return acc;
    }, null);
    return { totalCount, totalValue, delivered, lastActivity };
  }, [orders]);

  if (!open || !company) return null;

  const isSponsor = company.category === "SPONSOR";

  const addActivity = (entry: Omit<ActivityEntry, "id" | "at">) => {
    const next: ActivityEntry[] = [
      { id: `a-${Math.random().toString(36).slice(2, 8)}`, at: new Date().toISOString(), ...entry },
      ...activity,
    ];
    setActivity(next);
    lsSet(activityKey(company.id), next);
  };

  const saveNote = () => {
    if (!draftNote.trim()) return;
    const entry: NoteEntry = {
      id: `n-${Math.random().toString(36).slice(2, 8)}`,
      text: draftNote.trim(),
      at: new Date().toISOString(),
    };
    const next = [entry, ...notes];
    setNotes(next);
    lsSet(notesKey(company.id), next);
    addActivity({ kind: "note", text: `Note added: ${entry.text.slice(0, 60)}${entry.text.length > 60 ? "…" : ""}` });
    setDraftNote("");
    toast.success("Note saved");
  };

  const deleteNote = (id: string) => {
    const next = notes.filter((n) => n.id !== id);
    setNotes(next);
    lsSet(notesKey(company.id), next);
  };

  const setStatus = async (status: NonNullable<Company["status"]>) => {
    try {
      setUpdatingStatus(true);
      // Backend may not have an update endpoint for the demo companies feed,
      // so we degrade gracefully — local state + activity log update either way.
      await companiesApi.update?.(company.id, { status: status as any }).catch(() => null);
      addActivity({ kind: "status", text: `Status changed to ${status}` });
      onUpdated?.({ ...company, status });
      toast.success(`Status set to ${status}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Failed to update status");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const sendEmail = () => {
    if (!company.contact) return toast.error("No contact email on file");
    const subject = isSponsor
      ? `RE: ${company.name} × DVSK partnership`
      : `DVSK supply update — ${company.name}`;
    window.location.href = `mailto:${company.contact}?subject=${encodeURIComponent(subject)}`;
    addActivity({ kind: "message", text: `Composed email to ${company.contact}` });
  };

  const advancePO = async (po: ApiPurchaseOrder) => {
    const next: Record<ApiPurchaseOrder["status"], ApiPurchaseOrder["status"]> = {
      PROCESSING: "IN_TRANSIT",
      IN_TRANSIT: "CUSTOMS",
      CUSTOMS: "DELIVERED",
      DELIVERED: "DELIVERED",
      CANCELLED: "CANCELLED",
    };
    const target = next[po.status];
    if (target === po.status) return;
    try {
      const updated = await purchaseOrderService.updateStatus(po.id, target);
      if (updated) {
        setOrders((prev) => prev.map((p) => (p.id === po.id ? updated : p)));
        addActivity({ kind: "status", text: `PO ${po.orderNumber}: ${poStatusTone(po.status).l} → ${poStatusTone(target).l}` });
        toast.success(`Moved to ${poStatusTone(target).l}`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Failed to update PO");
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        key="bg"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/45 backdrop-blur-sm z-40"
      />
      <motion.div
        key="drawer"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", damping: 28, stiffness: 220 }}
        className="fixed top-0 right-0 bottom-0 w-full max-w-[640px] bg-[#0c0c0c] border-l border-white/10 shadow-2xl z-50 flex flex-col"
      >
        {/* ─── Header ─── */}
        <div className="p-6 border-b border-white/[0.06] bg-[#111] flex items-start justify-between shrink-0">
          <div className="flex items-start gap-4">
            <div className={`w-12 h-12 rounded-xl border flex items-center justify-center font-bold text-[20px] ${
              isSponsor
                ? "bg-blue-500/10 border-blue-500/20 text-blue-400"
                : "bg-orange-500/10 border-orange-500/20 text-orange-400"
            }`}>
              {company.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                {isSponsor ? <Handshake className="w-3.5 h-3.5 text-[#888]" /> : <Factory className="w-3.5 h-3.5 text-[#888]" />}
                <span className="text-[10px] uppercase tracking-[0.25em] text-[#888]">
                  {isSponsor ? "Sponsor / Collaborator" : "Manufacturer / Supplier"}
                </span>
              </div>
              <h2 className="text-[22px] font-bold text-white tracking-tight">{company.name}</h2>
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                {company.status && (
                  <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md border ${statusPill(company.status)}`}>
                    {company.status}
                  </span>
                )}
                {company.type && (
                  <span className="text-[11px] text-[#888] bg-[#1a1a1a] px-2 py-0.5 rounded-md border border-white/5">{company.type}</span>
                )}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-[#888] hover:text-white hover:bg-white/[0.05] rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ─── Quick contact row ─── */}
        <div className="grid grid-cols-2 gap-3 p-6 border-b border-white/[0.04] bg-[#0a0a0a] shrink-0">
          <div className="flex items-center gap-2 text-[12px] text-[#bbb] min-w-0">
            <Mail className="w-3.5 h-3.5 text-[#666] flex-shrink-0" />
            <span className="truncate">{company.contact || "No email"}</span>
          </div>
          <div className="flex items-center gap-2 text-[12px] text-[#bbb] min-w-0">
            <MapPin className="w-3.5 h-3.5 text-[#666] flex-shrink-0" />
            <span className="truncate">{company.location || "No location"}</span>
          </div>
        </div>

        {/* ─── Action bar ─── */}
        <div className="flex items-center gap-2 px-6 py-3 border-b border-white/[0.06] bg-[#0a0a0a] shrink-0 flex-wrap">
          <button
            onClick={sendEmail}
            className="px-3 py-2 rounded-lg text-[12px] font-medium bg-orange-500/10 text-orange-400 border border-orange-500/20 hover:bg-orange-500/20 transition-colors flex items-center gap-2"
          >
            <Mail className="w-3.5 h-3.5" /> Email
          </button>
          {!isSponsor && (
            <button
              onClick={() => navigate('/products/purchase-orders')}
              className="px-3 py-2 rounded-lg text-[12px] font-medium bg-white/[0.04] text-white border border-white/10 hover:bg-white/[0.08] transition-colors flex items-center gap-2"
            >
              <Plus className="w-3.5 h-3.5" /> Create PO
            </button>
          )}
          {company.status !== "Active" && (
            <button
              disabled={updatingStatus}
              onClick={() => setStatus("Active")}
              className="px-3 py-2 rounded-lg text-[12px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Mark active
            </button>
          )}
          {company.status === "Active" && (
            <button
              disabled={updatingStatus}
              onClick={() => setStatus("Reviewing")}
              className="px-3 py-2 rounded-lg text-[12px] font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20 hover:bg-blue-500/20 transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              Pause / review
            </button>
          )}
        </div>

        {/* ─── Tabs ─── */}
        <div className="flex items-center gap-1 px-6 pt-4 shrink-0 bg-[#0a0a0a]">
          {(
            [
              { key: "overview", label: "Overview", icon: Building2 },
              { key: "orders",   label: isSponsor ? "Campaigns" : "Purchase Orders", icon: Package },
              { key: "notes",    label: "Notes", icon: StickyNote },
              { key: "activity", label: "Activity", icon: Activity },
            ] as { key: TabKey; label: string; icon: any }[]
          ).map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`relative flex items-center gap-2 px-3.5 py-2.5 rounded-t-lg text-[12px] font-medium transition-colors ${
                  active ? "text-white bg-[#0c0c0c]" : "text-[#888] hover:text-white"
                }`}
              >
                <t.icon className="w-3.5 h-3.5" />
                {t.label}
                {active && (
                  <motion.div layoutId="company-tab-underline" className="absolute left-0 right-0 -bottom-px h-[2px] bg-orange-400" />
                )}
              </button>
            );
          })}
        </div>

        {/* ─── Body ─── */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 bg-[#0c0c0c]">
          {tab === "overview" && (
            <div className="grid grid-cols-2 gap-3">
              <KpiCard label={isSponsor ? "Campaigns" : "Purchase orders"} value={kpis.totalCount.toString()} tone="orange" />
              <KpiCard label={isSponsor ? "Budget committed" : "Total spend"} value={`₹${kpis.totalValue.toLocaleString()}`} tone="emerald" />
              <KpiCard label="Delivered" value={kpis.delivered.toString()} tone="blue" />
              <KpiCard
                label="Last activity"
                value={kpis.lastActivity ? new Date(kpis.lastActivity).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—"}
                tone="purple"
              />

              {company.budgetOrTerms && (
                <div className="col-span-2 bg-[#0e0e0e] border border-white/[0.06] rounded-xl p-4 mt-2">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-[#666] mb-1">{isSponsor ? "Proposed budget / brief" : "Supply terms"}</div>
                  <div className="text-[13px] text-white">{company.budgetOrTerms}</div>
                </div>
              )}
            </div>
          )}

          {tab === "orders" && (
            <div>
              {loadingOrders ? (
                <div className="flex items-center justify-center py-10"><Loader2 className="w-5 h-5 text-orange-400 animate-spin" /></div>
              ) : orders.length === 0 ? (
                <div className="bg-[#0e0e0e] border border-white/[0.06] rounded-xl p-8 text-center">
                  <Package className="w-7 h-7 text-[#666] mx-auto mb-2" />
                  <p className="text-[14px] text-white font-medium mb-1">
                    {isSponsor ? "No campaigns yet" : "No purchase orders yet"}
                  </p>
                  <p className="text-[12px] text-[#666] mb-4">
                    {isSponsor
                      ? "When you brief a campaign with this sponsor, it'll show up here."
                      : "Create the first PO with this supplier to start tracking orders."}
                  </p>
                  {!isSponsor && (
                    <button
                      onClick={() => navigate('/products/purchase-orders')}
                      className="bg-orange-600 hover:bg-orange-500 text-white px-3.5 py-2 rounded-lg text-[12px] font-medium inline-flex items-center gap-2"
                    >
                      <Plus className="w-3.5 h-3.5" /> Create PO
                    </button>
                  )}
                </div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {orders.map((po) => {
                    const tone = poStatusTone(po.status);
                    return (
                      <li key={po.id} className="bg-[#0e0e0e] border border-white/[0.06] rounded-xl p-4">
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-[13px] font-semibold text-white">{po.orderNumber}</span>
                              <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-[0.15em] border ${tone.b} ${tone.c} ${tone.o}`}>
                                {tone.l}
                              </span>
                            </div>
                            <p className="text-[12px] text-[#888] truncate">{po.itemsLabel}</p>
                            <p className="text-[11px] text-[#666] mt-1">
                              {po.city}, {po.country} · ₹{Number(po.amount).toLocaleString()}
                              {po.eta && ` · ETA ${new Date(po.eta).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}
                            </p>
                          </div>
                          <button
                            onClick={() => navigate('/products/purchase-orders')}
                            className="text-[#666] hover:text-white p-1 rounded"
                            title="Open in Purchase Orders"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {po.status !== "DELIVERED" && po.status !== "CANCELLED" && (
                          <div className="flex items-center gap-2 pt-2 border-t border-white/[0.04]">
                            <button
                              onClick={() => advancePO(po)}
                              className="text-[10px] uppercase tracking-[0.15em] text-emerald-400 hover:text-emerald-300 flex items-center gap-1.5"
                            >
                              <Truck className="w-3 h-3" /> Advance status
                            </button>
                            {po.trackingNumber && (
                              <span className="text-[10px] text-[#666] ml-auto font-mono">{po.trackingNumber}</span>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {tab === "notes" && (
            <div>
              <div className="bg-[#0e0e0e] border border-white/[0.06] rounded-xl p-4 mb-4">
                <textarea
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder={isSponsor
                    ? "e.g. They want a 3-piece capsule for monsoon drop — confirm by Friday."
                    : "e.g. Negotiated 12% bulk discount for orders > 500 units."}
                  rows={3}
                  className="w-full bg-transparent text-[13px] text-white placeholder:text-[#555] outline-none resize-none"
                />
                <div className="flex items-center justify-between pt-2 mt-1 border-t border-white/[0.04]">
                  <span className="text-[10px] text-[#666] tracking-[0.15em] uppercase">Private to admin</span>
                  <button
                    onClick={saveNote}
                    disabled={!draftNote.trim()}
                    className="px-3 py-1.5 rounded-md text-[11px] font-medium bg-orange-500/15 text-orange-400 hover:bg-orange-500/25 border border-orange-500/20 disabled:opacity-40 flex items-center gap-1.5"
                  >
                    <Save className="w-3 h-3" /> Save note
                  </button>
                </div>
              </div>

              {notes.length === 0 ? (
                <p className="text-[12px] text-[#666] text-center py-6">No notes yet. Anything you write here is saved on this device.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {notes.map((n) => (
                    <li key={n.id} className="bg-[#0e0e0e] border border-white/[0.06] rounded-xl p-3 group">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[13px] text-white whitespace-pre-wrap flex-1">{n.text}</p>
                        <button
                          onClick={() => deleteNote(n.id)}
                          className="text-[#555] hover:text-red-300 opacity-0 group-hover:opacity-100 transition-opacity"
                          title="Delete note"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[10px] text-[#555] mt-1 tracking-[0.1em]">
                        {new Date(n.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === "activity" && (
            <div>
              {activity.length === 0 ? (
                <p className="text-[12px] text-[#666] text-center py-6">No activity yet. Actions you take in this drawer will appear here.</p>
              ) : (
                <ul className="relative flex flex-col gap-3 pl-5 border-l border-white/[0.06]">
                  {activity.map((ev) => (
                    <li key={ev.id} className="relative">
                      <span className={`absolute -left-[26px] top-1.5 w-2 h-2 rounded-full ring-4 ring-[#0c0c0c] ${
                        ev.kind === "status" ? "bg-blue-400" :
                        ev.kind === "note" ? "bg-orange-400" :
                        ev.kind === "po" ? "bg-emerald-400" :
                        "bg-purple-400"
                      }`} />
                      <p className="text-[13px] text-white">{ev.text}</p>
                      <p className="text-[10px] text-[#555] tracking-[0.1em] mt-0.5">
                        {new Date(ev.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

function KpiCard({ label, value, tone }: { label: string; value: string; tone: "orange" | "emerald" | "blue" | "purple" }) {
  const cls: Record<typeof tone, string> = {
    orange:  "bg-orange-500/[0.04]  border-orange-500/15  text-orange-400",
    emerald: "bg-emerald-500/[0.04] border-emerald-500/15 text-emerald-400",
    blue:    "bg-blue-500/[0.04]    border-blue-500/15    text-blue-400",
    purple:  "bg-purple-500/[0.04]  border-purple-500/15  text-purple-400",
  };
  return (
    <div className={`rounded-xl border p-4 ${cls[tone]}`}>
      <div className="text-[10px] uppercase tracking-[0.2em] opacity-75 mb-1.5">{label}</div>
      <div className="text-[18px] font-bold text-white">{value}</div>
    </div>
  );
}
