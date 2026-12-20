import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      enum: ["viewer", "analyst", "admin"],
      default: "viewer",
    },

    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },

    status: {
      type: String,
      enum: ["active", "locked", "suspended"],
      default: "active",
    },

    lockedUntil: Date,
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },

    tokenVersion: {
      type: Number,
      default: 0,
    },

    lastLogin: {
      type: Date,
    },

    behaviorProfile: {
      knownIps: {
        type: [String],
        default: [],
      },
      knownUserAgents: {
        type: [String],
        default: [],
      },
      lastLoginIp: {
        type: String,
        default: "",
      },
      totalLogins: {
        type: Number,
        default: 0,
      },
      historicalRiskScore: {
        type: Number,
        default: 0,
      },
    },
  },
  {
    timestamps: true,
  },
);

const User = mongoose.model("User", userSchema);

export default User;
