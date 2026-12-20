import mongoose from "mongoose";

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.ObjectId, required: true },
  email: { type: String, required: true },
  role: { type: String, enum: ["analyst", "viewer"], required: true },
  digest: { type: String, unique: true, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});
schema.index({ organizationId: 1, email: 1 }, { unique: true });
export default mongoose.model("Invitation", schema);
