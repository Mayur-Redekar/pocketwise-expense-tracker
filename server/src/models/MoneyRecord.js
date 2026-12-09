import mongoose from "mongoose";

const moneyRecordSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    personName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80
    },
    type: {
      type: String,
      enum: ["paid", "received"],
      required: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01
    },
    note: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ""
    },
    date: {
      type: Date,
      required: true,
      default: Date.now
    }
  },
  { timestamps: true }
);

moneyRecordSchema.index({ owner: 1, date: -1 });
moneyRecordSchema.index({ owner: 1, personName: 1 });

export default mongoose.model("MoneyRecord", moneyRecordSchema);
