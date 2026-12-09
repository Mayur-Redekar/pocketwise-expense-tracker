import React, { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownLeft, ArrowUpRight, Bell, CalendarDays, Check, Moon, Sun,
  ChevronDown, CircleHelp, Coffee, CreditCard, Download, Edit3, Filter,
  FileText, Home, Lightbulb, LogOut, Menu, MoreHorizontal, Plus, Search, Settings,
  ShoppingBag, Sparkles, Target, Trash2, TrendingDown, TrendingUp, Wallet, Users,
  X, Utensils, Car, HeartPulse, GraduationCap, Film, Receipt, Briefcase
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip,
  PieChart, Pie, Cell
} from "recharts";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import FriendCircles from "./FriendCircles";
import MoneyTracker from "./MoneyTracker";

const API = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
const categories = [
  { name: "Food & dining", icon: Utensils, color: "#f59e0b" },
  { name: "Transport", icon: Car, color: "#3b82f6" },
  { name: "Shopping", icon: ShoppingBag, color: "#a78bfa" },
  { name: "Bills", icon: Receipt, color: "#14b8a6" },
  { name: "Health", icon: HeartPulse, color: "#f472b6" },
  { name: "Entertainment", icon: Film, color: "#818cf8" },
  { name: "Education", icon: GraduationCap, color: "#0ea5e9" },
  { name: "Other", icon: MoreHorizontal, color: "#94a3b8" },
  { name: "Salary", icon: Briefcase, color: "#10b981" },
  { name: "Freelance", icon: Wallet, color: "#22c55e" }
];
const money = (n) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n || 0);
const today = () => new Date().toISOString().slice(0, 10);
const monthNow = () => today().slice(0, 7);
const monthLabel = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const iconFor = (name) => categories.find(c => c.name === name)?.icon || Receipt;
const colorFor = (name) => categories.find(c => c.name === name)?.color || "#94a3b8";

function Dashboard({ user, onLogout }) {
  const [month, setMonth] = useState(monthNow());
  const [transactions, setTransactions] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [tab, setTab] = useState("overview");
  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [installPrompt, setInstallPrompt] = useState(null);

  const load = async () => {
    setLoading(true); setError("");
    try {
      const [t, b] = await Promise.all([
        fetch(`${API}/transactions?month=${month}`, { credentials: "include" }).then(r => { if (!r.ok) throw new Error("Could not load transactions"); return r.json(); }),
        fetch(`${API}/budgets?month=${month}`, { credentials: "include" }).then(r => { if (!r.ok) throw new Error("Could not load budgets"); return r.json(); })
      ]);
      setTransactions(t); setBudgets(b);
    } catch (e) { setError(`${e.message}. Check that the backend and MongoDB are running.`); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [month]);
  useEffect(() => {
    const handler = (e) => { e.preventDefault(); setInstallPrompt(e); };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  const expenses = transactions.filter(t => t.type === "expense");
  const income = transactions.filter(t => t.type === "income");
  const totalExpense = expenses.reduce((s, t) => s + t.amount, 0);
  const totalIncome = income.reduce((s, t) => s + t.amount, 0);
  const balance = totalIncome - totalExpense;
  const dailyAverage = totalExpense / Math.max(1, new Date().getMonth() === Number(month.slice(5)) - 1 ? new Date().getDate() : new Date(Number(month.slice(0,4)), Number(month.slice(5)), 0).getDate());

  const categoryData = useMemo(() => {
    const map = {};
    expenses.forEach(t => map[t.category] = (map[t.category] || 0) + t.amount);
    return Object.entries(map).map(([name, value]) => ({ name, value, color: colorFor(name) })).sort((a,b) => b.value-a.value);
  }, [transactions]);

  const chartData = useMemo(() => {
    const days = new Date(Number(month.slice(0,4)), Number(month.slice(5)), 0).getDate();
    const map = {};
    expenses.forEach(t => {
      const d = new Date(t.date).getDate();
      map[d] = (map[d] || 0) + t.amount;
    });
    return Array.from({ length: days }, (_, i) => ({ day: i + 1, amount: map[i + 1] || 0 }));
  }, [transactions, month]);

  const filtered = transactions.filter(t => {
    const matchesQuery = `${t.note} ${t.category} ${t.paymentMethod}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (filterType === "all" || t.type === filterType);
  });

  const topCategory = categoryData[0];
  const insight = totalExpense === 0
    ? "Add your first expense to uncover where your money goes."
    : topCategory
      ? `${topCategory.name} is your biggest spending category at ${money(topCategory.value)} (${Math.round(topCategory.value / totalExpense * 100)}% of expenses).`
      : "Your spending insights will appear here.";

  async function saveTransaction(data) {
    try {
      const url = editing ? `${API}/transactions/${editing._id}` : `${API}/transactions`;
      const res = await fetch(url, { method: editing ? "PUT" : "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.message || "Could not save transaction");
      setModal(false); setEditing(null); setToast(editing ? "Transaction updated" : "Transaction added"); load();
    } catch (e) { setToast(e.message); }
  }

  async function deleteTransaction(id) {
    if (!confirm("Delete this transaction? This cannot be undone.")) return;
    try {
      const res = await fetch(`${API}/transactions/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Could not delete transaction");
      setToast("Transaction deleted"); load();
    } catch (e) { setToast(e.message); }
  }

  async function saveBudget(data) {
    try {
      const res = await fetch(`${API}/budgets`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, month }) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.message || "Could not save budget");
      setBudgetOpen(false); setToast("Budget saved"); load();
    } catch (e) { setToast(e.message); }
  }

  async function deleteBudget(id) {
    try {
      const res = await fetch(`${API}/budgets/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Could not remove budget");
      setToast("Budget removed"); load();
    } catch (e) { setToast(e.message); }
  }

  function exportCsv() {
    const rows = [["Date", "Type", "Category", "Note", "Payment method", "Amount"], ...transactions.map(t => [new Date(t.date).toLocaleDateString("en-IN"), t.type, t.category, t.note, t.paymentMethod, t.amount])];
    const csv = rows.map(row => row.map(v => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a"); a.href = url; a.download = `pocketwise-${month}.csv`; a.click(); URL.revokeObjectURL(url);
  }

  function exportPdf() {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const formatAmount = (value) => `INR ${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
    const formatDate = (value) => new Date(value).toLocaleDateString("en-IN", {
      day: "2-digit", month: "short", year: "numeric"
    });

    // Branded report heading
    doc.setFillColor(18, 62, 56);
    doc.rect(0, 0, pageWidth, 38, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text("PocketWise", 14, 17);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text("Monthly financial report", 14, 25);
    doc.text(monthLabel(month), pageWidth - 14, 17, { align: "right" });
    doc.setFontSize(8);
    doc.text(`Generated on ${new Date().toLocaleDateString("en-IN")}`, pageWidth - 14, 25, { align: "right" });

    // Financial summary cards
    const cardY = 46;
    const cardGap = 4;
    const cardWidth = (pageWidth - 28 - cardGap * 3) / 4;
    const summaries = [
      { label: "TOTAL INCOME", value: formatAmount(totalIncome), color: [13, 146, 121] },
      { label: "TOTAL EXPENSES", value: formatAmount(totalExpense), color: [190, 75, 75] },
      { label: "NET CASH FLOW", value: formatAmount(balance), color: [49, 91, 125] },
      { label: "TRANSACTIONS", value: String(transactions.length), color: [83, 109, 100] }
    ];
    summaries.forEach((item, index) => {
      const x = 14 + index * (cardWidth + cardGap);
      doc.setFillColor(245, 249, 247);
      doc.roundedRect(x, cardY, cardWidth, 22, 2, 2, "F");
      doc.setTextColor(105, 127, 118);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.5);
      doc.text(item.label, x + 3, cardY + 7);
      doc.setTextColor(...item.color);
      doc.setFontSize(item.value.length > 15 ? 8 : 9);
      doc.text(item.value, x + 3, cardY + 16);
    });

    // Expense category summary
    const categoryRows = categoryData.map((item) => [
      item.name,
      `${totalExpense ? Math.round(item.value / totalExpense * 100) : 0}%`,
      formatAmount(item.value)
    ]);
    doc.setTextColor(28, 59, 52);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Expense breakdown by category", 14, 80);
    autoTable(doc, {
      startY: 84,
      head: [["Category", "Share", "Amount"]],
      body: categoryRows.length ? categoryRows : [["No expenses recorded", "—", formatAmount(0)]],
      theme: "grid",
      margin: { left: 14, right: 14 },
      styles: { font: "helvetica", fontSize: 8, cellPadding: 2.5, textColor: [55, 76, 68], lineColor: [225, 235, 230] },
      headStyles: { fillColor: [18, 62, 56], textColor: [255, 255, 255], fontStyle: "bold" },
      columnStyles: { 1: { halign: "center", cellWidth: 25 }, 2: { halign: "right", cellWidth: 42 } }
    });

    // Include every transaction for the selected month, not just the dashboard preview/filter.
    const tableStart = (doc.lastAutoTable?.finalY || 105) + 10;
    doc.setTextColor(28, 59, 52);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Transaction details", 14, tableStart);
    const transactionRows = [...transactions]
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .map((t) => [
        formatDate(t.date),
        t.type === "income" ? "Income" : "Expense",
        t.category || "—",
        t.note || "—",
        t.paymentMethod || "—",
        formatAmount(t.amount)
      ]);
    autoTable(doc, {
      startY: tableStart + 4,
      head: [["Date", "Type", "Category", "Note", "Payment", "Amount"]],
      body: transactionRows.length ? transactionRows : [["—", "—", "No transactions for this month", "—", "—", formatAmount(0)]],
      theme: "striped",
      margin: { left: 14, right: 14, bottom: 18 },
      styles: { font: "helvetica", fontSize: 7, cellPadding: 2.2, overflow: "linebreak", textColor: [55, 76, 68] },
      headStyles: { fillColor: [18, 62, 56], textColor: [255, 255, 255], fontStyle: "bold" },
      alternateRowStyles: { fillColor: [245, 249, 247] },
      columnStyles: {
        0: { cellWidth: 23 }, 1: { cellWidth: 19 }, 2: { cellWidth: 31 },
        3: { cellWidth: "auto" }, 4: { cellWidth: 24 }, 5: { cellWidth: 30, halign: "right" }
      },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 1) {
          const isIncome = data.cell.raw === "Income";
          data.cell.styles.textColor = isIncome ? [13, 130, 105] : [160, 75, 75];
          data.cell.styles.fontStyle = "bold";
        }
      },
      didDrawPage: () => {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(130, 148, 140);
        doc.text("PocketWise · Your money, in focus", 14, pageHeight - 8);
        doc.text(`Page ${doc.internal.getCurrentPageInfo().pageNumber}`, pageWidth - 14, pageHeight - 8, { align: "right" });
      }
    });

    doc.save(`pocketwise-${month}-report.pdf`);
    setToast("PDF report downloaded");
  }

  async function installApp() {
    if (!installPrompt) return;
    installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null);
  }

  return (
    <div id="page-top" className="min-h-screen bg-[#f6f8f7] pb-24 md:pb-8">
      <header className="sticky top-0 z-30 border-b border-[#e8efec] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex min-h-[62px] max-w-7xl items-center justify-between gap-2 px-3 sm:px-4 md:h-[70px] md:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0f766e] text-white shadow-lg shadow-teal-900/15 sm:h-10 sm:w-10 sm:rounded-2xl"><Wallet size={20}/></div>
            <div className="min-w-0"><div className="font-display text-base font-extrabold tracking-tight text-[#173b35] sm:text-lg">pocketwise<span className="text-[#0f9b83]">.</span></div><div className="hidden text-[9px] font-semibold uppercase tracking-[.14em] text-[#8ca29b] sm:block">your money, in focus</div></div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button onClick={() => document.getElementById("money-tracker")?.scrollIntoView({ behavior: "smooth" })} className="hidden items-center gap-2 rounded-xl border border-[#e6eeeb] px-3 py-2.5 text-xs font-bold text-[#607871] hover:bg-[#f4f8f6] sm:flex"><Wallet size={15}/> Money Tracker</button>
            <button onClick={() => document.getElementById("friend-circles")?.scrollIntoView({ behavior: "smooth" })} className="hidden items-center gap-2 rounded-xl border border-[#e6eeeb] px-3 py-2.5 text-xs font-bold text-[#607871] hover:bg-[#f4f8f6] sm:flex"><Users size={15}/> Friend Circles</button>
            {installPrompt && <button onClick={installApp} className="hidden items-center gap-2 rounded-xl bg-[#e2f5ef] px-3 py-2 text-xs font-bold text-[#087b68] sm:flex"><Download size={15}/> Install app</button>}
            <button onClick={exportCsv} title="Export this month as CSV" className="hidden items-center gap-2 rounded-xl border border-[#e6eeeb] px-3 py-2.5 text-xs font-bold text-[#607871] hover:bg-[#f4f8f6] sm:flex"><Download size={15}/><span className="hidden sm:inline">CSV</span></button>
            <button onClick={exportPdf} title="Download this month's PDF report" className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0f766e] text-xs font-bold text-white hover:bg-[#0b625b] sm:h-auto sm:w-auto sm:gap-2 sm:px-3 sm:py-2.5"><FileText size={16}/><span className="hidden sm:inline">Export PDF</span></button>
            <button onClick={() => window.dispatchEvent(new Event("pocketwise-toggle-theme"))} title="Toggle dark mode" className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e6eeeb] text-[#607871] hover:bg-[#f4f8f6]" aria-label="Toggle dark mode"><ThemeIcon /></button>
            <button onClick={onLogout} title="Log out" className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e6eeeb] text-[#607871] hover:bg-[#f4f8f6]"><LogOut size={16}/></button>
            <div title={user?.email || user?.name} className="hidden h-9 w-9 items-center justify-center rounded-full bg-[#dff3ec] text-sm font-bold text-[#087b68] sm:flex">{(user?.name || "U").slice(0,1).toUpperCase()}</div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-9">
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-[#0e907b]">Your financial snapshot</p><h1 className="font-display text-3xl font-extrabold tracking-tight text-[#173b35] md:text-[34px]">Good to see you<span className="text-[#0f9b83]">.</span></h1><p className="mt-1 text-sm text-[#81958e]">Small steps today. Better money habits tomorrow.</p></div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 rounded-xl border border-[#e4ece8] bg-white px-3 py-2.5 text-sm font-semibold text-[#4e6860] shadow-sm"><CalendarDays size={16}/><input aria-label="Select month" type="month" value={month} onChange={e=>setMonth(e.target.value)} className="w-[135px] bg-transparent outline-none"/></label>
            <button onClick={()=>{setEditing(null);setModal(true)}} className="flex items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-teal-900/15 transition hover:bg-[#0b625b]"><Plus size={17}/> Add transaction</button>
          </div>
        </div>

        {error && <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error} <button onClick={load} className="ml-2 font-bold underline">Retry</button></div>}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total expenses" value={money(totalExpense)} icon={ArrowUpRight} tint="rose" foot={`${expenses.length} expense entries`} />
          <StatCard label="Total income" value={money(totalIncome)} icon={ArrowDownLeft} tint="green" foot={`${income.length} income entries`} />
          <StatCard label="Net cash flow" value={money(balance)} icon={Activity} tint="blue" foot={balance >= 0 ? "You're in the positive" : "Expenses are above income"} />
          <StatCard label="Average per day" value={money(dailyAverage)} icon={TrendingDown} tint="amber" foot="Based on this month's days" />
        </section>

        <section className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
          <div className="rounded-3xl border border-[#e8efec] bg-white p-5 shadow-soft md:p-6">
            <div className="mb-5 flex items-start justify-between"><div><h2 className="font-display text-lg font-extrabold">Spending rhythm</h2><p className="mt-1 text-xs text-[#91a39d]">Your daily expenses in {monthLabel(month)}</p></div><span className="rounded-full bg-[#eaf7f2] px-3 py-1.5 text-[11px] font-bold text-[#0c806d]">THIS MONTH</span></div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData} margin={{ top: 8, right: 5, left: -20, bottom: 0 }}><defs><linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#21a58d" stopOpacity={0.22}/><stop offset="95%" stopColor="#21a58d" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf2ef" strokeDasharray="4 5" vertical={false}/><Tooltip formatter={v=>money(v)} labelFormatter={v=>`Day ${v}`} contentStyle={{ borderRadius: 12, border: "1px solid #e7efeb", fontSize: 12 }}/><Area type="monotone" dataKey="amount" stroke="#15947e" strokeWidth={2.5} fill="url(#spendFill)" activeDot={{ r: 5, fill: "#0f766e" }}/></AreaChart></ResponsiveContainer>
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-[#82968f]"><span className="h-2 w-2 rounded-full bg-[#15947e]"/>Daily spend <span className="ml-auto font-semibold text-[#45645b]">{money(totalExpense)} total</span></div>
          </div>

          <div className="rounded-3xl border border-[#e8efec] bg-white p-5 shadow-soft md:p-6">
            <div className="mb-2"><h2 className="font-display text-lg font-extrabold">Where it goes</h2><p className="mt-1 text-xs text-[#91a39d]">Expense split by category</p></div>
            {categoryData.length ? <div className="flex flex-col items-center sm:flex-row xl:flex-col 2xl:flex-row">
              <div className="relative h-[190px] w-full max-w-[220px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={83} paddingAngle={3} stroke="none">{categoryData.map((entry,i)=><Cell key={i} fill={entry.color}/>)}</Pie><Tooltip formatter={v=>money(v)} contentStyle={{ borderRadius: 12, border: "1px solid #e7efeb", fontSize: 12 }}/></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-[10px] font-bold uppercase tracking-widest text-[#9aaba5]">Spent</span><strong className="font-display text-xl font-extrabold">{money(totalExpense)}</strong></div></div>
              <div className="w-full space-y-3">{categoryData.slice(0,5).map(c=><div key={c.name} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{background:c.color}}/><span className="min-w-0 flex-1 truncate text-xs font-semibold text-[#60766f]">{c.name}</span><span className="text-xs font-bold text-[#29463e]">{Math.round(c.value/(totalExpense||1)*100)}%</span></div>)}</div>
            </div> : <EmptyMini text="Your category breakdown will show up once you add expenses."/>}
          </div>
        </section>

        <section id="budgets-section" className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
          <div className="rounded-3xl border border-[#e8efec] bg-white p-5 shadow-soft md:p-6">
            <div className="mb-4 flex items-center justify-between"><div><h2 className="font-display text-lg font-extrabold">Monthly budgets</h2><p className="mt-1 text-xs text-[#91a39d]">Give every rupee a gentle boundary</p></div><button onClick={()=>setBudgetOpen(true)} className="flex items-center gap-1 rounded-xl bg-[#e9f6f1] px-3 py-2 text-xs font-bold text-[#0c806d]"><Plus size={14}/> Set budget</button></div>
            {budgets.length ? <div className="space-y-4">{budgets.map(b=>{
              const spent = expenses.filter(t=>t.category===b.category).reduce((s,t)=>s+t.amount,0);
              const pct = Math.min(100, spent/b.limit*100);
              const over = spent > b.limit;
              return <div key={b._id}><div className="mb-2 flex items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl" style={{background:`${colorFor(b.category)}20`,color:colorFor(b.category)}}>{React.createElement(iconFor(b.category),{size:16})}</span><span className="truncate text-sm font-bold">{b.category}</span></div><div className="flex items-center gap-2 text-right"><span className={`text-xs font-bold ${over?"text-rose-600":"text-[#536d64]"}`}>{money(spent)} <span className="font-normal text-[#a0afa9]">/ {money(b.limit)}</span></span><button onClick={()=>deleteBudget(b._id)} className="text-[#a2b2ac] hover:text-rose-600" title="Remove budget"><X size={14}/></button></div></div><div className="h-2 overflow-hidden rounded-full bg-[#edf2ef]"><div className="h-full rounded-full transition-all" style={{width:`${pct}%`,background:over?"#ef6a6a":colorFor(b.category)}}/></div><p className={`mt-1 text-[10px] ${over?"text-rose-600":"text-[#98a9a2]"}`}>{over?`${money(spent-b.limit)} over budget`:`${money(Math.max(0,b.limit-spent))} left`}</p></div>
            })}</div> : <EmptyMini text="Set a budget for categories like food, shopping or travel to stay on track."/>}
          </div>

          <div className="relative overflow-hidden rounded-3xl bg-[#123e38] p-6 text-white shadow-soft">
            <div className="absolute -right-8 -top-10 h-44 w-44 rounded-full border-[25px] border-white/5"/><div className="absolute -bottom-16 right-16 h-40 w-40 rounded-full bg-[#1e7567]/40 blur-2xl"/>
            <div className="relative"><div className="mb-5 flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 text-[#8ce2c9]"><Sparkles size={20}/></div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#8ed6c4]">Pocket insight</p><h2 className="mt-2 font-display text-xl font-extrabold leading-snug">A little awareness goes a long way.</h2><p className="mt-3 text-sm leading-6 text-[#c1d9d2]">{insight}</p>
            <div className="mt-6 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f5c76b]/15 text-[#f5c76b]"><Lightbulb size={18}/></div><p className="text-xs leading-5 text-[#d4e6e0]">{topCategory ? `Try reviewing your ${topCategory.name.toLowerCase()} spending. Is there one small thing you could reduce next month?` : "Start by recording even the smallest purchase. Small expenses add up too."}</p></div></div>
          </div>
        </section>

        <MoneyTracker api={API} onToast={setToast} />

        <FriendCircles api={API} onToast={setToast} />

        <section id="activity-section" className="mt-5 scroll-mt-24 rounded-3xl border border-[#e8efec] bg-white p-5 shadow-soft md:p-6">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="font-display text-lg font-extrabold">Recent transactions</h2><p className="mt-1 text-xs text-[#91a39d]">A clear record of your money movement</p></div><div className="flex flex-wrap gap-2 self-start"><button onClick={exportCsv} className="flex items-center gap-2 rounded-xl border border-[#e6eeeb] px-3 py-2 text-xs font-bold text-[#607871] hover:bg-[#f6faf8]"><Download size={14}/> Export CSV</button><button onClick={exportPdf} className="flex items-center gap-2 rounded-xl bg-[#0f766e] px-3 py-2 text-xs font-bold text-white hover:bg-[#0b625b]"><FileText size={14}/> Export PDF</button></div></div>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row"><div className="relative flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9aaba5]"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search category or note..." className="w-full rounded-xl border border-[#e8efec] bg-[#fbfcfb] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#5bb9a3]"/></div><select value={filterType} onChange={e=>setFilterType(e.target.value)} className="rounded-xl border border-[#e8efec] bg-[#fbfcfb] px-3 py-2.5 text-sm text-[#60766f] outline-none"><option value="all">All transactions</option><option value="expense">Expenses</option><option value="income">Income</option></select></div>
          {loading ? <div className="py-10 text-center text-sm text-[#91a39d]">Loading your transactions...</div> : filtered.length ? <div className="divide-y divide-[#eff3f1]">{filtered.slice(0,30).map(t=><TransactionRow key={t._id} item={t} onEdit={()=>{setEditing(t);setModal(true)}} onDelete={()=>deleteTransaction(t._id)}/>)}</div> : <EmptyMini text="No transactions found for this month. Add one to get started."/>}
          {filtered.length > 30 && <p className="pt-4 text-center text-xs text-[#91a39d]">Showing 30 of {filtered.length} transactions. Export CSV or PDF to see all.</p>}
        </section>
        <footer className="py-8 text-center text-[11px] text-[#a0afa9]">Made for mindful money habits · PocketWise</footer>
      </main>

      <nav aria-label="Main navigation" className="mobile-bottom-nav fixed bottom-0 left-0 right-0 z-30 border-t border-[#e5eeea] bg-white/95 px-2 pb-[max(7px,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl md:hidden">
        <div className="mobile-bottom-nav-inner mx-auto grid max-w-xl items-center gap-1">
          <MobileNav icon={Home} label="Overview" active={tab==="overview"} onClick={()=>{setTab("overview");window.scrollTo({top:0,behavior:"smooth"});}}/>
          <MobileNav icon={Activity} label="Activity" active={tab==="activity"} onClick={()=>{setTab("activity");document.getElementById("activity-section")?.scrollIntoView({behavior:"smooth",block:"start"})}}/>
          <button type="button" aria-label="Add transaction" title="Add transaction" onClick={()=>{setEditing(null);setModal(true)}} className="mobile-add-transaction flex h-[52px] w-[52px] items-center justify-center justify-self-center rounded-[18px] border-[3px] border-[#f6f8f7] bg-[#0f766e] text-white shadow-md shadow-teal-900/15 transition-transform active:scale-95"><Plus size={23} strokeWidth={2.5}/></button>
          <MobileNav icon={Target} label="Budgets" active={tab==="budgets"} onClick={()=>{setTab("budgets");document.getElementById("budgets-section")?.scrollIntoView({behavior:"smooth"})}}/>
          <MobileNav icon={Wallet} label="Money" active={tab==="money"} onClick={()=>{setTab("money");document.getElementById("money-tracker")?.scrollIntoView({behavior:"smooth"})}}/>
          <MobileNav icon={Users} label="Circles" active={tab==="circles"} onClick={()=>{setTab("circles");document.getElementById("friend-circles")?.scrollIntoView({behavior:"smooth"})}}/>
        </div>
      </nav>

      {modal && <TransactionModal initial={editing} onClose={()=>{setModal(false);setEditing(null)}} onSave={saveTransaction}/>}
      {budgetOpen && <BudgetModal month={month} onClose={()=>setBudgetOpen(false)} onSave={saveBudget}/>}
      {toast && <div role="status" className="android-snackbar fixed bottom-[calc(82px+env(safe-area-inset-bottom))] left-1/2 z-[70] flex -translate-x-1/2 items-center gap-3 rounded-2xl bg-[#26332f] px-4 py-3 text-sm font-semibold text-white shadow-2xl md:bottom-6"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300"><Check size={15}/></span><span className="max-w-[75vw]">{toast}</span></div>}
    </div>
  );
}

function StatCard({label,value,icon:Icon,tint,foot}) {
  const styles = {rose:"bg-rose-50 text-rose-600",green:"bg-emerald-50 text-emerald-600",blue:"bg-blue-50 text-blue-600",amber:"bg-amber-50 text-amber-600"};
  return <div className="rounded-3xl border border-[#e8efec] bg-white p-5 shadow-soft"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-[#82968f]">{label}</span><span className={`flex h-9 w-9 items-center justify-center rounded-xl ${styles[tint]}`}><Icon size={18}/></span></div><div className="mt-3 font-display text-[25px] font-extrabold tracking-tight text-[#183b34]">{value}</div><p className="mt-1 text-[11px] text-[#9aaba5]">{foot}</p></div>;
}
function EmptyMini({text}) { return <div className="flex min-h-[130px] flex-col items-center justify-center px-4 text-center"><div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-[#eef7f3] text-[#0f907b]"><Wallet size={19}/></div><p className="max-w-xs text-xs leading-5 text-[#8da099]">{text}</p></div>; }
function TransactionRow({item,onEdit,onDelete}) {
  const Icon = iconFor(item.category); const isExpense = item.type==="expense";
  return <div className="group flex items-center gap-3 py-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{background:`${colorFor(item.category)}18`,color:colorFor(item.category)}}><Icon size={18}/></div><div className="min-w-0 flex-1"><div className="truncate text-sm font-bold text-[#29463e]">{item.note || item.category}</div><div className="mt-0.5 text-[11px] text-[#99aaa4]">{item.category} · {new Date(item.date).toLocaleDateString("en-IN",{day:"numeric",month:"short"})} · {item.paymentMethod}</div></div><div className={`whitespace-nowrap text-sm font-extrabold ${isExpense?"text-[#304d44]":"text-[#0e987d]"}`}>{isExpense?"−":"+"}{money(item.amount)}</div><div className="flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100"><button onClick={onEdit} title="Edit" className="rounded-lg p-2 text-[#91a39d] hover:bg-[#eef7f3] hover:text-[#0f766e]"><Edit3 size={14}/></button><button onClick={onDelete} title="Delete" className="rounded-lg p-2 text-[#91a39d] hover:bg-rose-50 hover:text-rose-600"><Trash2 size={14}/></button></div></div>;
}
function MobileNav({icon:Icon,label,active,onClick}) { return <button type="button" onClick={onClick} aria-current={active ? "page" : undefined} className={`flex min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-0 py-1 text-[10px] font-semibold leading-tight transition-colors ${active?"text-[#0f8271]":"text-[#849790]"}`}><span className={`flex h-[34px] w-[42px] items-center justify-center rounded-xl transition-colors ${active?"bg-[#eaf7f2]":"bg-transparent"}`}><Icon size={19} strokeWidth={active ? 2.5 : 2}/></span><span className="whitespace-nowrap">{label}</span></button>; }

function TransactionModal({initial,onClose,onSave}) {
  const [type,setType] = useState(initial?.type || "expense");
  const [amount,setAmount] = useState(initial?.amount ?? "");
  const [category,setCategory] = useState(initial?.category || "Food & dining");
  const [note,setNote] = useState(initial?.note || "");
  const [date,setDate] = useState(initial ? new Date(initial.date).toISOString().slice(0,10) : today());
  const [paymentMethod,setPaymentMethod] = useState(initial?.paymentMethod || "UPI");
  const [busy,setBusy] = useState(false);
  const choices = categories.filter(c=>type==="expense" ? !["Salary","Freelance"].includes(c.name) : ["Salary","Freelance","Other"].includes(c.name));
  const submit = async e => { e.preventDefault(); if(Number(amount)<=0)return; setBusy(true); await onSave({type,amount:Number(amount),category,note,date,paymentMethod}); setBusy(false); };
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#102b26]/45 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><form onSubmit={submit} className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-6"><div className="mb-5 flex items-center justify-between"><div><h2 className="font-display text-xl font-extrabold">{initial?"Edit transaction":"Add transaction"}</h2><p className="mt-1 text-xs text-[#91a39d]">Every little entry helps you see the full picture.</p></div><button type="button" onClick={onClose} className="rounded-xl bg-[#f3f7f5] p-2 text-[#71877f]"><X size={18}/></button></div>
    <div className="mb-5 grid grid-cols-2 rounded-xl bg-[#f1f6f3] p-1"><button type="button" onClick={()=>{setType("expense");setCategory("Food & dining")}} className={`rounded-lg py-2.5 text-sm font-bold ${type==="expense"?"bg-white text-[#d66a56] shadow-sm":"text-[#8da099]"}`}>Expense</button><button type="button" onClick={()=>{setType("income");setCategory("Salary")}} className={`rounded-lg py-2.5 text-sm font-bold ${type==="income"?"bg-white text-[#0d9279] shadow-sm":"text-[#8da099]"}`}>Income</button></div>
    <label className="mb-1.5 block text-xs font-bold text-[#5d756c]">Amount (₹)</label><div className="mb-4 flex items-center rounded-xl border border-[#dce9e3] px-3 focus-within:border-[#3da991]"><span className="text-lg font-bold text-[#0f766e]">₹</span><input required min="0.01" step="0.01" type="number" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00" className="w-full bg-transparent px-2 py-3 text-xl font-extrabold outline-none" autoFocus/></div>
    <label className="mb-1.5 block text-xs font-bold text-[#5d756c]">Category</label><div className="mb-4 grid grid-cols-2 gap-2">{choices.map(c=><button type="button" key={c.name} onClick={()=>setCategory(c.name)} className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold ${category===c.name?"border-[#50b69e] bg-[#eaf7f2] text-[#087b68]":"border-[#e8efec] text-[#6d837b]"}`}><span className="h-2 w-2 rounded-full" style={{background:c.color}}/>{c.name}</button>)}</div>
    <label className="mb-1.5 block text-xs font-bold text-[#5d756c]">What was it for? <span className="font-normal text-[#9aaba5]">(optional)</span></label><input value={note} onChange={e=>setNote(e.target.value)} placeholder="e.g. Lunch with friends" className="mb-4 w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-sm outline-none focus:border-[#50b69e]"/>
    <div className="mb-5 grid grid-cols-2 gap-3"><div><label className="mb-1.5 block text-xs font-bold text-[#5d756c]">Date</label><input required type="date" value={date} onChange={e=>setDate(e.target.value)} className="w-full rounded-xl border border-[#e3ece7] px-2 py-3 text-xs outline-none"/></div><div><label className="mb-1.5 block text-xs font-bold text-[#5d756c]">Paid via</label><select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)} className="w-full rounded-xl border border-[#e3ece7] px-2 py-3 text-xs outline-none">{["UPI","Cash","Card","Bank transfer","Other"].map(x=><option key={x}>{x}</option>)}</select></div></div>
    <button disabled={busy} className="w-full rounded-xl bg-[#0f766e] py-3.5 text-sm font-extrabold text-white shadow-lg shadow-teal-900/15 disabled:opacity-60">{busy?"Saving...":initial?"Save changes":"Save transaction"}</button>
  </form></div>;
}

function BudgetModal({month,onClose,onSave}) {
  const [category,setCategory] = useState("Food & dining"); const [limit,setLimit] = useState(""); const [busy,setBusy] = useState(false);
  const submit = async e=>{e.preventDefault();setBusy(true);await onSave({category,limit:Number(limit)});setBusy(false);};
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#102b26]/45 p-0 backdrop-blur-sm sm:items-center sm:p-4"><form onSubmit={submit} className="w-full max-w-sm rounded-t-[28px] bg-white p-6 shadow-2xl sm:rounded-[28px]"><div className="mb-5 flex items-center justify-between"><div><h2 className="font-display text-xl font-extrabold">Set a budget</h2><p className="mt-1 text-xs text-[#91a39d]">{monthLabel(month)}</p></div><button type="button" onClick={onClose} className="rounded-xl bg-[#f3f7f5] p-2"><X size={18}/></button></div><label className="mb-1.5 block text-xs font-bold text-[#5d756c]">Category</label><select value={category} onChange={e=>setCategory(e.target.value)} className="mb-4 w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-sm">{categories.filter(c=>!["Salary","Freelance"].includes(c.name)).map(c=><option key={c.name}>{c.name}</option>)}</select><label className="mb-1.5 block text-xs font-bold text-[#5d756c]">Monthly limit (₹)</label><input required min="1" type="number" value={limit} onChange={e=>setLimit(e.target.value)} placeholder="e.g. 5000" className="mb-5 w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-sm outline-none focus:border-[#50b69e]"/><button disabled={busy} className="w-full rounded-xl bg-[#0f766e] py-3.5 text-sm font-extrabold text-white">{busy?"Saving...":"Save budget"}</button></form></div>;
}

function ThemeIcon() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const sync = () => setDark(document.documentElement.classList.contains("dark"));
    window.addEventListener("pocketwise-theme-change", sync);
    return () => window.removeEventListener("pocketwise-theme-change", sync);
  }, []);
  return dark ? <Sun size={17}/> : <Moon size={17}/>;
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function changeMode(nextMode) {
    setMode(nextMode); setError(""); setNotice(""); setPassword(""); setConfirmPassword(""); setOtp(""); setResetToken("");
  }

  async function requestOtp() {
    const response = await fetch(`${API}/auth/forgot-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Could not send a verification code.");
    setNotice(data.message || "If an account exists for that email, a verification code has been sent.");
    setMode("verify");
  }

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "forgot") {
        await requestOtp();
        return;
      }
      if (mode === "verify") {
        const response = await fetch(`${API}/auth/verify-reset-otp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, otp }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Could not verify the code.");
        setResetToken(data.resetToken);
        setNotice(data.message || "Email verified. You can now create a new password.");
        setMode("reset");
        return;
      }
      if (mode === "reset") {
        if (password.length < 8) throw new Error("Password must contain at least 8 characters.");
        if (password !== confirmPassword) throw new Error("The passwords do not match.");
        const response = await fetch(`${API}/auth/reset-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, resetToken, password }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Could not reset your password.");
        changeMode("login");
        setNotice("Password reset successfully. Please sign in with your new password.");
        return;
      }
      const response = await fetch(`${API}/auth/${mode}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, email, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not authenticate.");
      onAuthenticated(data.user);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const title = mode === "login" ? "Welcome back" : mode === "register" ? "Create your account" : mode === "forgot" ? "Forgot password?" : mode === "verify" ? "Verify your email" : "Create a new password";
  const description = mode === "login" ? "Sign in to securely access your finances." : mode === "register" ? "Your existing PocketWise records will be linked to your first account." : mode === "forgot" ? "Enter your registered email address and we will send you a 6-digit code." : mode === "verify" ? `Enter the 6-digit verification code sent to ${email}.` : "Choose a strong password with at least 8 characters.";

  return <div className="auth-shell flex min-h-screen items-center justify-center px-4 py-10"><div className="w-full max-w-md rounded-[30px] border border-[#e7efeb] bg-white p-7 shadow-2xl sm:p-9">
    <div className="mb-7 flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0f766e] text-white"><Wallet size={24}/></div><div><h1 className="font-display text-2xl font-extrabold text-[#173b35]">pocketwise<span className="text-[#0f9b83">.</span></h1><p className="text-xs text-[#91a39d]">Your money, in focus</p></div></div>
    <h2 className="font-display text-2xl font-extrabold text-[#173b35]">{title}</h2><p className="mt-2 text-sm text-[#82968f]">{description}</p>
    <form onSubmit={submit} className="mt-6 space-y-4">
      {mode === "register" && <div><label className="mb-1.5 block text-xs font-bold text-[#5d756c]">Your name</label><input required minLength={2} value={name} onChange={e=>setName(e.target.value)} autoComplete="name" className="w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-sm outline-none focus:border-[#50b69e]" placeholder="Enter your name"/></div>}
      {(mode !== "verify" && mode !== "reset") && <div><label className="mb-1.5 block text-xs font-bold text-[#5d756c]">Email address</label><input required type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" className="w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-sm outline-none focus:border-[#50b69e]" placeholder="you@example.com"/></div>}
      {mode === "verify" && <div><label className="mb-1.5 block text-xs font-bold text-[#5d756c]">6-digit verification code</label><input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g, "").slice(0,6))} className="w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-center text-xl font-extrabold tracking-[0.45em] outline-none focus:border-[#50b69e]" placeholder="000000"/></div>}
      {(mode === "login" || mode === "register" || mode === "reset") && <div><label className="mb-1.5 block text-xs font-bold text-[#5d756c]">{mode === "reset" ? "New password" : "Password"}</label><input required minLength={mode === "register" || mode === "reset" ? 8 : 1} type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} className="w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-sm outline-none focus:border-[#50b69e]" placeholder={mode === "login" ? "Your password" : "At least 8 characters"}/></div>}
      {mode === "reset" && <div><label className="mb-1.5 block text-xs font-bold text-[#5d756c]">Confirm new password</label><input required minLength={8} type="password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} autoComplete="new-password" className="w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-sm outline-none focus:border-[#50b69e]" placeholder="Re-enter your new password"/></div>}
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-700">{notice}</p>}
      <button disabled={busy} className="w-full rounded-xl bg-[#0f766e] py-3.5 text-sm font-extrabold text-white shadow-lg shadow-teal-900/15 disabled:opacity-60">{busy ? "Please wait..." : mode === "login" ? "Sign in" : mode === "register" ? "Create account" : mode === "forgot" ? "Send verification code" : mode === "verify" ? "Verify code" : "Reset password"}</button>
    </form>
    {mode === "login" && <p className="mt-4 text-center text-sm"><button onClick={()=>changeMode("forgot")} className="font-extrabold text-[#0f8271]">Forgot password?</button></p>}
    {mode === "verify" && <p className="mt-4 text-center text-sm text-[#82968f]">Didn't receive the code? <button disabled={busy} onClick={async()=>{setBusy(true);setError("");setNotice("");try{await requestOtp();}catch(err){setError(err.message);}finally{setBusy(false);}}} className="font-extrabold text-[#0f8271] disabled:opacity-50">Resend code</button></p>}
    {(mode === "login" || mode === "register") ? <p className="mt-6 text-center text-sm text-[#82968f]">{mode === "login" ? "New to PocketWise?" : "Already have an account?"} <button onClick={()=>changeMode(mode === "login" ? "register" : "login")} className="font-extrabold text-[#0f8271]">{mode === "login" ? "Create account" : "Sign in"}</button></p> : <p className="mt-6 text-center text-sm"><button onClick={()=>changeMode("login")} className="font-extrabold text-[#0f8271]">Back to sign in</button></p>}
    {(mode === "login" || mode === "register") && <p className="mt-5 text-center text-[11px] leading-5 text-[#9aaba5]">Your login stays active on this device for up to 21 days. Your password is never saved in browser storage.</p>}
  </div></div>;
}

function themeStorageKey(user) {
  // The authenticated account ID keeps preferences isolated between users
  // who share the same browser or device.
  const accountId = user?.id || user?._id || user?.email;
  return accountId ? `pocketwise-theme:${String(accountId).toLowerCase()}` : null;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  // Load and save the theme separately for each authenticated account.
  useEffect(() => {
    // Wait for session restoration before touching the legacy shared setting.
    // If a session exists, it is safe to migrate that setting to that account.
    if (!user && checking) return;

    const key = themeStorageKey(user);
    let savedTheme = key ? localStorage.getItem(key) : null;
    const legacyTheme = localStorage.getItem("pocketwise-theme");
    if (key && savedTheme === null && legacyTheme !== null) {
      savedTheme = legacyTheme;
      localStorage.setItem(key, legacyTheme);
    }
    document.documentElement.classList.toggle("dark", savedTheme === "dark");
    // The legacy key is removed so it can never be shared by future accounts.
    localStorage.removeItem("pocketwise-theme");
    window.dispatchEvent(new Event("pocketwise-theme-change"));

    const toggleListener = () => {
      if (!key) return;
      const isDark = document.documentElement.classList.toggle("dark");
      localStorage.setItem(key, isDark ? "dark" : "light");
      window.dispatchEvent(new Event("pocketwise-theme-change"));
    };
    window.addEventListener("pocketwise-toggle-theme", toggleListener);
    return () => window.removeEventListener("pocketwise-toggle-theme", toggleListener);
  }, [user, checking]);

  // Restore the currently authenticated session.
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch(`${API}/auth/me`, { credentials: "include" });
        if (r.ok) {
          const data = await r.json();
          setUser(data.user);
        }
      } catch { /* backend may be starting */ }
      finally { setChecking(false); }
    })();
  }, []);

  async function logout() {
    await fetch(`${API}/auth/logout`, { method: "POST", credentials: "include" }).catch(() => {});
    setUser(null);
  }

  if (checking) return <div className="flex min-h-screen items-center justify-center text-sm font-semibold text-[#0f766e]">Loading PocketWise...</div>;
  return user ? <Dashboard user={user} onLogout={logout}/> : <AuthScreen onAuthenticated={setUser}/>;
}
