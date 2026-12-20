import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Session from "../models/Session.js";
import Organization from "../models/Organization.js";
import Invitation from "../models/Invitation.js";
import { getIO, revoke } from "../../../services/socketService.js";
import { createLog } from "../../logs/services/logService.js";
import { createAlert } from "../../alerts/services/alertService.js";
import { createIncident } from "../../incidents/services/incidentService.js";

const digest = (value) => createHash("sha256").update(value).digest("hex");
const clean = (value) => (typeof value === "string" ? value.trim() : "");
const address = (body) => clean(body?.email).toLowerCase();
const valid = (email) =>
  email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const fail = (res, status, message) =>
  res.status(status).json({ success: false, message });
const announce = (id) =>
  getIO()
    ?.to("org:" + id)
    .emit("team:updated");
const profile = (user, organization) => ({
  id: user._id || user.userId,
  name: user.name,
  email: user.email,
  role: user.role,
  organizationId: user.organizationId,
  organization,
});

export async function registerUser(req, res) {
  const email = address(req.body);
  const name = clean(req.body?.name);
  const password = req.body?.password;
  const organization = clean(req.body?.organization);
  const code = clean(req.body?.inviteCode);
  if (
    !valid(email) ||
    !name ||
    name.length > 80 ||
    typeof password !== "string" ||
    password.length < 10 ||
    Buffer.byteLength(password) > 72
  ) {
    return fail(
      res,
      400,
      "Use a name, valid email and a password of 10 characters or more (72 bytes maximum)",
    );
  }
  if (!code && (!organization || organization.length > 80)) {
    return fail(res, 400, "Enter an organization name or invitation code");
  }
  if (await User.exists({ email }))
    return fail(res, 409, "Email already registered");
  const hash = await bcrypt.hash(password, 12);
  let org, role;
  if (code) {
    const invitation = await Invitation.findOneAndDelete({
      email,
      digest: digest(code),
      expiresAt: { $gt: new Date() },
    });
    if (!invitation)
      return fail(res, 400, "Invitation invalid or expired for this email");
    org = await Organization.findOne({
      _id: invitation.organizationId,
      status: "ACTIVE",
    });
    if (!org) return fail(res, 403, "Organization unavailable");
    role = invitation.role;
  } else {
    const slug = randomBytes(12).toString("hex");
    org = await Organization.create({
      name: organization,
      slug,
      apiKey: digest(randomBytes(32)),
      apiKeyPrefix: slug.slice(0, 8),
    });
    role = "admin";
  }
  let user;
  try {
    user = await User.create({
      name,
      email,
      password: hash,
      role,
      organizationId: org._id,
    });
  } catch (error) {
    if (!code && error.code === 11000)
      await Organization.deleteOne({ _id: org._id });
    throw error;
  }
  announce(org._id);
  res.status(201).json({ success: true, user: profile(user, org.name) });
}

export async function loginUser(req, res) {
  const email = address(req.body);
  const password = req.body?.password;
  if (
    !valid(email) ||
    typeof password !== "string" ||
    Buffer.byteLength(password) > 72
  )
    return fail(res, 400, "Invalid login details");
  await User.updateOne(
    { email, status: "locked", lockedUntil: { $lte: new Date() } },
    {
      $set: { status: "active", failedLoginAttempts: 0 },
      $unset: { lockedUntil: 1 },
    },
  );
  const user = await User.findOne({ email });
  if (!user) return fail(res, 401, "Invalid credentials");
  if (!user.organizationId)
    return fail(res, 403, "Legacy account requires organization migration");
  if (user.status !== "active")
    return fail(res, 403, "Account locked or suspended");
  const org = await Organization.findOne({
    _id: user.organizationId,
    status: "ACTIVE",
  });
  if (!org) return fail(res, 403, "Organization unavailable");
  const scope = { organizationId: org._id, userId: user._id };
  const login = { ...scope, action: "LOGIN", ipAddress: req.ip };
  const active = {
    _id: user._id,
    status: "active",
    tokenVersion: user.tokenVersion,
  };
  if (!(await bcrypt.compare(password, user.password))) {
    const failed = await User.findOneAndUpdate(
      active,
      { $inc: { failedLoginAttempts: 1 } },
      { returnDocument: "after" },
    );
    await createLog({
      ...login,
      status: "FAILED",
      details: "Invalid password",
    });
    if (
      failed?.failedLoginAttempts >= 5 &&
      (await User.findOneAndUpdate(
        { ...active, failedLoginAttempts: { $gte: 5 } },
        {
          $set: {
            status: "locked",
            lockedUntil: new Date(Date.now() + 900000),
          },
          $inc: { tokenVersion: 1 },
        },
      ))
    ) {
      await Session.deleteMany({ userId: user._id });
      revoke("user:" + user.id);
      await createAlert({
        ...scope,
        alertType: "BRUTE_FORCE_ATTEMPT",
        severity: "HIGH",
        description: "Repeated failed logins",
      });
      await createIncident({
        ...scope,
        incidentType: "ACCOUNT_LOCKED",
        severity: "HIGH",
        description: "Repeated failed logins",
        responseAction: "Account locked for 15 minutes",
      });
      return fail(res, 403, "Account locked for 15 minutes");
    }
    return fail(res, 401, "Invalid credentials");
  }
  const result = await User.updateOne(active, {
    $set: { lastLogin: new Date(), failedLoginAttempts: 0 },
  });
  if (!result.matchedCount)
    return fail(res, 403, "Account changed, sign in again");
  const session = await Session.create({
    userId: user._id,
    expiresAt: new Date(Date.now() + 86400000),
    device: req.get("user-agent")?.slice(0, 150),
  });
  const token = jwt.sign(
    { userId: user.id, sid: session.id, version: user.tokenVersion },
    process.env.JWT_SECRET,
    { expiresIn: "1d" },
  );
  await createLog({ ...login, status: "SUCCESS", details: "Signed in" });
  res.json({ success: true, token, user: profile(user, org.name) });
}

export function getProfile(req, res) {
  res.json({ success: true, user: profile(req.user, req.user.organization) });
}

export async function logout(req, res) {
  await Session.deleteOne({ _id: req.user.sid, userId: req.user.userId });
  revoke("session:" + req.user.sid);
  res.sendStatus(204);
}

export async function team(req, res) {
  const { organizationId, organization } = req.user;
  const members = await User.find({ organizationId })
    .select("name email role status")
    .sort("name")
    .lean();
  const sockets =
    (await getIO()
      ?.in("org:" + organizationId)
      .local.fetchSockets()) ?? [];
  const online = new Set(
    sockets.map((socket) => String(socket.data.user.userId)),
  );
  res.json({
    organization,
    members: members.map((m) => ({ ...m, online: online.has(String(m._id)) })),
  });
}

export async function invite(req, res) {
  const { organizationId } = req.user;
  const email = address(req.body);
  const role = req.body?.role;
  if (!valid(email) || !["analyst", "viewer"].includes(role))
    return fail(res, 400, "Invalid email or role");
  if (await User.exists({ email }))
    return fail(res, 409, "Email already registered");
  const code = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + 86400000);
  await Invitation.findOneAndUpdate(
    { organizationId, email },
    { $set: { role, digest: digest(code), expiresAt } },
    { upsert: true },
  );
  res.status(201).json({ code, expiresAt });
}

export async function updateMember(req, res) {
  const { organizationId, userId } = req.user;
  const { role, status } = req.body || {};
  if (
    !["viewer", "analyst"].includes(role) ||
    !["active", "suspended"].includes(status)
  )
    return fail(res, 400, "Invalid role or status");
  const member = await User.findOneAndUpdate(
    { _id: req.params.id, organizationId, role: { $ne: "admin" } },
    {
      $set: { role, status, failedLoginAttempts: 0 },
      $unset: { lockedUntil: 1 },
      $inc: { tokenVersion: 1 },
    },
  );
  if (!member) return fail(res, 404, "Member unavailable");
  await Session.deleteMany({ userId: member._id });
  revoke("user:" + member.id);
  await createLog({
    userId,
    organizationId,
    action: "MEMBER_UPDATED",
    details: member.name + " · " + role + " · " + status,
  });
  announce(organizationId);
  res.sendStatus(204);
}

export async function sessions(req, res) {
  const { userId, sid } = req.user;
  const records = await Session.find({ userId, expiresAt: { $gt: new Date() } })
    .select("device createdAt expiresAt")
    .sort("-createdAt");
  res.json({
    sessions: records.map((record) => ({
      ...record.toObject(),
      current: record.id === sid,
    })),
  });
}

export async function endSession(req, res) {
  const session = await Session.findOneAndDelete({
    _id: req.params.id,
    userId: req.user.userId,
  });
  if (!session) return fail(res, 404, "Session expired");
  revoke("session:" + session.id);
  res.sendStatus(204);
}
