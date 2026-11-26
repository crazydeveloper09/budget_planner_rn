import { accessHouseholdId } from "./accessHousehold.js";
import type { Server } from "socket.io";
import { User } from "../models/User.js";
import { verifyAccessToken } from "./tokens.js";

let io: Server | null = null;

export function attachRealtime(server: Server) {
  io = server;
  io.use(async (socket, next) => {
    const token = typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token : "";
    try {
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub);
      if (!user?.totpEnabled) {
        next(new Error("unauthorized"));
        return;
      }
      socket.data.householdId = await accessHouseholdId(user, payload.householdId);
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });
  io.on("connection", (socket) => {
    const householdId = socket.data.householdId as string | null;
    if (householdId) socket.join(`household:${householdId}`);
  });
}

export function notifyHousehold(householdId: string | null | undefined) {
  if (!io || !householdId) return;
  io.to(`household:${householdId}`).emit("budget:updated");
}
