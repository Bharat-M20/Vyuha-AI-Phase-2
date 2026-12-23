import mongoose from "mongoose";

const activityLogSchema = new mongoose.Schema(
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

    action: {
      type: String,
      required: true,
    },

    ipAddress: {
      type: String,
    },

    status: {
      type: String,
      enum: ["SUCCESS", "FAILED"],
      default: "SUCCESS",
    },

    details: {
      type: String,
    },
  },
  {
    timestamps: true,
  },
);

activityLogSchema.index({ organizationId: 1, createdAt: -1 });
const ActivityLog = mongoose.model("ActivityLog", activityLogSchema);

export default ActivityLog;
