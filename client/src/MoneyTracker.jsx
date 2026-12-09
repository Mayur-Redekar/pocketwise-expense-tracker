import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft, ArrowUpRight, CircleDollarSign, Edit2, Plus,
  Search, Trash2, X, Wallet, Users
} from "lucide-react";

const money = (value) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
}).format(Number(value) || 0);

const localToday = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
};

const dateLabel = (value) => new Date(value).toLocaleDateString("en-IN", {
  day: "2-digit", month: "short", year: "numeric"
});

export default function MoneyTracker({ api = "/api", onToast = () => {} }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [form, setForm] = useState({
    personName: "",
    type: "paid",
    amount: "",
    date: localToday(),
    note: ""
  });
  const [saving, setSaving] = useState(false);

  async function loadRecords() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${api}/money-records`, {
        credentials: "include"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not load Money Tracker records.");
      setRecords(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Could not load Money Tracker records.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecords();
  }, [api]);

  const summary = useMemo(() => {
    const paid = records.filter((item) => item.type === "paid")
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const received = records.filter((item) => item.type === "received")
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const people = new Map();
    records.forEach((item) => {
      const key = String(item.personName || "").trim().toLocaleLowerCase();
      if (!key) return;
      const current = people.get(key) || {
        key,
        name: String(item.personName).trim(),
        paid: 0,
        received: 0,
        latest: item.date
      };
      if (item.type === "paid") current.paid += Number(item.amount || 0);
      else current.received += Number(item.amount || 0);
      if (new Date(item.date) > new Date(current.latest)) current.latest = item.date;
      people.set(key, current);
    });

    const balances = [...people.values()].map((person) => ({
      ...person,
      balance: person.paid - person.received
    })).sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));

    // Only positive person-wise balances count as money still owed to you.
    const outstanding = balances.reduce((sum, person) => sum + Math.max(0, person.balance), 0);
    return { paid, received, outstanding, balances };
  }, [records]);

  const filtered = useMemo(() => records.filter((item) => {
    const matchesType = filter === "all" || item.type === filter;
    const matchesQuery = `${item.personName} ${item.note || ""}`
      .toLowerCase().includes(query.toLowerCase());
    return matchesType && matchesQuery;
  }), [records, filter, query]);

  function openCreate(type = "paid") {
    setEditing(null);
    setForm({
      personName: "",
      type,
      amount: "",
      date: localToday(),
      note: ""
    });
    setModalOpen(true);
  }

  function openEdit(item) {
    setEditing(item);
    setForm({
      personName: item.personName || "",
      type: item.type,
      amount: String(item.amount),
      date: item.date ? new Date(item.date).toISOString().slice(0, 10) : localToday(),
      note: item.note || ""
    });
    setModalOpen(true);
  }

  async function saveRecord(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const url = editing
        ? `${api}/money-records/${editing._id}`
        : `${api}/money-records`;
      const response = await fetch(url, {
        method: editing ? "PUT" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personName: form.personName.trim(),
          type: form.type,
          amount: Number(form.amount),
          date: form.date,
          note: form.note.trim()
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not save this record.");
      setModalOpen(false);
      setEditing(null);
      onToast(editing ? "Money record updated" : "Money record added");
      await loadRecords();
    } catch (err) {
      onToast(err.message || "Could not save this record.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecord(id) {
    if (!window.confirm("Delete this Money Tracker record? This cannot be undone.")) return;
    try {
      const response = await fetch(`${api}/money-records/${id}`, {
        method: "DELETE",
        credentials: "include"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not delete this record.");
      onToast("Money record deleted");
      await loadRecords();
    } catch (err) {
      onToast(err.message || "Could not delete this record.");
    }
  }

  return (
    <section id="money-tracker" className="mt-5 scroll-mt-24 rounded-3xl border border-[#e8efec] bg-white p-5 shadow-soft md:p-6">
      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#e8f7f1] text-[#0f806e]">
            <CircleDollarSign size={22}/>
          </div>
          <div>
            <h2 className="font-display text-lg font-extrabold">Money Tracker</h2>
            <p className="mt-1 text-xs text-[#91a39d]">Keep track of money you pay to people and receive back.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => openCreate("paid")} className="flex items-center gap-2 rounded-xl bg-[#0f766e] px-3 py-2.5 text-xs font-bold text-white hover:bg-[#0b625b]">
            <ArrowUpRight size={15}/> Paid to someone
          </button>
          <button onClick={() => openCreate("received")} className="flex items-center gap-2 rounded-xl border border-[#dcece5] bg-[#f0faf5] px-3 py-2.5 text-xs font-bold text-[#087b68] hover:bg-[#e4f6ee]">
            <ArrowDownLeft size={15}/> Received money
          </button>
        </div>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <SummaryCard label="Total paid" value={money(summary.paid)} icon={ArrowUpRight} color="rose" />
        <SummaryCard label="Received back" value={money(summary.received)} icon={ArrowDownLeft} color="green" />
        <SummaryCard label="Still to receive" value={money(summary.outstanding)} icon={Wallet} color="teal" />
      </div>

      <div className="mb-5 rounded-2xl border border-[#e7efeb] bg-[#fbfdfc] p-4">
        <div className="mb-3 flex items-center gap-2">
          <Users size={16} className="text-[#0f806e}"/>
          <h3 className="text-sm font-extrabold">Person-wise balance</h3>
        </div>
        {summary.balances.length ? (
          <div className="space-y-2">
            {summary.balances.map((person) => (
              <div key={person.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#29463e]">{person.name}</p>
                  <p className="mt-0.5 text-[11px] text-[#91a39d]">
                    Paid {money(person.paid)} · Received {money(person.received)}
                  </p>
                </div>
                <div className="text-right">
                  {person.balance > 0 ? (
                    <>
                      <p className="text-sm font-extrabold text-[#0b8b70]">{money(person.balance)}</p>
                      <p className="text-[10px] font-semibold text-[#82968f]">Still to receive</p>
                    </>
                  ) : person.balance < 0 ? (
                    <>
                      <p className="text-sm font-extrabold text-[#647b73]">{money(Math.abs(person.balance))}</p>
                      <p className="text-[10px] font-semibold text-[#82968f]">Received more than paid</p>
                    </>
                  ) : (
                    <p className="text-xs font-bold text-[#0b8b70]">Settled</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl bg-white px-3 py-5 text-center text-xs text-[#91a39d]">
            Add a payment to someone to start tracking money you are waiting to receive.
          </p>
        )}
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9aaba5]"/>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search person's name or note..."
            className="w-full rounded-xl border border-[#e8efec] bg-[#fbfcfb] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#5bb9a3]"
          />
        </div>
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="rounded-xl border border-[#e8efec] bg-[#fbfcfb] px-3 py-2.5 text-sm text-[#60766f] outline-none"
        >
          <option value="all">All records</option>
          <option value="paid">Paid to someone</option>
          <option value="received">Received money</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {error} <button onClick={loadRecords} className="ml-1 font-bold underline">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-sm text-[#91a39d]">Loading Money Tracker...</div>
      ) : filtered.length ? (
        <div className="divide-y divide-[#eff3f1]">
          {filtered.map((item) => (
            <div key={item._id} className="flex items-center gap-3 py-3">
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.type === "paid" ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"}`}>
                {item.type === "paid" ? <ArrowUpRight size={17}/> : <ArrowDownLeft size={17}/>}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#29463e]">{item.personName}</p>
                <p className="mt-0.5 truncate text-[11px] text-[#91a39d]">
                  {item.type === "paid" ? "Paid to" : "Received from"} · {dateLabel(item.date)}
                  {item.note ? ` · ${item.note}` : ""}
                </p>
              </div>
              <p className={`shrink-0 text-sm font-extrabold ${item.type === "paid" ? "text-rose-600" : "text-emerald-600"}`}>
                {item.type === "paid" ? "−" : "+"}{money(item.amount)}
              </p>
              <div className="flex shrink-0 items-center gap-1">
                <button onClick={() => openEdit(item)} title="Edit record" className="rounded-lg p-2 text-[#91a39d] hover:bg-[#f0f7f4] hover:text-[#0f766e]">
                  <Edit2 size={14}/>
                </button>
                <button onClick={() => deleteRecord(item._id)} title="Delete record" className="rounded-lg p-2 text-[#91a39d] hover:bg-rose-50 hover:text-rose-600">
                  <Trash2 size={14}/>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-8 text-center text-sm text-[#91a39d]">
          {records.length ? "No records match your search." : "No Money Tracker records yet. Add your first payment above."}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setModalOpen(false);
        }}>
          <form onSubmit={saveRecord} className="w-full max-w-md rounded-3xl border border-[#e7efeb] bg-white p-5 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-extrabold">{editing ? "Edit money record" : "Add money record"}</h3>
                <p className="mt-1 text-xs text-[#91a39d]">Record money paid or received.</p>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl p-2 text-[#82968f] hover:bg-[#f1f6f3]">
                <X size={18}/>
              </button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setForm({ ...form, type: "paid" })} className={`rounded-xl border px-3 py-3 text-xs font-extrabold ${form.type === "paid" ? "border-[#0f766e] bg-[#eaf7f2] text-[#087b68]" : "border-[#e8efec] text-[#82968f]"}`}>
                <ArrowUpRight size={16} className="mx-auto mb-1"/>Paid to someone
              </button>
              <button type="button" onClick={() => setForm({ ...form, type: "received" })} className={`rounded-xl border px-3 py-3 text-xs font-extrabold ${form.type === "received" ? "border-[#0f766e] bg-[#eaf7f2] text-[#087b68]" : "border-[#e8efec] text-[#82968f]"}`}>
                <ArrowDownLeft size={16} className="mx-auto mb-1"/>Received money
              </button>
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-[#5d756c]">Person's name</span>
                <input required maxLength={80} autoFocus value={form.personName} onChange={(event) => setForm({ ...form, personName: event.target.value })} placeholder="Enter person's name" className="w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-sm outline-none focus:border-[#50b69e]"/>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-[#5d756c]">Amount (₹)</span>
                <input required type="number" min="0.01" max="1000000000" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} placeholder="Enter amount" className="w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-sm outline-none focus:border-[#50b69e]"/>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-[#5d756c]">Date</span>
                <input required type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} className="w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-sm outline-none focus:border-[#50b69e]"/>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-[#5d756c]">Note (optional)</span>
                <input maxLength={300} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} placeholder="Add a short note" className="w-full rounded-xl border border-[#e3ece7] px-3 py-3 text-sm outline-none focus:border-[#50b69e]"/>
              </label>
            </div>

            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="flex-1 rounded-xl border border-[#e3ece7] px-4 py-3 text-sm font-bold text-[#60766f] hover:bg-[#f7faf8]">Cancel</button>
              <button disabled={saving} className="flex-1 rounded-xl bg-[#0f766e] px-4 py-3 text-sm font-extrabold text-white hover:bg-[#0b625b] disabled:opacity-60">
                {saving ? "Saving..." : editing ? "Save changes" : "Add record"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

function SummaryCard({ label, value, icon: Icon, color }) {
  const styles = {
    rose: "bg-rose-50 text-rose-600",
    green: "bg-emerald-50 text-emerald-600",
    teal: "bg-[#e8f7f1] text-[#0f806e]"
  };
  return (
    <div className="rounded-2xl border border-[#e8efec] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#82968f]">{label}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${styles[color]}`}><Icon size={16}/></span>
      </div>
      <p className="mt-3 font-display text-xl font-extrabold tracking-tight text-[#29463e]">{value}</p>
    </div>
  );
}
