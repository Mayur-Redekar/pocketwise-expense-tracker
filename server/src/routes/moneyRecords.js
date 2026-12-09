import { Router } from "express";
import MoneyRecord from "../models/MoneyRecord.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

// All records belong to the signed-in user only.
router.get("/", async (req, res, next) => {
  try {
    const records = await MoneyRecord.find({ owner: req.user._id })
      .sort({ date: -1, createdAt: -1 })
      .limit(1000);
    res.json(records);
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const personName = String(req.body.personName || "").trim();
    const type = String(req.body.type || "");
    const amount = Number(req.body.amount);
    const note = String(req.body.note || "").trim();

    if (!personName || personName.length > 80) {
      return res.status(400).json({ message: "Enter a person's name (maximum 80 characters)." });
    }
    if (!["paid", "received"].includes(type)) {
      return res.status(400).json({ message: "Choose Paid to someone or Received from someone." });
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
      return res.status(400).json({ message: "Enter a valid amount greater than zero." });
    }
    if (note.length > 300) {
      return res.status(400).json({ message: "The note must be 300 characters or fewer." });
    }

    const record = await MoneyRecord.create({
      owner: req.user._id,
      personName,
      type,
      amount,
      note,
      date: req.body.date && !Number.isNaN(new Date(req.body.date).getTime())
        ? new Date(req.body.date)
        : new Date()
    });

    res.status(201).json(record);
  } catch (error) {
    next(error);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    const updates = {};
    if (req.body.personName !== undefined) {
      const personName = String(req.body.personName).trim();
      if (!personName || personName.length > 80) {
        return res.status(400).json({ message: "Enter a person's name (maximum 80 characters)." });
      }
      updates.personName = personName;
    }
    if (req.body.type !== undefined) {
      if (!["paid", "received"].includes(req.body.type)) {
        return res.status(400).json({ message: "Choose a valid transaction type." });
      }
      updates.type = req.body.type;
    }
    if (req.body.amount !== undefined) {
      const amount = Number(req.body.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
        return res.status(400).json({ message: "Enter a valid amount greater than zero." });
      }
      updates.amount = amount;
    }
    if (req.body.note !== undefined) {
      const note = String(req.body.note || "").trim();
      if (note.length > 300) {
        return res.status(400).json({ message: "The note must be 300 characters or fewer." });
      }
      updates.note = note;
    }
    if (req.body.date !== undefined) {
      const date = new Date(req.body.date);
      if (Number.isNaN(date.getTime())) {
        return res.status(400).json({ message: "Enter a valid date." });
      }
      updates.date = date;
    }

    const record = await MoneyRecord.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!record) {
      return res.status(404).json({ message: "Money record not found." });
    }
    res.json(record);
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const record = await MoneyRecord.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id
    });

    if (!record) {
      return res.status(404).json({ message: "Money record not found." });
    }
    res.json({ message: "Money record deleted." });
  } catch (error) {
    next(error);
  }
});

export default router;
