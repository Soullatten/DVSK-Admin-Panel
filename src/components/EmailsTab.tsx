import { useEffect, useState } from "react";
import { Mail, Loader2, AlertCircle, CheckCircle2, Clock, Search, Send, RefreshCw, User as UserIcon, Users } from "lucide-react";
import toast from "react-hot-toast";
import { emailService, type EmailLog, type TemplateListResponse } from "../api/emailService";
import { orderService } from "../api/orderService";
import type { ApiOrder } from "../api/orderService";
import SendEmailModal from "./SendEmailModal";
import CustomerDetailDrawer from "./CustomerDetailDrawer";
import SubscribersDrawer from "./SubscribersDrawer";

/**
 * Standalone Emails tab content for the Order page. Two halves:
 *  - top: "Compose new email" picker — choose an order from the list, opens
 *    SendEmailModal pre-populated with that order's customer.
 *  - bottom: paginated EmailLog list — every send (manual, automatic, DVSK AI).
 */
export default function EmailsTab() {
  const [logs, setLogs] = useState<EmailLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("");
  // Date-range filter so the history doesn't pile up. Defaults to "today" so
  // every morning the table looks fresh — admin can switch to wider ranges
  // via the dropdown.
  const [dateRange, setDateRange] = useState<"today" | "yesterday" | "7d" | "30d" | "all">("today");
  const [search, setSearch] = useState("");

  // Compute ISO from/to date strings for the API based on the picked range.
  const computeRange = (range: typeof dateRange): { from?: string; to?: string } => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (range === "today") return { from: startOfDay.toISOString() };
    if (range === "yesterday") {
      const yest = new Date(startOfDay);
      yest.setDate(yest.getDate() - 1);
      return { from: yest.toISOString(), to: startOfDay.toISOString() };
    }
    if (range === "7d") {
      const since = new Date(startOfDay);
      since.setDate(since.getDate() - 7);
      return { from: since.toISOString() };
    }
    if (range === "30d") {
      const since = new Date(startOfDay);
      since.setDate(since.getDate() - 30);
      return { from: since.toISOString() };
    }
    return {}; // "all" — no filter
  };

  const [orders, setOrders] = useState<ApiOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [pickedOrder, setPickedOrder] = useState<ApiOrder | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Customer detail drawer — opens when clicking a log row (or after sending)
  const [drawerUserId, setDrawerUserId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Subscribers drawer — see who joined the newsletter + broadcast to them
  const [subscribersOpen, setSubscribersOpen] = useState(false);

  const [catalog, setCatalog] = useState<TemplateListResponse | null>(null);

  const refreshLogs = async () => {
    setLoadingLogs(true);
    try {
      const range = computeRange(dateRange);
      const res = await emailService.listLogs({
        limit: 100,
        status: statusFilter || undefined,
        from: range.from,
        to: range.to,
      });
      setLogs(res.items);
    } catch (e: any) {
      toast.error("Failed to load email logs: " + e.message);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    refreshLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, dateRange]);

  useEffect(() => {
    emailService.listTemplates().then(setCatalog).catch(() => {});
    setLoadingOrders(true);
    orderService
      .list()
      .then((items) => setOrders(items || []))
      .catch((e) => toast.error("Failed to load orders: " + e.message))
      .finally(() => setLoadingOrders(false));
  }, []);

  const filteredOrders = orders.filter((o) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      o.orderNumber.toLowerCase().includes(q) ||
      (o.user?.email || "").toLowerCase().includes(q) ||
      (o.user?.name || "").toLowerCase().includes(q)
    );
  });

  const openComposerFor = (order: ApiOrder) => {
    if (!order.user?.email) {
      toast.error("This order has no customer email — can't send.");
      return;
    }
    setPickedOrder(order);
    setModalOpen(true);
  };

  const handleClose = () => {
    setModalOpen(false);
    // Refresh the logs after a send so it shows up immediately
    setTimeout(refreshLogs, 600);
  };

  const statusBadge = (s: EmailLog["status"]) => {
    const map: Record<string, { label: string; cls: string; Icon: any }> = {
      SENT: { label: "Sent", cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30", Icon: CheckCircle2 },
      MOCKED: { label: "Mocked", cls: "bg-amber-500/10 text-amber-400 border-amber-500/30", Icon: AlertCircle },
      FAILED: { label: "Failed", cls: "bg-red-500/10 text-red-400 border-red-500/30", Icon: AlertCircle },
      PENDING: { label: "Pending", cls: "bg-blue-500/10 text-blue-400 border-blue-500/30", Icon: Clock },
    };
    const cfg = map[s] || map.PENDING;
    const Icon = cfg.Icon;
    return (
      <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md border ${cfg.cls}`}>
        <Icon className="w-3 h-3" /> {cfg.label}
      </span>
    );
  };

  const formatTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6">
      {/* SUBSCRIBERS QUICK-ACCESS BAR */}
      <div className="bg-gradient-to-r from-[#ffebab]/[0.08] via-transparent to-transparent border border-[#ffebab]/20 rounded-2xl p-4 flex items-center gap-4 flex-wrap">
        <div className="w-10 h-10 rounded-xl bg-[#ffebab]/10 border border-[#ffebab]/30 flex items-center justify-center flex-shrink-0">
          <Users className="w-5 h-5 text-[#ffebab]" strokeWidth={1.5} />
        </div>
        <div className="flex-1 min-w-[200px]">
          <h3 className="text-[14px] font-bold text-white tracking-tight">Newsletter Subscribers</h3>
          <p className="text-[11px] text-[#888] mt-0.5">Customers who joined via the storefront footer or checkout. Send drop announcements directly.</p>
        </div>
        <button
          onClick={() => setSubscribersOpen(true)}
          className="bg-[#ffebab] hover:bg-[#ffe199] text-black px-4 py-2 rounded-xl text-[12px] font-bold tracking-wider uppercase transition-colors flex items-center gap-2 flex-shrink-0"
        >
          <Users className="w-3.5 h-3.5" />
          Open Subscribers
        </button>
      </div>

      {/* Mock-mode / test-mode banner */}
      {catalog && (catalog.mockMode || catalog.testMode) && (
        <div className={`flex items-start gap-3 px-4 py-3 rounded-xl text-[12px] border ${catalog.mockMode ? "bg-amber-500/10 border-amber-500/20 text-amber-300" : "bg-purple-500/10 border-purple-500/20 text-purple-300"}`}>
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <div>
            {catalog.mockMode ? (
              <>
                <span className="font-bold">Mock mode active.</span> SMTP creds aren't set yet — sends are logged but no real email is delivered. Add <code className="bg-black/30 px-1.5 py-0.5 rounded">SMTP_USER</code> + <code className="bg-black/30 px-1.5 py-0.5 rounded">SMTP_PASS</code> to <code className="bg-black/30 px-1.5 py-0.5 rounded">backend/.env</code> to go live.
              </>
            ) : (
              <>
                <span className="font-bold">Test-mode redirect.</span> All emails go to <span className="font-mono font-bold">{catalog.testRecipient}</span> instead of real customers. Set <code className="bg-black/30 px-1.5 py-0.5 rounded">EMAIL_TEST_MODE=false</code> when ready to email real customers.
              </>
            )}
          </div>
        </div>
      )}

      {/* COMPOSE: pick an order to send to */}
      <div className="bg-[#111] border border-white/10 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#0d0d0d]">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-purple-400" />
            <h3 className="text-[14px] font-bold text-white">Send a new email</h3>
          </div>
          <div className="text-[11px] text-[#888]">Pick an order — customer email auto-fills</div>
        </div>

        <div className="px-5 py-4 border-b border-white/10">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#666]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by order #, customer name, or email…"
              className="w-full bg-[#0a0a0a] border border-white/10 rounded-xl pl-10 pr-3 py-2.5 text-[13px] text-white placeholder-[#555] focus:outline-none focus:border-purple-500/50"
            />
          </div>
        </div>

        <div className="max-h-[320px] overflow-y-auto custom-scrollbar">
          {loadingOrders ? (
            <div className="flex items-center justify-center py-10 text-[#888]">
              <Loader2 className="w-5 h-5 animate-spin text-purple-400" />
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13px] text-[#666]">No orders match your search.</div>
          ) : (
            <table className="w-full text-[13px]">
              <thead className="sticky top-0 bg-[#0d0d0d] z-10">
                <tr className="text-[10px] font-bold text-[#666] uppercase tracking-wider">
                  <th className="text-left px-5 py-2.5">Order</th>
                  <th className="text-left px-5 py-2.5">Customer</th>
                  <th className="text-left px-5 py-2.5">Email</th>
                  <th className="text-right px-5 py-2.5">Total</th>
                  <th className="px-5 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.slice(0, 50).map((o) => (
                  <tr key={o.id} className="border-t border-white/5 hover:bg-white/[0.02] transition-colors">
                    <td className="px-5 py-3 font-mono text-purple-300 font-bold">#{o.orderNumber}</td>
                    <td className="px-5 py-3 text-white">{o.user?.name || o.address?.fullName || "Guest"}</td>
                    <td className="px-5 py-3 text-[#bbb] font-mono">{o.user?.email || "—"}</td>
                    <td className="px-5 py-3 text-right text-white font-bold">
                      ₹{Number(o.total).toLocaleString("en-IN")}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => openComposerFor(o)}
                        disabled={!o.user?.email}
                        className="flex items-center gap-1.5 ml-auto bg-purple-500/15 hover:bg-purple-500/25 disabled:opacity-30 disabled:cursor-not-allowed border border-purple-500/30 text-purple-300 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors"
                      >
                        <Mail className="w-3 h-3" />
                        Send
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* LOGS: history of sends */}
      <div className="bg-[#111] border border-white/10 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-[#0d0d0d]">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-purple-400" />
            <h3 className="text-[14px] font-bold text-white">Email History</h3>
            {logs.length > 0 && <span className="text-[11px] text-[#666]">({logs.length})</span>}
          </div>
          <div className="flex items-center gap-2">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as typeof dateRange)}
              className="bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-white focus:outline-none"
              title="Date range"
            >
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="all">All time</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-1.5 text-[11px] text-white focus:outline-none"
              title="Status"
            >
              <option value="">All statuses</option>
              <option value="SENT">Sent</option>
              <option value="MOCKED">Mocked</option>
              <option value="FAILED">Failed</option>
              <option value="PENDING">Pending</option>
            </select>
            <button
              onClick={refreshLogs}
              className="p-1.5 rounded-lg hover:bg-white/5 text-[#888] hover:text-white transition-colors"
              title="Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <div className="max-h-[480px] overflow-y-auto custom-scrollbar">
          {loadingLogs ? (
            <div className="flex items-center justify-center py-10 text-[#888]">
              <Loader2 className="w-5 h-5 animate-spin text-purple-400" />
            </div>
          ) : logs.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <Mail className="w-8 h-8 text-[#444] mx-auto mb-3" />
              <p className="text-[13px] text-[#888]">No emails sent yet.</p>
              <p className="text-[11px] text-[#555] mt-1">Send your first one from the panel above.</p>
            </div>
          ) : (
            <table className="w-full text-[13px]">
              <thead className="sticky top-0 bg-[#0d0d0d] z-10">
                <tr className="text-[10px] font-bold text-[#666] uppercase tracking-wider">
                  <th className="text-left px-5 py-2.5">When</th>
                  <th className="text-left px-5 py-2.5">Template</th>
                  <th className="text-left px-5 py-2.5">Subject</th>
                  <th className="text-left px-5 py-2.5">To</th>
                  <th className="text-left px-5 py-2.5">Trigger</th>
                  <th className="text-left px-5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => {
                      if (log.userId) {
                        setDrawerUserId(log.userId);
                        setDrawerOpen(true);
                      } else {
                        toast("This send isn't linked to a customer record", { icon: "ℹ️" });
                      }
                    }}
                    className="border-t border-white/5 hover:bg-white/[0.04] transition-colors cursor-pointer group"
                  >
                    <td className="px-5 py-3 text-[#aaa] text-[12px] whitespace-nowrap">
                      {formatTime(log.sentAt || log.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-white font-medium">{log.templateKey}</td>
                    <td className="px-5 py-3 text-[#ccc] truncate max-w-[280px]">{log.subject}</td>
                    <td className="px-5 py-3 text-[#bbb] font-mono text-[12px]">
                      {log.toEmail}
                      {log.wasTestRedirect && log.intendedEmail && (
                        <div className="text-[10px] text-amber-400 mt-0.5">
                          ↳ from {log.intendedEmail}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3 text-[#888] text-[11px] font-mono">{log.triggeredBy || "—"}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        {statusBadge(log.status)}
                        {log.userId && (
                          <UserIcon className="w-3.5 h-3.5 text-[#555] group-hover:text-purple-400 transition-colors" />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Composer modal */}
      {pickedOrder && (
        <SendEmailModal
          isOpen={modalOpen}
          onClose={handleClose}
          orderId={pickedOrder.id}
          orderNumber={pickedOrder.orderNumber}
          customerEmail={pickedOrder.user?.email || ""}
          customerName={pickedOrder.user?.name || pickedOrder.address?.fullName || undefined}
          customerUserId={pickedOrder.userId || pickedOrder.user?.id}
          onSent={(userId) => {
            // Right after a successful send, surface the customer profile so
            // the admin can see exactly who they just emailed + history.
            if (userId) {
              setDrawerUserId(userId);
              setDrawerOpen(true);
            }
          }}
        />
      )}

      {/* Customer profile drawer — opens from a log row OR after a send */}
      <CustomerDetailDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        userId={drawerUserId}
      />

      {/* Newsletter subscribers drawer — list + broadcast */}
      <SubscribersDrawer
        isOpen={subscribersOpen}
        onClose={() => setSubscribersOpen(false)}
      />
    </div>
  );
}
