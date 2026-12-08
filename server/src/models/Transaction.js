import mongoose from "mongoose";

const transactionSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ["expense", "income"], required: true },
    amount: { type: Number, required: true, min: 0.01 },
    category: { type: String, required: true, trim: true },
    note: { type: String, trim: true, default: "" },
    date: { type: Date, required: true },
    paymentMethod: {
      type: String,
      enum: ["UPI", "Cash", "Card", "Bank transfer", "Other"],
      default: "UPI"
    }
  },
  { timestamps: true }
);

transactionSchema.index({ date: -1 });
transactionSchema.index({ category: 1, date: -1 });

export default mongoose.model("Transaction", transactionSchema);
