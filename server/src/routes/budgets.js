import { Router } from "express";
import Budget from "../models/Budget.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const month = req.query.month || new Date().toISOString().slice(0, 7);
    res.json(await Budget.find({ month, owner: req.user._id }).sort({ category: 1 }));
  } catch (error) { next(error); }
});

router.post("/", async (req, res, next) => {
  try {
    const { category, limit, month } = req.body;
    if (!category?.trim() || !Number.isFinite(Number(limit)) || Number(limit) <= 0 || !/^\d{4}-\d{2}$/.test(month || "")) {
      return res.status(400).json({ message: "Enter a category, positive budget and valid month." });
    }
    const budget = await Budget.findOneAndUpdate(
      { category: category.trim(), month, owner: req.user._id },
      { owner: req.user._id, category: category.trim(), limit: Number(limit), month },
      { new: true, upsert: true, runValidators: true }
    );
    res.status(201).json(budget);
  } catch (error) { next(error); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const item = await Budget.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!item) return res.status(404).json({ message: "Budget not found." });
    res.json({ message: "Budget deleted." });
  } catch (error) { next(error); }
});

export default router;
