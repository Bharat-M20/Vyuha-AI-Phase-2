import jwt from "jsonwebtoken";
import User from "../modules/auth/models/User.js";
import Session from "../modules/auth/models/Session.js";
import Organization from "../modules/auth/models/Organization.js";

export async function authenticate(token) {
  if (typeof token !== "string") return null;
  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    return null;
  }
  if (!claims.sid || !claims.userId || !claims.exp) return null;
  const session = await Session.exists({
    _id: claims.sid,
    userId: claims.userId,
    expiresAt: { $gt: new Date() },
  });
  if (!session) return null;
  const user = await User.findOne({
    _id: claims.userId,
    status: "active",
    tokenVersion: claims.version,
  }).select("name email role organizationId");
  if (!user?.organizationId) return null;
  const org = await Organization.findOne({
    _id: user.organizationId,
    status: "ACTIVE",
  });
  if (!org) return null;
  return {
    userId: user._id,
    organizationId: org._id,
    organization: org.name,
    role: user.role,
    name: user.name,
    email: user.email,
    sid: claims.sid,
    exp: claims.exp,
  };
}

export default async function authMiddleware(req, res, next) {
  req.user = await authenticate(
    req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1],
  );
  if (!req.user)
    return res.status(401).json({ success: false, message: "Sign in again" });
  next();
}
