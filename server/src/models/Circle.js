import mongoose from "mongoose";

const memberSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 }
}, { timestamps: true });

const circleSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 240, default: "" },
  members: { type: [memberSchema], validate: v => v.length >= 2 && v.length <= 30 }
}, { timestamps: true });

circleSchema.index({ updatedAt: -1 });
export default mongoose.model("Circle", circleSchema);
