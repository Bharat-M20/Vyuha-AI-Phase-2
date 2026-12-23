import mongoose from "mongoose";

// Immutable evidence captured at import. Historical records may have no assessment.
export default new mongoose.Schema(
  {
    version: String,
    label: String,
    score: Number,
    risk: Number,
    review: Boolean,
    reason: String,
    values: { type: [Number], default: undefined },
  },
  { _id: false },
);
