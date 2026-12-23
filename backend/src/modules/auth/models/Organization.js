import mongoose from "mongoose";

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    apiKey: {
      type: String,
      required: true,
      unique: true,
    },
    apiKeyPrefix: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED", "INACTIVE"],
      default: "ACTIVE",
    },
    allowedOrigins: {
      type: [String],
      default: ["*"],
    },
    labLocked: { type: Boolean, default: false },
    labLockedMemberIds: [{ type: mongoose.ObjectId, ref: "User" }],
    policyConfig: {
      autoLockOnBruteForce: {
        type: Boolean,
        default: true,
      },
      bruteForceThreshold: {
        type: Number,
        default: 5,
      },
      criticalRiskAction: {
        type: String,
        enum: ["LOCK_ACCOUNT", "REVOKE_SESSION", "ALERT_ONLY"],
        default: "REVOKE_SESSION",
      },
    },
  },
  {
    timestamps: true,
  },
);

const Organization = mongoose.model("Organization", organizationSchema);

export default Organization;
