import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Building2,
  Handshake,
  Factory,
  Video, // Changed from Instagram to Video
  Plus,
  Search,
  Play,
  Heart,
  MessageCircle,
  ExternalLink,
  X,
  Mail,
  TrendingUp,
  MapPin,
  ArrowRight,
  Sparkles,
  Activity,
  Package,
  Truck,
  CheckCircle2,
  ArrowUpRight
} from 'lucide-react';
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from 'framer-motion';
import toast from 'react-hot-toast';
import { companiesApi } from '../api/marketingService';
import { useAdminDataRefresh } from '../lib/useAdminDataRefresh';
import CompanyDetailDrawer from '../components/CompanyDetailDrawer';
import { purchaseOrderService, type ApiPurchaseOrder } from '../api/purchaseOrderService';

// ── Types & Demo Data ──
type TabType = 'sponsors' | 'suppliers' | 'reels';

interface Company {
  id: string;
  name: string;
  type: string;
  status: 'Pending' | 'Active' | 'Reviewing';
  contact: string;
  budgetOrTerms: string;
  location: string;
}

interface Reel {
  id: string;
  creator: string;
  handle: string;
  views: string;
  likes: string;
  comments: string;
  productFeatured: string;
  status: 'Live' | 'Awaiting Approval';
  gradient: string;
}

export default function Companies() {
  const [liveData, setLiveData] = useState<any[]>([]);
  const [allPurchaseOrders, setAllPurchaseOrders] = useState<ApiPurchaseOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Pending' | 'Reviewing'>('All');

  // State
  const [activeTab, setActiveTab] = useState<TabType>('suppliers');

  const refresh = async (tab?: TabType) => {
    try {
      const cat = tab === 'sponsors' ? 'SPONSOR' : tab === 'suppliers' ? 'SUPPLIER' : undefined;
      const list = await companiesApi.list(cat);
      setLiveData(list);
    } catch (err) {
      console.error('[Companies] failed to load', err);
    }
  };

  useEffect(() => {
    refresh(activeTab);
  }, [activeTab]);

  // Fetch purchase orders once so we can show per-supplier stats on each
  // card (orders count + total value), plus aggregate KPIs at the top.
  useEffect(() => {
    (async () => {
      try {
        const list = await purchaseOrderService.list();
        setAllPurchaseOrders(list);
      } catch (err) {
        console.warn('[Companies] PO fetch failed:', err);
      }
    })();
  }, []);

  useAdminDataRefresh('companies', () => refresh(activeTab));
  const [searchQuery, setSearchQuery] = useState('');
  
  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addType, setAddType] = useState<'Supplier' | 'Sponsor'>('Supplier');
  
  const [viewingReel, setViewingReel] = useState<Reel | null>(null);
  const [viewingProposal, setViewingProposal] = useState<Company | null>(null);

  // New Company Form State
  const [newCompany, setNewCompany] = useState({ name: '', type: '', email: '' });

  const handleAddCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.name || !newCompany.email) return toast.error("Please fill in required fields.");
    try {
      await companiesApi.create({
        name: newCompany.name,
        type: newCompany.type || addType,
        category: addType === 'Sponsor' ? 'SPONSOR' : 'SUPPLIER',
        contact: newCompany.email,
        status: 'Pending',
      });
      await refresh(activeTab);
      setIsAddModalOpen(false);
      toast.success(`Successfully added ${newCompany.name} to ${addType}s!`);
      setNewCompany({ name: '', type: '', email: '' });
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to add partner');
    }
  };

  const handleAcceptProposal = () => {
    toast.success(`Proposal from ${viewingProposal?.name} accepted! An email has been sent.`);
    setViewingProposal(null);
  };

  // ─── Aggregate KPIs ────────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const totalPartners = liveData.length;
    const activePartners = liveData.filter((c: any) => c.status === 'Active').length;
    const inFlight = allPurchaseOrders.filter(
      (po) => po.status === 'IN_TRANSIT' || po.status === 'PROCESSING' || po.status === 'CUSTOMS'
    ).length;
    const totalSpend = allPurchaseOrders.reduce((s, po) => s + Number(po.amount || 0), 0);
    return { totalPartners, activePartners, inFlight, totalSpend };
  }, [liveData, allPurchaseOrders]);

  // Build a per-company stats map from POs so each card can show real numbers.
  const statsByCompany = useMemo(() => {
    const m = new Map<string, { orders: number; spend: number; lastAt: string | null }>();
    for (const po of allPurchaseOrders) {
      const key = (po.supplier || '').toLowerCase().trim();
      if (!key) continue;
      const cur = m.get(key) || { orders: 0, spend: 0, lastAt: null as string | null };
      cur.orders += 1;
      cur.spend += Number(po.amount || 0);
      const t = po.updatedAt || po.createdAt;
      if (t && (!cur.lastAt || t > cur.lastAt)) cur.lastAt = t;
      m.set(key, cur);
    }
    return m;
  }, [allPurchaseOrders]);

  const statsFor = (name?: string) =>
    statsByCompany.get((name || '').toLowerCase().trim()) || { orders: 0, spend: 0, lastAt: null as string | null };

  const filteredCompanies = useMemo(() => {
    return (Array.isArray(liveData) ? liveData : [])
      .filter((c: any) => statusFilter === 'All' || c?.status === statusFilter)
      .filter((c: any) => c?.name?.toLowerCase?.()?.includes(searchQuery.toLowerCase()));
  }, [liveData, statusFilter, searchQuery]);

  return (
    <div className="min-h-full font-sans text-[#ececec] p-6 lg:p-8 max-w-[1400px] mx-auto flex flex-col h-[calc(100vh-60px)] relative overflow-hidden">

      {/* ─── HERO HEADER ────────────────────────────────────────────────
          Editorial title + KPI strip. Italic serif up top, tracked-caps
          eyebrow, ambient orange glow under the icon block. */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-6 shrink-0"
      >
        <div className="flex items-center gap-4">
          <div className="relative">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500/20 via-red-500/15 to-amber-500/10 border border-orange-500/30 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-orange-300" />
            </div>
            <div className="absolute -inset-2 -z-10 bg-orange-500/15 blur-2xl rounded-full" />
          </div>
          <div>
            <p className="text-[10px] tracking-[0.4em] uppercase text-orange-300/70 mb-1">The Network</p>
            <h1
              className="text-white"
              style={{ fontFamily: "'Cormorant Garamond', serif", fontStyle: "italic", fontSize: "32px", fontWeight: 300, lineHeight: 1 }}
            >
              Partners &amp; Suppliers
            </h1>
            <p className="text-[12px] text-[#888] mt-2 tracking-wide">The brands, factories, and creators behind every drop.</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden md:flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/[0.06] border border-emerald-500/15">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
            <span className="text-[11px] text-emerald-300 tracking-wider uppercase">Live</span>
          </div>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="group relative bg-gradient-to-br from-orange-500 to-amber-600 hover:from-orange-400 hover:to-amber-500 text-white px-4 py-2.5 rounded-xl text-[13px] font-bold transition-all shadow-[0_8px_25px_-8px_rgba(249,115,22,0.5)] flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> Add partner
          </button>
        </div>
      </motion.div>

      {/* ─── KPI STRIP ─── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6 shrink-0">
        <KpiTile
          icon={<Building2 className="w-3.5 h-3.5" />}
          label="Total partners"
          value={kpis.totalPartners}
          tone="orange"
          delay={0}
        />
        <KpiTile
          icon={<CheckCircle2 className="w-3.5 h-3.5" />}
          label="Active"
          value={kpis.activePartners}
          tone="emerald"
          delay={0.05}
        />
        <KpiTile
          icon={<Truck className="w-3.5 h-3.5" />}
          label="POs in flight"
          value={kpis.inFlight}
          tone="blue"
          delay={0.1}
        />
        <KpiTile
          icon={<TrendingUp className="w-3.5 h-3.5" />}
          label="Spend (lifetime)"
          value={kpis.totalSpend}
          tone="purple"
          format="currency"
          delay={0.15}
        />
      </div>

      {/* ─── TABS + FILTERS ─── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5 shrink-0">
        <div className="flex items-center gap-1 bg-[#0e0e0e] border border-white/[0.06] p-1 rounded-xl w-fit">
          {[
            { id: 'suppliers' as TabType, label: 'Suppliers', icon: Factory, tint: '#fb923c' },
            { id: 'sponsors'  as TabType, label: 'Sponsors',  icon: Handshake, tint: '#60a5fa' },
            { id: 'reels'     as TabType, label: 'UGC & Reels', icon: Video, tint: '#a78bfa' },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-2 px-4 py-2 rounded-lg text-[12.5px] font-medium transition-colors z-10 ${
                  active ? 'text-white' : 'text-[#888] hover:text-white'
                }`}
              >
                <tab.icon className="w-3.5 h-3.5" /> {tab.label}
                {active && (
                  <motion.div
                    layoutId="activeTab"
                    className="absolute inset-0 rounded-lg -z-10"
                    style={{ background: `${tab.tint}1A`, border: `1px solid ${tab.tint}33` }}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {(activeTab === 'suppliers' || activeTab === 'sponsors') && (
          <div className="flex items-center gap-2 flex-wrap">
            {(['All', 'Active', 'Pending', 'Reviewing'] as const).map((f) => {
              const active = statusFilter === f;
              return (
                <button
                  key={f}
                  onClick={() => setStatusFilter(f)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-medium tracking-wider uppercase transition-all border ${
                    active
                      ? 'bg-white text-black border-white shadow-[0_0_18px_-4px_rgba(255,255,255,0.4)]'
                      : 'bg-transparent text-[#888] border-white/10 hover:text-white hover:border-white/25'
                  }`}
                >
                  {f}
                </button>
              );
            })}
            <div className="relative ml-2">
              <Search className="w-3.5 h-3.5 text-[#555] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by name…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-[#0e0e0e] border border-white/[0.06] text-white text-[12px] rounded-full pl-9 pr-4 py-1.5 w-[220px] outline-none focus:border-orange-500/40 transition-colors"
              />
            </div>
          </div>
        )}
      </div>

      {/* ─── TAB CONTENT: SUPPLIERS / SPONSORS GRID ─── */}
      {(activeTab === 'sponsors' || activeTab === 'suppliers') && (
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-y-auto custom-scrollbar flex-1"
        >
          {filteredCompanies.length === 0 ? (
            <EmptyPartners
              isSponsor={activeTab === 'sponsors'}
              onAdd={() => setIsAddModalOpen(true)}
              filtered={!!searchQuery || statusFilter !== 'All'}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pr-1 pb-6">
              {filteredCompanies.map((company: any, idx: number) => (
                <PartnerCard
                  key={company.id}
                  company={company}
                  index={idx}
                  isSponsor={activeTab === 'sponsors'}
                  stats={statsFor(company.name)}
                  onClick={() => setViewingProposal({ ...company, category: activeTab === 'sponsors' ? 'SPONSOR' : 'SUPPLIER' })}
                />
              ))}
            </div>
          )}
        </motion.div>
      )}

      {/* ── TAB CONTENT: CREATOR REELS ── */}
      {activeTab === 'reels' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex-1 flex flex-col min-h-0">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-10 text-center text-[#888] text-[14px]">
            No creator reels yet. UGC tracking is not connected to your storefront.
          </div>
          <div className="hidden">
            {[].map((reel: any) => (
              <div key={reel.id} className="relative group rounded-3xl overflow-hidden bg-[#111] border border-white/10 aspect-[9/16] shadow-xl cursor-pointer" onClick={() => setViewingReel(reel)}>
                <div className={`absolute inset-0 bg-gradient-to-br ${reel.gradient} opacity-80 group-hover:scale-105 transition-transform duration-700`} />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-10">
                  <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30">
                    <Play className="w-6 h-6 text-white ml-1" fill="white" />
                  </div>
                </div>

                <div className="absolute top-4 left-4 right-4 flex justify-between z-10">
                  <div className="bg-black/50 backdrop-blur-md border border-white/10 px-3 py-1.5 rounded-full flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-pink-400" /> {/* Changed icon here too */}
                    <span className="text-[11px] font-bold text-white uppercase tracking-wider">Reel</span>
                  </div>
                  {reel.status === 'Live' ? (
                    <div className="bg-emerald-500/20 backdrop-blur-md border border-emerald-500/30 px-3 py-1.5 rounded-full flex items-center gap-1.5">
                      <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
                      <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Live</span>
                    </div>
                  ) : (
                    <div className="bg-yellow-500/20 backdrop-blur-md border border-yellow-500/30 px-3 py-1.5 rounded-full">
                      <span className="text-[11px] font-bold text-yellow-400 uppercase tracking-wider">Pending</span>
                    </div>
                  )}
                </div>

                <div className="absolute bottom-0 left-0 right-0 p-5 z-10">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-full bg-white border-2 border-white/20 overflow-hidden flex items-center justify-center text-black font-bold text-[14px]">
                      {reel.creator.charAt(0)}
                    </div>
                    <div>
                      <div className="text-[14px] font-bold text-white leading-tight">{reel.creator}</div>
                      <div className="text-[12px] text-white/70">{reel.handle}</div>
                    </div>
                  </div>
                  <div className="bg-black/40 backdrop-blur-md border border-white/10 rounded-xl p-3">
                    <div className="text-[10px] text-white/50 uppercase font-bold tracking-wider mb-1">Product Tagged</div>
                    <div className="text-[13px] font-semibold text-white truncate">{reel.productFeatured}</div>
                  </div>
                  <div className="flex items-center gap-4 mt-4">
                    <div className="flex items-center gap-1.5 text-white"><Play className="w-4 h-4" /> <span className="text-[12px] font-bold">{reel.views}</span></div>
                    <div className="flex items-center gap-1.5 text-white"><Heart className="w-4 h-4" fill="currentColor" /> <span className="text-[12px] font-bold">{reel.likes}</span></div>
                    <div className="flex items-center gap-1.5 text-white"><MessageCircle className="w-4 h-4" fill="currentColor" /> <span className="text-[12px] font-bold">{reel.comments}</span></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* ── MODAL: ADD COMPANY / PARTNER ── */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-[#111111] border border-white/10 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between p-6 border-b border-white/10 bg-[#161616]">
                <h2 className="text-[18px] font-bold text-white flex items-center gap-2"><Building2 className="w-5 h-5 text-orange-400" /> Add New Partner</h2>
                <button onClick={() => setIsAddModalOpen(false)} className="text-[#888] hover:text-white transition-colors"><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleAddCompany} className="p-6 space-y-6">
                
                <div>
                  <label className="block text-[12px] font-bold text-[#888] mb-2 uppercase tracking-wider">Partner Category</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button type="button" onClick={() => setAddType('Supplier')} className={`py-3 rounded-xl text-[14px] font-bold border transition-all flex items-center justify-center gap-2 ${addType === 'Supplier' ? 'bg-orange-500/20 border-orange-500 text-orange-400' : 'bg-[#1a1a1a] border-white/10 text-[#888] hover:text-white'}`}>
                      <Factory className="w-4 h-4"/> Manufacturer / Logistics
                    </button>
                    <button type="button" onClick={() => setAddType('Sponsor')} className={`py-3 rounded-xl text-[14px] font-bold border transition-all flex items-center justify-center gap-2 ${addType === 'Sponsor' ? 'bg-orange-500/20 border-orange-500 text-orange-400' : 'bg-[#1a1a1a] border-white/10 text-[#888] hover:text-white'}`}>
                      <Handshake className="w-4 h-4"/> Sponsor / Collaborator
                    </button>
                  </div>
                </div>

                <div className="h-[1px] w-full bg-white/10" />

                <div className="space-y-4">
                  <div>
                    <label className="block text-[12px] font-bold text-[#888] mb-1.5 uppercase tracking-wider">Company Name *</label>
                    <input type="text" required value={newCompany.name} onChange={e => setNewCompany({...newCompany, name: e.target.value})} className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-3 text-[14px] text-white outline-none focus:border-orange-500/50" placeholder="e.g. Apex Textiles" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#888] mb-1.5 uppercase tracking-wider">Contact Email *</label>
                    <input type="email" required value={newCompany.email} onChange={e => setNewCompany({...newCompany, email: e.target.value})} className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-3 text-[14px] text-white outline-none focus:border-orange-500/50" placeholder="hello@company.com" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#888] mb-1.5 uppercase tracking-wider">Specialty / Role</label>
                    <input type="text" value={newCompany.type} onChange={e => setNewCompany({...newCompany, type: e.target.value})} className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-3 text-[14px] text-white outline-none focus:border-orange-500/50" placeholder="e.g. Fabric Supplier" />
                  </div>
                </div>
                
                <div className="pt-2 flex justify-end gap-3 border-t border-white/10 mt-6">
                  <button type="button" onClick={() => setIsAddModalOpen(false)} className="px-4 py-2.5 rounded-xl text-[13px] font-bold text-[#888] hover:text-white hover:bg-white/5">Cancel</button>
                  <button type="submit" className="bg-orange-600 hover:bg-orange-500 text-white px-6 py-2.5 rounded-xl text-[13px] font-bold shadow-[0_0_15px_rgba(249,115,22,0.25)] flex items-center gap-2">
                    Create Profile
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── COMPANY DETAIL DRAWER (replaces the old read-only modal).
            Lets the admin actually operate: view linked POs, advance their
            status, log internal notes, email the partner, change company
            status — all in one slide-over. */}
      <CompanyDetailDrawer
        company={viewingProposal as any}
        onClose={() => setViewingProposal(null)}
        onUpdated={(c) => {
          setLiveData((prev) =>
            prev.map((row: any) => (row.id === (c as any).id ? { ...row, status: (c as any).status } : row))
          );
        }}
      />

      {/* ── MODAL: VIEW REEL PLAYER ── */}
      <AnimatePresence>
        {viewingReel && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
            <button onClick={() => setViewingReel(null)} className="absolute top-6 right-6 text-white bg-white/10 hover:bg-white/20 rounded-full p-2 transition-colors"><X className="w-6 h-6" /></button>
            <motion.div initial={{ opacity: 0, y: 50, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 50, scale: 0.9 }} className="flex gap-6 items-center flex-col md:flex-row">
              
              <div className="w-[340px] h-[680px] bg-black border-[6px] border-[#222] rounded-[40px] shadow-2xl relative overflow-hidden flex flex-col justify-end p-6 shrink-0">
                <div className={`absolute inset-0 bg-gradient-to-br ${viewingReel.gradient} opacity-90 animate-pulse`} />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
                <div className="absolute top-0 inset-x-0 h-10 bg-black/20 flex justify-center"><div className="w-32 h-6 bg-[#222] rounded-b-3xl" /></div>
                
                <div className="relative z-10 mb-4">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center font-bold text-[18px]">{viewingReel.creator.charAt(0)}</div>
                    <div>
                      <div className="text-[16px] font-bold text-white">{viewingReel.creator}</div>
                      <div className="text-[13px] text-white/80">{viewingReel.handle}</div>
                    </div>
                    <button className="ml-auto bg-white/20 backdrop-blur-md text-white text-[12px] font-bold px-4 py-1.5 rounded-full">Follow</button>
                  </div>
                  <p className="text-[14px] text-white mb-4">Obsessed with the fit of this @dvsk.official drop! 🔥 Use code JORDAN10. #streetwear #fashion</p>
                </div>
              </div>

              <div className="w-[300px] flex flex-col gap-4">
                <div className="bg-[#111] border border-white/10 rounded-3xl p-6 shadow-xl">
                  <h3 className="text-[16px] font-bold text-white mb-6 flex items-center gap-2"><TrendingUp className="w-5 h-5 text-pink-500" /> Reel Analytics</h3>
                  <div className="space-y-4">
                    <div>
                      <div className="text-[11px] text-[#888] font-bold uppercase tracking-wider mb-1">Total Views</div>
                      <div className="text-[24px] font-bold text-white">{viewingReel.views}</div>
                    </div>
                    <div className="h-[1px] bg-white/10" />
                    <div>
                      <div className="text-[11px] text-[#888] font-bold uppercase tracking-wider mb-1">Engagement</div>
                      <div className="flex gap-4">
                        <div className="flex items-center gap-1.5 text-[15px] font-bold text-white"><Heart className="w-4 h-4 text-pink-500" fill="currentColor" /> {viewingReel.likes}</div>
                        <div className="flex items-center gap-1.5 text-[15px] font-bold text-white"><MessageCircle className="w-4 h-4 text-blue-500" fill="currentColor" /> {viewingReel.comments}</div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-[#111] border border-white/10 rounded-3xl p-6 shadow-xl">
                   <div className="text-[11px] text-[#888] font-bold uppercase tracking-wider mb-3">Product Tagged</div>
                   <div className="flex items-center gap-3 bg-white/5 border border-white/10 p-3 rounded-xl mb-4">
                     <div className="w-10 h-10 bg-[#222] rounded-lg flex items-center justify-center"><ExternalLink className="w-4 h-4 text-[#666]" /></div>
                     <div className="flex-1 min-w-0">
                       <div className="text-[13px] font-bold text-white truncate">{viewingReel.productFeatured}</div>
                       <div className="text-[11px] text-emerald-400">In Stock</div>
                     </div>
                   </div>
                   <button onClick={() => { toast.success("Message sent to creator!"); setViewingReel(null); }} className="w-full bg-pink-600 hover:bg-pink-500 text-white text-[13px] font-bold py-3 rounded-xl transition-colors shadow-[0_0_15px_rgba(219,39,119,0.2)]">
                     DM Creator
                   </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 10px; }
      `}} />
    </div>
  );
}

// ─── Animated counter that springs from 0 to the target on mount ─────────
function AnimatedNumber({ value, format }: { value: number; format?: 'currency' | 'plain' }) {
  const mv = useMotionValue(0);
  const spring = useSpring(mv, { stiffness: 90, damping: 18, mass: 0.6 });
  const display = useTransform(spring, (v) =>
    format === 'currency'
      ? `₹${Math.round(v).toLocaleString('en-IN')}`
      : Math.round(v).toLocaleString('en-IN')
  );
  useEffect(() => {
    mv.set(value);
  }, [value, mv]);
  return <motion.span>{display}</motion.span>;
}

// ─── KPI tile ────────────────────────────────────────────────────────────
function KpiTile({
  icon, label, value, tone, format, delay = 0,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone: 'orange' | 'emerald' | 'blue' | 'purple';
  format?: 'currency' | 'plain';
  delay?: number;
}) {
  const map: Record<typeof tone, { ring: string; bg: string; text: string }> = {
    orange:  { ring: 'border-orange-500/15',  bg: 'bg-orange-500/[0.04]',  text: 'text-orange-300' },
    emerald: { ring: 'border-emerald-500/15', bg: 'bg-emerald-500/[0.04]', text: 'text-emerald-300' },
    blue:    { ring: 'border-blue-500/15',    bg: 'bg-blue-500/[0.04]',    text: 'text-blue-300' },
    purple:  { ring: 'border-purple-500/15',  bg: 'bg-purple-500/[0.04]',  text: 'text-purple-300' },
  };
  const cls = map[tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}
      className={`rounded-2xl border ${cls.ring} ${cls.bg} p-4 relative overflow-hidden`}
    >
      <div className={`absolute -right-6 -top-6 w-24 h-24 rounded-full blur-2xl ${cls.bg}`} />
      <div className={`flex items-center gap-2 ${cls.text} mb-2`}>
        {icon}
        <span className="text-[10px] tracking-[0.22em] uppercase">{label}</span>
      </div>
      <div className="text-[26px] font-bold text-white tracking-tight">
        <AnimatedNumber value={value} format={format} />
      </div>
    </motion.div>
  );
}

// ─── Partner card — premium card with cursor spotlight + live stats ──────
function PartnerCard({
  company,
  index,
  isSponsor,
  stats,
  onClick,
}: {
  company: any;
  index: number;
  isSponsor: boolean;
  stats: { orders: number; spend: number; lastAt: string | null };
  onClick: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);

  const tone = isSponsor
    ? { ring: 'border-blue-500/15',    bg: 'bg-blue-500/[0.03]',    avatar: 'from-blue-500/25 to-indigo-500/15 border-blue-500/30 text-blue-300', glow: 'rgba(96,165,250,0.18)' }
    : { ring: 'border-orange-500/15',  bg: 'bg-orange-500/[0.03]',  avatar: 'from-orange-500/25 to-amber-500/15 border-orange-500/30 text-orange-300', glow: 'rgba(251,146,60,0.18)' };

  const statusBadge =
    company.status === 'Active'    ? { c: 'text-emerald-300', b: 'bg-emerald-500/10', o: 'border-emerald-500/20', dot: '#34d399' } :
    company.status === 'Reviewing' ? { c: 'text-blue-300',    b: 'bg-blue-500/10',    o: 'border-blue-500/20',    dot: '#60a5fa' } :
                                     { c: 'text-amber-300',   b: 'bg-amber-500/10',   o: 'border-amber-500/20',   dot: '#fbbf24' };

  // Cursor spotlight — tracks mouse, writes to CSS vars on the card.
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--cx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--cy', `${e.clientY - r.top}px`);
  };

  const fmtLast = (iso: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    const diff = Date.now() - d.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    if (days < 1) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 30) return `${days}d ago`;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  return (
    <motion.div
      ref={cardRef}
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.04, ease: [0.16, 1, 0.3, 1] }}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      className={`partner-card relative rounded-2xl border ${tone.ring} ${tone.bg} p-5 cursor-pointer overflow-hidden group transition-all duration-500 hover:-translate-y-1`}
      style={{
        // exposing tone glow so the ::after spotlight CSS uses it.
        ['--card-glow' as any]: tone.glow,
      }}
    >
      {/* Cursor spotlight */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-500 opacity-0 group-hover:opacity-100"
        style={{
          background: 'radial-gradient(280px circle at var(--cx, 50%) var(--cy, 50%), var(--card-glow), transparent 65%)',
        }}
      />

      {/* Top row — avatar + name + status */}
      <div className="relative flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${tone.avatar} border flex items-center justify-center font-bold text-[16px] flex-shrink-0`}>
            {(company.name || '?').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-white truncate">{company.name}</h3>
            {company.type && (
              <span className="text-[10px] text-[#888] tracking-wide uppercase">{company.type}</span>
            )}
          </div>
        </div>

        <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[9px] font-bold uppercase tracking-[0.18em] border ${statusBadge.b} ${statusBadge.c} ${statusBadge.o} flex-shrink-0`}>
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              background: statusBadge.dot,
              boxShadow: company.status === 'Active' ? `0 0 8px ${statusBadge.dot}` : 'none',
            }}
          />
          {company.status}
        </div>
      </div>

      {/* Meta lines */}
      <div className="relative space-y-1.5 mb-4">
        <div className="flex items-center gap-2 text-[11.5px] text-[#888]">
          <Mail className="w-3 h-3 text-[#555] flex-shrink-0" />
          <span className="truncate">{company.contact || 'No email on file'}</span>
        </div>
        <div className="flex items-center gap-2 text-[11.5px] text-[#888]">
          <MapPin className="w-3 h-3 text-[#555] flex-shrink-0" />
          <span className="truncate">{company.location || '—'}</span>
        </div>
        {company.budgetOrTerms && (
          <div className="flex items-start gap-2 text-[11.5px] text-[#bbb] pt-1">
            <TrendingUp className="w-3 h-3 text-[#555] flex-shrink-0 mt-0.5" />
            <span className="line-clamp-1">
              <span className="text-[#666] mr-1">{isSponsor ? 'Offer:' : 'Terms:'}</span>
              {company.budgetOrTerms}
            </span>
          </div>
        )}
      </div>

      {/* Stats row — real PO data for suppliers */}
      {!isSponsor && (
        <div className="relative grid grid-cols-3 gap-2 mb-4 pt-3 border-t border-white/[0.06]">
          <Stat icon={<Package className="w-3 h-3" />} label="POs"    value={stats.orders.toString()} />
          <Stat icon={<TrendingUp className="w-3 h-3" />} label="Spend"  value={stats.spend > 0 ? `₹${(stats.spend / 1000).toFixed(1)}k` : '₹0'} />
          <Stat icon={<Activity className="w-3 h-3" />} label="Last"   value={fmtLast(stats.lastAt)} />
        </div>
      )}

      {/* Open drawer CTA */}
      <button
        onClick={(e) => { e.stopPropagation(); onClick(); }}
        className="relative w-full bg-[#0e0e0e] border border-white/[0.08] text-white text-[12px] font-medium py-2.5 rounded-xl hover:bg-white/[0.04] hover:border-white/[0.18] transition-colors flex items-center justify-center gap-2 group/cta"
      >
        {isSponsor ? 'Review proposal' : 'Open operations'}
        <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover/cta:translate-x-0.5 group-hover/cta:-translate-y-0.5" />
      </button>
    </motion.div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-1 text-[#555]">
        {icon}
        <span className="text-[9px] tracking-[0.18em] uppercase">{label}</span>
      </div>
      <span className="text-[12px] text-white font-medium truncate" title={value}>{value}</span>
    </div>
  );
}

// ─── Empty state ─────────────────────────────────────────────────────────
function EmptyPartners({ isSponsor, onAdd, filtered }: { isSponsor: boolean; onAdd: () => void; filtered: boolean }) {
  return (
    <div className="bg-[#0e0e0e] border border-white/[0.06] rounded-2xl p-12 text-center mt-2">
      <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-orange-500/15 to-amber-500/10 border border-orange-500/20 flex items-center justify-center">
        <Sparkles className="w-5 h-5 text-orange-300" />
      </div>
      <h3 className="text-[15px] font-semibold text-white mb-1.5">
        {filtered
          ? 'No partners match this view'
          : isSponsor
            ? 'No sponsor proposals yet'
            : 'Build your supplier network'}
      </h3>
      <p className="text-[12px] text-[#666] mb-5 max-w-md mx-auto">
        {filtered
          ? 'Loosen the filters or clear the search to see more partners.'
          : isSponsor
            ? 'When a brand or creator pitches a partnership, it lands here.'
            : 'Add your fabric mill, packaging house, screen printer, or 3PL — start tracking POs.'}
      </p>
      {!filtered && (
        <button
          onClick={onAdd}
          className="bg-orange-600 hover:bg-orange-500 text-white px-4 py-2 rounded-lg text-[12px] font-semibold inline-flex items-center gap-2 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" /> Add first {isSponsor ? 'sponsor' : 'supplier'}
        </button>
      )}
    </div>
  );
}