import mongoose from "mongoose";

const circleExpenseSchema = new mongoose.Schema({
  circle: { type: mongoose.Schema.Types.ObjectId, ref: "Circle", required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 100 },
  category: { type: String, trim: true, default: "Other", maxlength: 40 },
  amount: { type: Number, required: true, min: 0.01 },
  paidBy: { type: String, required: true },
  participants: { type: [String], required: true, validate: v => v.length > 0 },
  date: { type: Date, required: true, default: Date.now }
}, { timestamps: true });

circleExpenseSchema.index({ circle: 1, date: -1 });
export default mongoose.model("CircleExpense", circleExpenseSchema);
