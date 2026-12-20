import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.ObjectId, required: true, index: true },
    expiresAt: { type: Date, required: true, expires: 0 },
    device: String,
  },
  { timestamps: true },
);

export default mongoose.model("Session", schema);
