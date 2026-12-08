import mongoose from "mongoose";

const circleSettlementSchema = new mongoose.Schema({
  circle: { type: mongoose.Schema.Types.ObjectId, ref: "Circle", required: true, index: true },
  fromMember: { type: String, required: true },
  toMember: { type: String, required: true },
  amount: { type: Number, required: true, min: 0.01 },
  note: { type: String, trim: true, maxlength: 120, default: "" },
  date: { type: Date, default: Date.now }
}, { timestamps: true });

circleSettlementSchema.index({ circle: 1, date: -1 });
export default mongoose.model("CircleSettlement", circleSettlementSchema);
