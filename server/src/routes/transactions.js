import { Router } from "express";
import Transaction from "../models/Transaction.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const { month, type, search } = req.query;
    const filter = { owner: req.user._id };
    if (type && ["expense", "income"].includes(type)) filter.type = type;
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const [year, m] = month.split("-").map(Number);
      filter.date = { $gte: new Date(year, m - 1, 1), $lt: new Date(year, m, 1) };
    }
    if (search) {
      filter.$or = [
        { note: { $regex: search, $options: "i" } },
        { category: { $regex: search, $options: "i" } }
      ];
    }
    const items = await Transaction.find(filter).sort({ date: -1, createdAt: -1 }).limit(500);
    res.json(items);
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const { type, amount, category, note, date, paymentMethod } = req.body;
    if (!["expense", "income"].includes(type)) return res.status(400).json({ message: "Choose expense or income." });
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return res.status(400).json({ message: "Amount must be greater than zero." });
    if (!category?.trim() || !date || Number.isNaN(new Date(date).getTime())) return res.status(400).json({ message: "Category and a valid date are required." });
    const item = await Transaction.create({ owner: req.user._id, type, amount: Number(amount), category, note, date, paymentMethod });
    res.status(201).json(item);
  } catch (error) { next(error); }
});

router.put("/:id", async (req, res, next) => {
  try {
    const allowed = (({ type, amount, category, note, date, paymentMethod }) => ({ type, amount, category, note, date, paymentMethod }))(req.body);
    const item = await Transaction.findOneAndUpdate({ _id: req.params.id, owner: req.user._id }, allowed, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ message: "Transaction not found." });
    res.json(item);
  } catch (error) { next(error); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const item = await Transaction.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!item) return res.status(404).json({ message: "Transaction not found." });
    res.json({ message: "Transaction deleted." });
  } catch (error) { next(error); }
});

export default router;
