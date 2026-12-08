import { Router } from "express";
import mongoose from "mongoose";
import Circle from "../models/Circle.js";
import CircleExpense from "../models/CircleExpense.js";
import CircleSettlement from "../models/CircleSettlement.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);
const validId = id => mongoose.isValidObjectId(id);
const roundMoney = n => Math.round((n + Number.EPSILON) * 100) / 100;

function calculateBalances(circle, expenses, settlements) {
  const balances = new Map(circle.members.map(m => [String(m._id), { memberId: String(m._id), name: m.name, net: 0 }]));
  for (const expense of expenses) {
    const payer = balances.get(expense.paidBy);
    if (payer) payer.net += Number(expense.amount);
    const ids = [...new Set(expense.participants)].filter(id => balances.has(id));
    if (ids.length) {
      const share = Number(expense.amount) / ids.length;
      ids.forEach(id => { balances.get(id).net -= share; });
    }
  }
  for (const settlement of settlements) {
    if (balances.has(settlement.fromMember)) balances.get(settlement.fromMember).net += Number(settlement.amount);
    if (balances.has(settlement.toMember)) balances.get(settlement.toMember).net -= Number(settlement.amount);
  }
  const members = [...balances.values()].map(m => ({ ...m, net: roundMoney(m.net) }));
  const creditors = members.filter(m => m.net > 0.009).map(m => ({ ...m, remaining: m.net })).sort((a,b) => b.remaining-a.remaining);
  const debtors = members.filter(m => m.net < -0.009).map(m => ({ ...m, remaining: -m.net })).sort((a,b) => b.remaining-a.remaining);
  const suggested = [];
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = roundMoney(Math.min(debtors[i].remaining, creditors[j].remaining));
    if (amount > 0) suggested.push({ fromMember: debtors[i].memberId, fromName: debtors[i].name, toMember: creditors[j].memberId, toName: creditors[j].name, amount });
    debtors[i].remaining = roundMoney(debtors[i].remaining - amount);
    creditors[j].remaining = roundMoney(creditors[j].remaining - amount);
    if (debtors[i].remaining < 0.01) i++;
    if (creditors[j].remaining < 0.01) j++;
  }
  return { members, suggested };
}

async function getCircleOr404(id, res, userId) {
  if (!validId(id)) { res.status(400).json({ message: "Invalid circle ID." }); return null; }
  const circle = await Circle.findOne({ _id: id, owner: userId });
  if (!circle) { res.status(404).json({ message: "Circle not found." }); return null; }
  return circle;
}

router.get("/", async (_req, res, next) => {
  try {
    const circles = await Circle.find({ owner: _req.user._id }).sort({ updatedAt: -1 }).lean();
    const ids = circles.map(c => c._id);
    const [expenseTotals, settlementTotals] = await Promise.all([
      CircleExpense.aggregate([{ $match: { circle: { $in: ids } } }, { $group: { _id: "$circle", total: { $sum: "$amount" }, count: { $sum: 1 } } }]),
      CircleSettlement.aggregate([{ $match: { circle: { $in: ids } } }, { $group: { _id: "$circle", count: { $sum: 1 } } }])
    ]);
    const totals = new Map(expenseTotals.map(x => [String(x._id), x]));
    const settles = new Map(settlementTotals.map(x => [String(x._id), x.count]));
    res.json(circles.map(c => ({ ...c, totalExpenses: totals.get(String(c._id))?.total || 0, expenseCount: totals.get(String(c._id))?.count || 0, settlementCount: settles.get(String(c._id)) || 0 })));
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const description = String(req.body.description || "").trim();
    const rawMembers = Array.isArray(req.body.members) ? req.body.members : [];
    const names = [...new Set(rawMembers.map(x => String(x).trim()).filter(Boolean))];
    if (!name) return res.status(400).json({ message: "Circle name is required." });
    if (names.length < 2) return res.status(400).json({ message: "Add at least two friends to create a circle." });
    if (names.length > 30) return res.status(400).json({ message: "A circle can have up to 30 members." });
    const circle = await Circle.create({ owner: req.user._id, name, description, members: names.map(name => ({ name })) });
    res.status(201).json(circle);
  } catch (error) { next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const circle = await getCircleOr404(req.params.id, res, req.user._id); if (!circle) return;
    const [expenses, settlements] = await Promise.all([
      CircleExpense.find({ circle: circle._id }).sort({ date: -1, createdAt: -1 }).lean(),
      CircleSettlement.find({ circle: circle._id }).sort({ date: -1 }).lean()
    ]);
    const summary = calculateBalances(circle, expenses, settlements);
    res.json({ circle, expenses, settlements, ...summary, totalExpenses: roundMoney(expenses.reduce((s,e)=>s+e.amount,0)) });
  } catch (error) { next(error); }
});

router.post("/:id/members", async (req, res, next) => {
  try {
    const circle = await getCircleOr404(req.params.id, res, req.user._id); if (!circle) return;
    const name = String(req.body.name || "").trim();
    if (!name) return res.status(400).json({ message: "Friend name is required." });
    if (circle.members.length >= 30) return res.status(400).json({ message: "A circle can have up to 30 members." });
    if (circle.members.some(m => m.name.toLowerCase() === name.toLowerCase())) return res.status(409).json({ message: "This friend is already in the circle." });
    circle.members.push({ name }); await circle.save();
    res.status(201).json(circle);
  } catch (error) { next(error); }
});

router.post("/:id/expenses", async (req, res, next) => {
  try {
    const circle = await getCircleOr404(req.params.id, res, req.user._id); if (!circle) return;
    const { title, category, amount, paidBy, participants, date } = req.body;
    const memberIds = new Set(circle.members.map(m => String(m._id)));
    const selected = [...new Set(Array.isArray(participants) ? participants.map(String) : [])];
    if (!String(title || "").trim()) return res.status(400).json({ message: "Expense description is required." });
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return res.status(400).json({ message: "Enter an amount greater than zero." });
    if (!memberIds.has(String(paidBy))) return res.status(400).json({ message: "Select a valid payer from this circle." });
    if (!selected.length || selected.some(id => !memberIds.has(id))) return res.status(400).json({ message: "Select at least one valid participant." });
    if (date && Number.isNaN(new Date(date).getTime())) return res.status(400).json({ message: "Enter a valid expense date." });
    const expense = await CircleExpense.create({ circle: circle._id, title: String(title).trim(), category, amount: roundMoney(Number(amount)), paidBy, participants: selected, date: date || new Date() });
    res.status(201).json(expense);
  } catch (error) { next(error); }
});

router.delete("/:id/expenses/:expenseId", async (req, res, next) => {
  try {
    const circle = await getCircleOr404(req.params.id, res, req.user._id); if (!circle) return;
    if (!validId(req.params.expenseId)) return res.status(400).json({ message: "Invalid expense ID." });
    const result = await CircleExpense.findOneAndDelete({ _id: req.params.expenseId, circle: circle._id });
    if (!result) return res.status(404).json({ message: "Expense not found." });
    res.json({ message: "Expense deleted." });
  } catch (error) { next(error); }
});

router.post("/:id/settlements", async (req, res, next) => {
  try {
    const circle = await getCircleOr404(req.params.id, res, req.user._id); if (!circle) return;
    const { fromMember, toMember, amount, note, date } = req.body;
    const ids = new Set(circle.members.map(m => String(m._id)));
    if (!ids.has(String(fromMember)) || !ids.has(String(toMember)) || fromMember === toMember) return res.status(400).json({ message: "Choose two different members from this circle." });
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return res.status(400).json({ message: "Settlement amount must be greater than zero." });
    const settlement = await CircleSettlement.create({ circle: circle._id, fromMember, toMember, amount: roundMoney(Number(amount)), note, date: date || new Date() });
    res.status(201).json(settlement);
  } catch (error) { next(error); }
});

router.delete("/:id/settlements/:settlementId", async (req, res, next) => {
  try {
    const circle = await getCircleOr404(req.params.id, res, req.user._id); if (!circle) return;
    if (!validId(req.params.settlementId)) return res.status(400).json({ message: "Invalid settlement ID." });
    const result = await CircleSettlement.findOneAndDelete({ _id: req.params.settlementId, circle: circle._id });
    if (!result) return res.status(404).json({ message: "Settlement not found." });
    res.json({ message: "Settlement deleted." });
  } catch (error) { next(error); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const circle = await getCircleOr404(req.params.id, res, req.user._id); if (!circle) return;
    await Promise.all([CircleExpense.deleteMany({ circle: circle._id }), CircleSettlement.deleteMany({ circle: circle._id }), circle.deleteOne()]);
    res.json({ message: "Circle and its records deleted." });
  } catch (error) { next(error); }
});

export default router;
