import mongoose from "mongoose";

const alertSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.ObjectId,
      required: true,
      ref: "Organization",
    },
    isSimulated: { type: Boolean, default: false },
    simulationTargetId: mongoose.ObjectId,
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    alertType: {
      type: String,
      required: true,
    },

    severity: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH"],
      default: "LOW",
    },

    description: {
      type: String,
      required: true,
    },

    status: {
      type: String,
      enum: ["OPEN", "RESOLVED"],
      default: "OPEN",
    },
  },
  {
    timestamps: true,
  },
);

alertSchema.index({ organizationId: 1, createdAt: -1 });
const Alert = mongoose.model("Alert", alertSchema);

export default Alert;
