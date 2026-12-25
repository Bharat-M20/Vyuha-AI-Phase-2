import assessmentSchema from "../../events/assessmentSchema.js";
import mongoose from "mongoose";

const incidentSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.ObjectId,
      required: true,
      ref: "Organization",
    },
    isSimulated: { type: Boolean, default: false },
    sensorEventId: { type: mongoose.ObjectId, ref: "SensorEvent" },
    assessment: assessmentSchema,
    // Server-authored snapshot, versioned separately from assignment and notes.
    exercise: mongoose.Schema.Types.Mixed,
    simulationTargetId: mongoose.ObjectId,
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    incidentType: {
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

    assigneeId: { type: mongoose.ObjectId, ref: "User" },
    notes: [
      {
        author: String,
        authorId: mongoose.ObjectId,
        body: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
    responseAction: {
      type: String,
      default: "",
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

incidentSchema.index({ organizationId: 1, createdAt: -1 });
incidentSchema.index(
  { organizationId: 1, sensorEventId: 1 },
  {
    unique: true,
    partialFilterExpression: { sensorEventId: { $type: "objectId" } },
  },
);
for (const flag of ["exercise.closeAlert", "exercise.needsAlert"]) {
  incidentSchema.index(
    { [flag]: 1 },
    { partialFilterExpression: { [flag]: true } },
  );
}
incidentSchema.index(
  { organizationId: 1, "exercise.active": 1, "exercise.endedAt": -1 },
  { partialFilterExpression: { "exercise.active": false } },
);
incidentSchema.index({ "exercise.nextAt": 1 }, { sparse: true });
incidentSchema.index(
  { organizationId: 1, simulationTargetId: 1, "exercise.plan.id": 1 },
  { unique: true, partialFilterExpression: { "exercise.active": true } },
);
const Incident = mongoose.model("Incident", incidentSchema);

export default Incident;
