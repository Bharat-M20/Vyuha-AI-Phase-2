import { Server } from "socket.io";
import { authenticate } from "../middleware/authMiddleware.js";

let io;
export const getIO = () => io;
export const revoke = (room) => io?.in(room).disconnectSockets(true);

export function attachSockets(server) {
  io = new Server(server, {
    cors: { origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" },
  });
  io.use(async (socket, next) => {
    try {
      const user = await authenticate(socket.handshake.auth?.token);
      if (!user) return next(new Error("Unauthorized"));
      socket.data.user = user;
      next();
    } catch {
      next(new Error("Unavailable"));
    }
  });
  io.on("connection", (socket) => {
    const { organizationId, userId, sid, exp } = socket.data.user;
    const room = "org:" + organizationId;
    socket.join([room, "user:" + userId, "session:" + sid]);
    const timer = setTimeout(
      () => socket.disconnect(true),
      Math.max(0, exp * 1000 - Date.now()),
    );
    const presence = () => io.to(room).emit("presence:updated");
    socket.on("disconnect", () => {
      clearTimeout(timer);
      presence();
    });
    presence();
  });
  return io;
}
