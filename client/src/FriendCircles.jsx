import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CircleDollarSign, Plus, Users, Wallet, Trash2, X, ReceiptText, HandCoins, RefreshCw, FileText } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

const today = () => new Date().toISOString().slice(0, 10);
const money = n => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(n || 0));
const field = "w-full rounded-xl border border-[#e3ece7] bg-white px-3 py-3 text-sm text-[#29463e] outline-none focus:border-[#50b69e]";
const label = "mb-1.5 block text-xs font-bold text-[#5d756c]";

export default function FriendCircles({ api, onToast }) {
  const [circles, setCircles] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [showExpense, setShowExpense] = useState(false);
  const [showMember, setShowMember] = useState(false);
  const [busy, setBusy] = useState(false);

  const request = async (url, options = {}) => {
    const res = await fetch(`${api}${url}`, { credentials: "include", ...options, headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Request failed. Please try again.");
    return data;
  };

  const loadCircles = async (keepSelected = true) => {
    setLoading(true); setError("");
    try {
      const data = await request("/circles");
      setCircles(data);
      const nextId = keepSelected && data.some(c => c._id === selectedId) ? selectedId : (data[0]?._id || "");
      setSelectedId(nextId);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  const loadDetail = async id => {
    if (!id) { setDetail(null); return; }
    setDetailLoading(true);
    try { setDetail(await request(`/circles/${id}`)); }
    catch (e) { setError(e.message); }
    finally { setDetailLoading(false); }
  };

  useEffect(() => { loadCircles(false); }, []);
  useEffect(() => { loadDetail(selectedId); }, [selectedId]);

  const memberName = id => detail?.circle.members.find(m => String(m._id) === String(id))?.name || "Unknown";
  const totalPaid = detail?.expenses.reduce((sum, x) => sum + Number(x.amount), 0) || 0;
  const perPerson = detail?.circle.members.length ? totalPaid / detail.circle.members.length : 0;

  function exportCirclePdf() {
    if (!detail?.circle) return;
    const { circle, expenses = [], settlements = [], members = [] } = detail;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const navy = [22, 54, 65];
    const teal = [15, 118, 110];
    const muted = [100, 116, 139];
    const line = [226, 232, 240];
    const formatDate = value => value ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
    const nameById = new Map((circle.members || []).map(m => [String(m._id), m.name]));
    const getName = id => nameById.get(String(id)) || "Unknown member";
    const totalSettled = settlements.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const pdfMoney = value => `INR ${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const safeName = String(circle.name || "friend-circle").replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "friend-circle";

    // Cover/header block
    doc.setFillColor(...navy);
    doc.rect(0, 0, pageWidth, 54, "F");
    doc.setFillColor(...teal);
    doc.roundedRect(14, 12, 26, 7, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("POCKETWISE  |  FRIEND CIRCLE", 17, 16.8);
    doc.setFontSize(20);
    const titleLines = doc.splitTextToSize(String(circle.name || "Friend Circle"), pageWidth - 28);
    doc.text(titleLines.slice(0, 2), 14, 30);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(218, 232, 235);
    doc.text(`Trip report generated on ${formatDate(new Date())}`, 14, 48);

    let y = 58;
    doc.setTextColor(...navy);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("TRIP OVERVIEW", 14, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...muted);
    const description = String(circle.description || "No trip description provided.");
    const descLines = doc.splitTextToSize(description, pageWidth - 28);
    doc.text(descLines, 14, y);
    y += Math.max(7, descLines.length * 4.5 + 3);

    const summaryGap = 3;
    const summaryW = (pageWidth - 28 - summaryGap * 2) / 3;
    const summary = [
      ["TOTAL EXPENSES", pdfMoney(expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0))],
      ["SETTLEMENTS RECORDED", pdfMoney(totalSettled)],
      ["MEMBERS", String(circle.members?.length || 0)]
    ];
    summary.forEach((item, index) => {
      const x = 14 + index * (summaryW + summaryGap);
      doc.setFillColor(240, 248, 246);
      doc.roundedRect(x, y, summaryW, 17, 2, 2, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(...muted);
      doc.text(item[0], x + 3, y + 6);
      doc.setFontSize(10);
      doc.setTextColor(...teal);
      doc.text(item[1], x + 3, y + 12.5);
    });
    y += 25;

    const sectionTitle = title => {
      if (y > pageHeight - 35) { doc.addPage(); y = 18; }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(...navy);
      doc.text(title, 14, y);
      y += 3;
    };
    const tableOptions = (extra = {}) => ({
      startY: y,
      margin: { left: 14, right: 14, bottom: 18 },
      theme: "grid",
      styles: { font: "helvetica", fontSize: 8, cellPadding: 2.5, textColor: [51, 65, 85], lineColor: line, lineWidth: 0.15, overflow: "linebreak", valign: "middle" },
      headStyles: { fillColor: teal, textColor: [255, 255, 255], fontStyle: "bold", fontSize: 8 },
      alternateRowStyles: { fillColor: [247, 250, 249] },
      ...extra
    });

    sectionTitle("CIRCLE MEMBERS");
    autoTable(doc, tableOptions({
      head: [["#", "Member name", "Current net position"]],
      body: (circle.members || []).map((m, i) => {
        const balance = members.find(x => String(x.memberId) === String(m._id));
        const net = Number(balance?.net || 0);
        return [String(i + 1), m.name, Math.abs(net) < 0.01 ? "Settled" : net > 0 ? `Gets ${pdfMoney(net)}` : `Owes ${pdfMoney(Math.abs(net))}`];
      }),
      columnStyles: { 0: { cellWidth: 12 }, 2: { cellWidth: 48 } }
    }));
    y = doc.lastAutoTable.finalY + 10;

    sectionTitle(`EXPENSE HISTORY  (${expenses.length})`);
    autoTable(doc, tableOptions({
      head: [["Date", "Description", "Category", "Paid by", "Shared with", "Amount"]],
      body: expenses.length ? expenses.map(e => [
        formatDate(e.date), e.title || "—", e.category || "Other", getName(e.paidBy),
        (e.participants || []).map(getName).join(", ") || "—", pdfMoney(e.amount)
      ]) : [[{ content: "No expenses recorded for this circle.", colSpan: 6, styles: { halign: "center", textColor: muted } }]],
      columnStyles: { 0: { cellWidth: 22 }, 2: { cellWidth: 22 }, 3: { cellWidth: 25 }, 5: { cellWidth: 25, halign: "right" } },
      didParseCell: data => { if (data.section === "body" && data.column.index === 5) data.cell.styles.fontStyle = "bold"; }
    }));
    y = doc.lastAutoTable.finalY + 10;

    sectionTitle(`SETTLEMENT HISTORY  (${settlements.length})`);
    autoTable(doc, tableOptions({
      head: [["Date", "Paid by", "Paid to", "Note / description", "Amount"]],
      body: settlements.length ? settlements.map(item => [formatDate(item.date), getName(item.fromMember), getName(item.toMember), item.note || "Settlement", pdfMoney(item.amount)]) : [[{ content: "No settlements recorded for this circle.", colSpan: 5, styles: { halign: "center", textColor: muted } }]],
      columnStyles: { 0: { cellWidth: 25 }, 4: { cellWidth: 30, halign: "right" } },
      didParseCell: data => { if (data.section === "body" && data.column.index === 4) { data.cell.styles.textColor = [5, 150, 105]; data.cell.styles.fontStyle = "bold"; } }
    }));

    const pageCount = doc.internal.getNumberOfPages();
    for (let page = 1; page <= pageCount; page++) {
      doc.setPage(page);
      doc.setDrawColor(...line);
      doc.line(14, pageHeight - 12, pageWidth - 14, pageHeight - 12);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(...muted);
      doc.text("PocketWise · Friend Circle Report", 14, pageHeight - 7);
      doc.text(`Page ${page} of ${pageCount}`, pageWidth - 14, pageHeight - 7, { align: "right" });
    }
    doc.save(`${safeName}-trip-report.pdf`);
  }

  async function createCircle(data) {
    setBusy(true);
    try {
      const circle = await request("/circles", { method: "POST", body: JSON.stringify(data) });
      await loadCircles(false); setSelectedId(circle._id); setShowCreate(false); onToast("Friend Circle created");
    } catch (e) { onToast(e.message); }
    finally { setBusy(false); }
  }
  async function addMember(name) {
    setBusy(true);
    try { await request(`/circles/${selectedId}/members`, { method: "POST", body: JSON.stringify({ name }) }); await loadDetail(selectedId); await loadCircles(); setShowMember(false); onToast("Friend added"); }
    catch (e) { onToast(e.message); }
    finally { setBusy(false); }
  }
  async function addExpense(data) {
    setBusy(true);
    try { await request(`/circles/${selectedId}/expenses`, { method: "POST", body: JSON.stringify(data) }); await loadDetail(selectedId); await loadCircles(); setShowExpense(false); onToast("Expense added to circle"); }
    catch (e) { onToast(e.message); }
    finally { setBusy(false); }
  }
  async function deleteExpense(id) {
    if (!window.confirm("Delete this group expense? Balances will be recalculated.")) return;
    try { await request(`/circles/${selectedId}/expenses/${id}`, { method: "DELETE" }); await loadDetail(selectedId); await loadCircles(); onToast("Expense deleted"); }
    catch (e) { onToast(e.message); }
  }
  async function settle(item) {
    if (!window.confirm(`${item.fromName} paid ${money(item.amount)} to ${item.toName}?`)) return;
    try {
      await request(`/circles/${selectedId}/settlements`, { method: "POST", body: JSON.stringify({ fromMember: item.fromMember, toMember: item.toMember, amount: item.amount, note: "Settled suggested balance", date: today() }) });
      await loadDetail(selectedId); await loadCircles(); onToast("Settlement recorded");
    } catch (e) { onToast(e.message); }
  }
  async function deleteCircle() {
    if (!window.confirm("Delete this circle, all its expenses and settlement history? This cannot be undone.")) return;
    try { await request(`/circles/${selectedId}`, { method: "DELETE" }); setDetail(null); setSelectedId(""); await loadCircles(false); onToast("Circle deleted"); }
    catch (e) { onToast(e.message); }
  }

  return <section id="friend-circles" className="mt-6 scroll-mt-24 rounded-3xl border border-[#e8efec] bg-white p-5 shadow-soft md:p-6">
    <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e7f6f0] text-[#0f8271]"><Users size={21}/></div><div><h2 className="font-display text-xl font-extrabold text-[#173b35]">Friend Circles</h2><p className="mt-1 text-xs text-[#91a39d]">Track group spending and settle up without calculations.</p></div></div>
      <button onClick={() => setShowCreate(true)} className="flex items-center justify-center gap-2 rounded-xl bg-[#0f766e] px-4 py-3 text-sm font-bold text-white hover:bg-[#0b625b]"><Plus size={16}/> Create circle</button>
    </div>
    {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error} <button onClick={() => {setError("");loadCircles();}} className="ml-2 font-bold underline">Retry</button></div>}
    {loading ? <div className="py-10 text-center text-sm text-[#91a39d]">Loading circles...</div> : circles.length === 0 ? <div className="rounded-2xl border border-dashed border-[#dce9e3] bg-[#fbfdfc] px-5 py-10 text-center"><div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf7f2] text-[#0f8271]"><Users size={22}/></div><h3 className="font-display font-extrabold text-[#29463e]">Your first group starts here</h3><p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-[#91a39d]">Create a circle for a trip, dinner, flatmates or any shared activity. Add expenses and PocketWise will calculate who owes whom.</p><button onClick={() => setShowCreate(true)} className="mt-4 rounded-xl bg-[#0f766e] px-4 py-2.5 text-xs font-bold text-white">Create your first circle</button></div> : <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
      <div className="space-y-2">
        {circles.map(c => <button key={c._id} onClick={() => setSelectedId(c._id)} className={`w-full rounded-2xl border p-3 text-left transition ${selectedId === c._id ? "border-[#75c7b1] bg-[#f0faf6]" : "border-[#edf2ef] hover:bg-[#fafcfb]"}`}><div className="flex items-center gap-2"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e8f5f0] text-[#0f8271]"><Users size={17}/></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-[#29463e]">{c.name}</p><p className="text-[10px] text-[#91a39d]">{c.members.length} friends · {c.expenseCount} expenses</p></div><ArrowRight size={15} className="text-[#9aaba5]"/></div><p className="mt-2 text-xs font-extrabold text-[#0f766e]">{money(c.totalExpenses)}</p></button>)}
      </div>
      <div className="min-w-0">
        {detailLoading || !detail ? <div className="py-12 text-center text-sm text-[#91a39d]">Loading circle details...</div> : <>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-display text-xl font-extrabold text-[#173b35]">{detail.circle.name}</h3><p className="mt-1 text-xs text-[#91a39d]">{detail.circle.description || "Shared expenses and balances"}</p></div><div className="flex flex-wrap gap-2"><button onClick={exportCirclePdf} className="flex items-center gap-1.5 rounded-xl bg-[#0f766e] px-3 py-2 text-xs font-bold text-white hover:bg-[#0b625b]"><FileText size={14}/> Download PDF</button><button onClick={() => setShowMember(true)} className="flex items-center gap-1.5 rounded-xl border border-[#e4ece8] px-3 py-2 text-xs font-bold text-[#607871]"><Plus size={14}/> Add friend</button><button onClick={deleteCircle} title="Delete circle" className="rounded-xl border border-rose-100 p-2 text-rose-500 hover:bg-rose-50"><Trash2 size={15}/></button></div></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3"><SummaryCard label="Total group spend" value={money(totalPaid)} icon={Wallet}/><SummaryCard label="Average per member" value={money(perPerson)} icon={CircleDollarSign}/><SummaryCard label="Expenses recorded" value={detail.expenses.length} icon={ReceiptText}/></div>
          <div className="mt-5 grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
            <div className="rounded-2xl border border-[#edf2ef] p-4"><div className="mb-3 flex items-center justify-between"><h4 className="text-sm font-extrabold text-[#29463e]">Members & balances</h4><span className="text-[10px] font-semibold text-[#91a39d]">Net position</span></div><div className="space-y-3">{detail.members.map(m => <div key={m.memberId} className="flex items-center gap-2"><div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e9f5f0] text-xs font-extrabold text-[#0f766e]">{m.name.slice(0,1).toUpperCase()}</div><span className="min-w-0 flex-1 truncate text-xs font-bold text-[#4e6860]">{m.name}</span><span className={`text-xs font-extrabold ${m.net > 0.009 ? "text-emerald-600" : m.net < -0.009 ? "text-rose-500" : "text-[#91a39d]"}`}>{m.net > 0.009 ? `Gets ${money(m.net)}` : m.net < -0.009 ? `Owes ${money(Math.abs(m.net))}` : "Settled"}</span></div>)}</div></div>
            <div className="rounded-2xl border border-[#edf2ef] p-4"><div className="mb-3 flex items-center justify-between gap-2"><div><h4 className="text-sm font-extrabold text-[#29463e]">Settle up</h4><p className="mt-0.5 text-[10px] text-[#91a39d]">Suggested transfers to clear balances</p></div><HandCoins size={19} className="text-[#0f8271]"/></div>{detail.suggested.length ? <div className="space-y-2">{detail.suggested.map((s,i)=><div key={`${s.fromMember}-${s.toMember}-${i}`} className="flex flex-wrap items-center gap-2 rounded-xl bg-[#f7faf8] p-3"><div className="min-w-0 flex-1"><p className="text-xs font-bold text-[#29463e]">{s.fromName} <ArrowRight size={12} className="mx-1 inline"/> {s.toName}</p><p className="mt-0.5 text-[10px] text-[#91a39d]">{s.fromName} pays {s.toName}</p></div><strong className="text-sm text-[#173b35]">{money(s.amount)}</strong><button onClick={() => settle(s)} className="flex items-center gap-1 rounded-lg bg-[#e5f6ef] px-2.5 py-2 text-[10px] font-extrabold text-[#0b806c]"><Check size={13}/> Mark paid</button></div>)}</div> : <div className="rounded-xl bg-[#f1faf6] p-4 text-center"><Check size={20} className="mx-auto text-emerald-600"/><p className="mt-1 text-xs font-bold text-emerald-700">Everyone is settled up!</p></div>}</div>
          </div>
          <div className="mt-5 rounded-2xl border border-[#edf2ef] p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-sm font-extrabold text-[#29463e]">Expense history</h4><p className="mt-0.5 text-[10px] text-[#91a39d]">Who paid and who shares each expense</p></div><button onClick={() => setShowExpense(true)} className="flex items-center gap-1.5 rounded-xl bg-[#0f766e] px-3 py-2.5 text-xs font-bold text-white"><Plus size={14}/> Add expense</button></div>{detail.expenses.length ? <div className="divide-y divide-[#eff3f1]">{detail.expenses.map(e=><div key={e._id} className="flex items-start gap-3 py-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f0f6f3] text-[#0f8271]"><ReceiptText size={17}/></div><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-[#29463e]">{e.title}</p><p className="mt-1 text-[10px] text-[#91a39d]">Paid by {memberName(e.paidBy)} · Split between {e.participants.map(memberName).join(", ")}</p><p className="mt-0.5 text-[10px] text-[#a0afa9]">{new Date(e.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {e.category}</p></div><strong className="whitespace-nowrap text-xs text-[#29463e]">{money(e.amount)}</strong><button onClick={() => deleteExpense(e._id)} title="Delete expense" className="rounded-lg p-1.5 text-[#aab8b2] hover:bg-rose-50 hover:text-rose-500"><X size={14}/></button></div>)}</div> : <div className="py-7 text-center text-xs text-[#91a39d]">No expenses yet. Add the first group expense.</div>}</div>
          {detail.settlements.length > 0 && <div className="mt-4 rounded-2xl border border-[#edf2ef] p-4"><h4 className="mb-2 text-sm font-extrabold text-[#29463e]">Settlement history</h4>{detail.settlements.map(s=><div key={s._id} className="flex items-center justify-between border-t border-[#f0f3f1] py-2 text-xs"><span className="text-[#607871]">{memberName(s.fromMember)} paid {memberName(s.toMember)}</span><strong className="text-emerald-600">{money(s.amount)}</strong></div>)}</div>}
        </>}
      </div>
    </div>}
    {showCreate && <CreateCircleModal busy={busy} onClose={() => setShowCreate(false)} onSave={createCircle}/>}
    {showExpense && detail && <ExpenseModal members={detail.circle.members} busy={busy} onClose={() => setShowExpense(false)} onSave={addExpense}/>}
    {showMember && <MemberModal busy={busy} onClose={() => setShowMember(false)} onSave={addMember}/>}
  </section>;
}

function SummaryCard({ label, value, icon: Icon }) { return <div className="rounded-2xl bg-[#f7faf8] p-3"><div className="flex items-center justify-between text-[#82968f]"><span className="text-[10px] font-semibold">{label}</span><Icon size={16}/></div><p className="mt-2 font-display text-lg font-extrabold text-[#173b35]">{value}</p></div>; }

function CreateCircleModal({ busy, onClose, onSave }) {
  const [name,setName] = useState(""); const [description,setDescription] = useState(""); const [friends,setFriends] = useState(["",""]);
  const setFriend = (i,v) => setFriends(old => old.map((x,j)=>j===i?v:x));
  return <ModalShell title="Create Friend Circle" subtitle="Start a trip, outing or shared activity." onClose={onClose}><form onSubmit={e=>{e.preventDefault();onSave({name,description,members:friends});}}><label className={label}>Circle name</label><input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Goa Trip 2026" className={`${field} mb-3`}/><label className={label}>Description (optional)</label><input maxLength={240} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Weekend trip with college friends" className={`${field} mb-3`}/><div className="mb-2 flex items-center justify-between"><label className={label}>Friends (minimum 2)</label><button type="button" onClick={()=>setFriends(x=>[...x,""])} className="text-xs font-bold text-[#0f8271]">+ Add another</button></div><div className="mb-5 space-y-2">{friends.map((f,i)=><input key={i} required value={f} onChange={e=>setFriend(i,e.target.value)} placeholder={`Friend ${i+1} name`} className={field}/>)}</div><ModalActions busy={busy} submitLabel="Create circle" onClose={onClose}/></form></ModalShell>;
}
function MemberModal({ busy, onClose, onSave }) { const [name,setName]=useState(""); return <ModalShell title="Add a friend" subtitle="Add another member to this circle." onClose={onClose}><form onSubmit={e=>{e.preventDefault();onSave(name);}}><label className={label}>Friend name</label><input required maxLength={60} autoFocus value={name} onChange={e=>setName(e.target.value)} placeholder="Enter friend's name" className={`${field} mb-5`}/><ModalActions busy={busy} submitLabel="Add friend" onClose={onClose}/></form></ModalShell>; }
function ExpenseModal({ members, busy, onClose, onSave }) {
  const [title,setTitle]=useState(""); const [category,setCategory]=useState("Food"); const [amount,setAmount]=useState(""); const [paidBy,setPaidBy]=useState(String(members[0]?._id||"")); const [participants,setParticipants]=useState(members.map(m=>String(m._id))); const [date,setDate]=useState(today());
  const toggle = id => setParticipants(old => old.includes(id) ? old.filter(x=>x!==id) : [...old,id]);
  return <ModalShell title="Add group expense" subtitle="Choose who paid and who shares this expense." onClose={onClose}><form onSubmit={e=>{e.preventDefault();onSave({title,category,amount:Number(amount),paidBy,participants,date});}}><label className={label}>Expense description</label><input required maxLength={100} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Hotel booking" className={`${field} mb-3`}/><div className="mb-3 grid grid-cols-2 gap-3"><div><label className={label}>Amount (₹)</label><input required min="0.01" step="0.01" type="number" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="2500" className={field}/></div><div><label className={label}>Category</label><select value={category} onChange={e=>setCategory(e.target.value)} className={field}>{["Food","Hotel","Travel","Fuel","Shopping","Tickets","Other"].map(x=><option key={x}>{x}</option>)}</select></div></div><label className={label}>Who paid?</label><select required value={paidBy} onChange={e=>setPaidBy(e.target.value)} className={`${field} mb-3`}>{members.map(m=><option key={m._id} value={m._id}>{m.name}</option>)}</select><label className={label}>Split this expense between</label><div className="mb-3 grid grid-cols-2 gap-2">{members.map(m=>{const id=String(m._id);return <label key={id} className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-xs font-semibold ${participants.includes(id)?"border-[#79c9b4] bg-[#effaf5] text-[#0c806d]":"border-[#e8efec] text-[#71877f]"}`}><input type="checkbox" checked={participants.includes(id)} onChange={()=>toggle(id)} className="accent-[#0f766e]"/>{m.name}</label>;})}</div><p className="mb-3 text-[10px] text-[#91a39d]">Each selected friend is assigned an equal share of this expense. You can exclude friends who did not participate.</p><label className={label}>Expense date</label><input required type="date" value={date} onChange={e=>setDate(e.target.value)} className={`${field} mb-5`}/><ModalActions busy={busy} submitLabel="Save expense" onClose={onClose} disabled={!participants.length || Number(amount)<=0}/></form></ModalShell>;
}
function ModalShell({ title, subtitle, onClose, children }) { return <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#102b26]/45 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-6"><div className="mb-5 flex items-start justify-between"><div><h3 className="font-display text-xl font-extrabold text-[#173b35]">{title}</h3><p className="mt-1 text-xs text-[#91a39d]">{subtitle}</p></div><button type="button" onClick={onClose} className="rounded-xl bg-[#f3f7f5] p-2 text-[#71877f]"><X size={17}/></button></div>{children}</div></div>; }
function ModalActions({ busy, submitLabel, onClose, disabled = false }) { return <div className="flex gap-2"><button type="button" onClick={onClose} className="flex-1 rounded-xl border border-[#e3ece7] py-3 text-sm font-bold text-[#71877f]">Cancel</button><button disabled={busy || disabled} className="flex-1 rounded-xl bg-[#0f766e] py-3 text-sm font-extrabold text-white disabled:opacity-50">{busy ? "Saving..." : submitLabel}</button></div>; }
