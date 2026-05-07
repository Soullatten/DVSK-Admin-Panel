import React, { useState, useEffect, useRef } from "react";
import {
  Users,
  Activity,
  Globe,
  ShoppingBag,
  Search,
  Eye,
  Clock,
  MapPin,
  UserCircle,
  Mail,
  Phone,
  ChevronRight,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { Socket } from "socket.io-client";
import { useMainWebsite } from "../hooks/useMainWebsite";
import { connectLiveFeed } from "../lib/liveSocket";
import CustomerDetailDrawer from "../components/CustomerDetailDrawer";

// ── Types ──
interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;            // backend already sends this — UI was dropping it
  orders_count: number;
  total_spent: number;
  isOnline: boolean;
  lastLogin: string;
  createdAt?: string;       // joined date (ISO) — used for "Joined" column
  avatarColor: string;
}

interface LiveSession {
  id: string;
  isGuest: boolean;
  customerName?: string;
  location: string;
  currentPage: string;
  timeActive: string;
}

export default function Customers() {
  const { data: liveData, loading, error, viewOnMainWebsite } = useMainWebsite<any>("/customers");

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [liveCount, setLiveCount] = useState(0);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const sessionMapRef = useRef<Map<string, { ip: string; path: string; joinedAt: number }>>(new Map());

  // Format ISO createdAt → friendly "7 May 2026" (or fallback "—" for null/0)
  const formatJoined = (iso?: string) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime()) || d.getTime() === 0) return "—";
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  };

  // For phone-only users, the backend sets `name = phone` as a fallback;
  // detect that so we can avoid showing the same value twice in the row.
  const isPhoneOnlyName = (c: Customer) => !c.email && c.name === c.phone;

  useEffect(() => {
    setCustomers(Array.isArray(liveData) ? liveData : []);
  }, [liveData]);

  // Reload customer data on every order placed so the KPIs (orders count, total spent) stay current
  const refetchCustomers = async () => {
    try {
      const { apiClient } = await import('../api/client');
      const res = await apiClient.get('/customers');
      const data = res.data?.data ?? res.data;
      if (Array.isArray(data)) setCustomers(data);
    } catch {}
  };

  const rebuildSessions = () => {
    const now = Date.now();
    const list: LiveSession[] = [];
    sessionMapRef.current.forEach((s, id) => {
      const sec = Math.max(0, Math.floor((now - s.joinedAt) / 1000));
      const m = Math.floor(sec / 60);
      const timeActive = m > 0 ? `${m}m ${sec % 60}s` : `${sec}s`;
      list.push({
        id,
        isGuest: true,
        location: s.ip,
        currentPage: s.path,
        timeActive,
      });
    });
    setSessions(list);
  };

  useEffect(() => {
    let cancelled = false;
    let socket: Socket | null = null;
    (async () => {
      socket = await connectLiveFeed();
      if (cancelled) {
        socket.disconnect();
        return;
      }
      socket.on('visitors:snapshot', (list: Array<{ id: string; ip: string; path: string; joinedAt: number }>) => {
        sessionMapRef.current.clear();
        for (const v of list) {
          sessionMapRef.current.set(v.id, { ip: v.ip, path: v.path || '/', joinedAt: v.joinedAt });
        }
        rebuildSessions();
      });
      socket.on('viewers:count', (data: { count: number }) => {
        setLiveCount(data.count);
      });
      socket.on('visitor:join', (d: { id: string; ip: string; joinedAt?: number; ts?: number }) => {
        const joinedAt = d.joinedAt ?? d.ts ?? Date.now();
        sessionMapRef.current.set(d.id, { ip: d.ip, path: '/', joinedAt });
        rebuildSessions();
      });
      socket.on('page:view', (d: { id: string; ip: string; path: string; ts: number }) => {
        const existing = sessionMapRef.current.get(d.id);
        sessionMapRef.current.set(d.id, {
          ip: d.ip,
          path: d.path,
          joinedAt: existing?.joinedAt ?? d.ts,
        });
        rebuildSessions();
      });
      socket.on('visitor:leave', (d: { id: string }) => {
        sessionMapRef.current.delete(d.id);
        rebuildSessions();
      });
      socket.on('order:placed', refetchCustomers);
    })();
    const tick = setInterval(rebuildSessions, 1000);
    return () => {
      cancelled = true;
      clearInterval(tick);
      socket?.disconnect();
    };
  }, []);

  // Search across name, email, AND phone — phone-only users were
  // previously unsearchable because the filter ignored that field.
  const q = searchQuery.toLowerCase();
  const filteredCustomers = customers.filter(c =>
    (c.name || "").toLowerCase().includes(q) ||
    (c.email || "").toLowerCase().includes(q) ||
    (c.phone || "").toLowerCase().includes(q)
  );

  return (
    <div className="min-h-full font-sans text-[#ececec] p-6 lg:p-8 max-w-[1400px] mx-auto flex flex-col h-[calc(100vh-60px)]">
      
      {/* ── HEADER ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 shrink-0 gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
            <Users className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <h1 className="text-[24px] font-bold text-white tracking-tight">Customers & Live Traffic</h1>
            <p className="text-[14px] text-[#888] mt-1">Manage your registered users and monitor real-time website activity.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => viewOnMainWebsite("/account")}
            className="bg-[#1a1a1a] border border-white/10 hover:bg-white/5 text-white px-4 py-2 rounded-xl text-[14px] font-medium transition-colors flex items-center gap-2"
          >
            <Globe className="w-4 h-4" /> View Live Login Page
          </button>
        </div>
      </div>

      {/* ── KPI CARDS ── */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6 shrink-0">
        <div className="bg-[#111111] border border-emerald-500/30 rounded-2xl p-5 shadow-[0_0_15px_rgba(16,185,129,0.1)] relative overflow-hidden">
          <div className="flex items-center gap-2 text-emerald-400 text-[13px] font-bold uppercase tracking-wider mb-2">
            <Activity className="w-4 h-4" /> Live Visitors
            <span className="relative flex h-2.5 w-2.5 ml-1">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
          </div>
          <div className="text-[28px] font-bold text-white">{liveCount} <span className="text-[14px] text-[#888] font-medium">on site right now</span></div>
        </div>
        <div className="bg-[#111111] border border-white/10 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center gap-2 text-[#888] text-[13px] font-bold uppercase tracking-wider mb-2"><ShoppingBag className="w-4 h-4" /> Active Carts</div>
          <div className="text-[28px] font-bold text-white">{sessions.filter(s => s.currentPage === '/cart' || s.currentPage === '/checkout').length}</div>
        </div>
        <div className="bg-[#111111] border border-white/10 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center gap-2 text-[#888] text-[13px] font-bold uppercase tracking-wider mb-2"><Users className="w-4 h-4" /> Registered Users</div>
          <div className="text-[28px] font-bold text-white">{customers.length}</div>
        </div>
        <div className="bg-[#111111] border border-white/10 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center gap-2 text-[#888] text-[13px] font-bold uppercase tracking-wider mb-2"><UserCircle className="w-4 h-4" /> Users Online</div>
          <div className="text-[28px] font-bold text-white">{customers.filter(c => c.isOnline).length}</div>
        </div>
      </div>

      {/* ── MAIN LAYOUT (SPLIT VIEW) ── */}
      <div className="flex flex-col lg:flex-row gap-6 flex-1 min-h-0">
        
        {/* LEFT: CUSTOMER DATABASE TABLE */}
        <div className="bg-[#111111] rounded-2xl border border-white/10 shadow-lg overflow-hidden flex-1 flex flex-col w-full lg:w-2/3">
          <div className="p-5 border-b border-white/10 bg-[#161616] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
            <h2 className="text-[15px] font-semibold text-white">Customer Database</h2>
            <div className="relative">
              <Search className="w-4 h-4 text-[#666] absolute left-3 top-1/2 -translate-y-1/2" />
              <input 
                type="text" 
                placeholder="Search customers..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-[#1a1a1a] border border-white/10 text-white text-[13px] rounded-xl pl-9 pr-4 py-2 w-full sm:w-[250px] outline-none focus:border-blue-500/50 transition-colors"
              />
            </div>
          </div>
          
          <div className="overflow-y-auto custom-scrollbar flex-1">
            {/* ── DESKTOP TABLE (≥ md) ── */}
            <table className="hidden md:table w-full text-left border-collapse whitespace-nowrap">
              <thead className="sticky top-0 bg-[#161616] z-10 border-b border-white/10">
                <tr>
                  <th className="px-6 py-4 text-[12px] font-bold text-[#666] uppercase tracking-wider">Customer</th>
                  <th className="px-6 py-4 text-[12px] font-bold text-[#666] uppercase tracking-wider">Contact</th>
                  <th className="px-6 py-4 text-[12px] font-bold text-[#666] uppercase tracking-wider">Joined</th>
                  <th className="px-6 py-4 text-[12px] font-bold text-[#666] uppercase tracking-wider">Status</th>
                  <th className="px-6 py-4 text-[12px] font-bold text-[#666] uppercase tracking-wider">Orders</th>
                  <th className="px-6 py-4 text-[12px] font-bold text-[#666] uppercase tracking-wider">Total Spent</th>
                  <th className="px-6 py-4 text-[12px] font-bold text-[#666] uppercase tracking-wider text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredCustomers.map((cust) => (
                  <tr
                    key={cust.id}
                    onClick={() => setSelectedCustomerId(cust.id)}
                    className="hover:bg-white/[0.03] transition-colors group cursor-pointer"
                  >
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-full ${cust.avatarColor} flex items-center justify-center text-white font-bold text-[14px] shadow-lg`}>
                          {cust.name.split(' ').map(n => n[0]).join('').slice(0, 2) || '?'}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold text-white truncate max-w-[220px]">
                            {isPhoneOnlyName(cust) ? "Phone customer" : cust.name}
                          </div>
                          <div className="text-[12px] text-[#888] truncate max-w-[220px]">
                            {cust.email || cust.phone || "No contact info"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-5">
                      <div className="flex flex-col gap-1 text-[12px]">
                        {cust.email && (
                          <div className="flex items-center gap-1.5 text-[#aaa]">
                            <Mail className="w-3 h-3 text-[#666]" />
                            <span className="truncate max-w-[200px]">{cust.email}</span>
                          </div>
                        )}
                        {cust.phone && (
                          <div className="flex items-center gap-1.5 text-[#aaa]">
                            <Phone className="w-3 h-3 text-[#666]" />
                            <span>{cust.phone}</span>
                          </div>
                        )}
                        {!cust.email && !cust.phone && <span className="text-[#666]">—</span>}
                      </div>
                    </td>
                    <td className="px-6 py-5">
                      <div className="text-[12px] text-[#aaa]">{formatJoined(cust.createdAt)}</div>
                    </td>
                    <td className="px-6 py-5">
                      {cust.isOnline ? (
                        <div className="flex items-center gap-1.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2.5 py-1 rounded-md w-fit">
                          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span className="text-[11px] font-bold uppercase tracking-wider">Online Now</span>
                        </div>
                      ) : (
                        <div className="text-[12px] text-[#666] flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" /> {cust.lastLogin}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-5">
                      <div className="text-[14px] font-semibold text-white">{cust.orders_count}</div>
                    </td>
                    <td className="px-6 py-5">
                      <div className="text-[14px] font-mono font-bold text-white">₹{cust.total_spent.toFixed(2)}</div>
                    </td>
                    <td className="px-6 py-5 text-right">
                      <ChevronRight className="w-4 h-4 text-[#666] group-hover:text-white transition-colors ml-auto" />
                    </td>
                  </tr>
                ))}
                {filteredCustomers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-[#666] text-[13px]">
                      No customers match your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* ── MOBILE CARD LIST (< md) ── */}
            <div className="md:hidden divide-y divide-white/5">
              {filteredCustomers.map((cust) => (
                <button
                  key={cust.id}
                  onClick={() => setSelectedCustomerId(cust.id)}
                  className="w-full text-left p-4 hover:bg-white/[0.03] transition-colors flex items-start gap-3"
                >
                  <div className={`w-10 h-10 rounded-full ${cust.avatarColor} flex items-center justify-center text-white font-bold text-[14px] shadow-lg flex-shrink-0`}>
                    {cust.name.split(' ').map(n => n[0]).join('').slice(0, 2) || '?'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="text-[14px] font-bold text-white truncate">
                        {isPhoneOnlyName(cust) ? "Phone customer" : cust.name}
                      </div>
                      {cust.isOnline && (
                        <span className="flex-shrink-0 flex items-center gap-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">
                          <div className="w-1 h-1 rounded-full bg-emerald-400 animate-pulse" />
                          Online
                        </span>
                      )}
                    </div>
                    {cust.email && (
                      <div className="flex items-center gap-1.5 text-[12px] text-[#aaa] truncate mb-0.5">
                        <Mail className="w-3 h-3 text-[#666] flex-shrink-0" />
                        <span className="truncate">{cust.email}</span>
                      </div>
                    )}
                    {cust.phone && (
                      <div className="flex items-center gap-1.5 text-[12px] text-[#aaa] mb-0.5">
                        <Phone className="w-3 h-3 text-[#666] flex-shrink-0" />
                        {cust.phone}
                      </div>
                    )}
                    <div className="flex items-center gap-3 mt-2 text-[11px] text-[#666]">
                      <span><span className="text-white font-semibold">{cust.orders_count}</span> orders</span>
                      <span className="font-mono"><span className="text-white font-semibold">₹{cust.total_spent.toFixed(2)}</span></span>
                      <span className="ml-auto">{formatJoined(cust.createdAt)}</span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#666] flex-shrink-0 mt-1" />
                </button>
              ))}
              {filteredCustomers.length === 0 && (
                <div className="px-6 py-12 text-center text-[#666] text-[13px]">
                  No customers match your search.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: LIVE ACTIVITY FEED */}
        <div className="bg-[#111111] rounded-2xl border border-white/10 shadow-lg overflow-hidden flex flex-col w-full lg:w-1/3 shrink-0">
          <div className="p-5 border-b border-white/10 bg-[#161616] flex items-center gap-2">
             <Activity className="w-4 h-4 text-emerald-400" />
             <h2 className="text-[15px] font-semibold text-white">Live Activity Feed</h2>
          </div>
          
          <div className="p-4 flex-1 overflow-y-auto custom-scrollbar space-y-3">
            <AnimatePresence>
              {sessions.map((session) => (
                <motion.div 
                  key={session.id}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white/5 border border-white/10 rounded-xl p-4 relative overflow-hidden"
                >
                  {/* Flashing border effect when page changes */}
                  <motion.div 
                    key={session.currentPage}
                    initial={{ opacity: 1 }}
                    animate={{ opacity: 0 }}
                    transition={{ duration: 1 }}
                    className="absolute inset-0 border-2 border-emerald-500/50 rounded-xl pointer-events-none"
                  />
                  
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex items-center gap-2">
                      {session.isGuest ? (
                        <div className="w-7 h-7 rounded-full bg-[#222] border border-white/10 flex items-center justify-center">
                          <Globe className="w-3.5 h-3.5 text-[#888]" />
                        </div>
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold text-[10px]">
                          {session.customerName?.split(' ').map(n => n[0]).join('')}
                        </div>
                      )}
                      <div>
                        <div className="text-[13px] font-bold text-white">{session.isGuest ? 'Anonymous Guest' : session.customerName}</div>
                        <div className="text-[11px] text-[#666] flex items-center gap-1"><MapPin className="w-3 h-3" /> {session.location}</div>
                      </div>
                    </div>
                    <div className="text-[11px] text-emerald-400 font-mono bg-emerald-400/10 px-2 py-0.5 rounded">
                      {session.timeActive}
                    </div>
                  </div>

                  <div className="bg-[#1a1a1a] rounded-lg p-2.5 border border-white/5 flex items-start gap-2">
                    <Eye className="w-3.5 h-3.5 text-[#888] mt-0.5 shrink-0" />
                    <div className="flex flex-col">
                      <span className="text-[10px] text-[#666] uppercase font-bold tracking-wider mb-0.5">Viewing Page</span>
                      <span className="text-[12px] font-mono text-emerald-300 break-all leading-tight">{session.currentPage}</span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>

      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.2); }
      `}} />

      {/* Drawer that opens when a customer row/card is clicked. Shows
          full profile (email, phone, address, joined date), orders, and
          email history. Uses createPortal so it floats over the layout. */}
      <CustomerDetailDrawer
        isOpen={selectedCustomerId !== null}
        onClose={() => setSelectedCustomerId(null)}
        userId={selectedCustomerId}
      />
    </div>
  );
}