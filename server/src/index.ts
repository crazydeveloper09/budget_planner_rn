import cors from "cors";
import ejs from "ejs";
import express from "express";
import fs from "fs";
import helmet from "helmet";
import { createServer } from "http";
import mongoose from "mongoose";
import path from "path";
import { Server } from "socket.io";
import { fileURLToPath } from "url";
import { config } from "./config.js";
import { attachRealtime } from "./lib/realtime.js";
import { ShoppingList } from "./models/ShoppingList.js";
import shoppingRoutes from "./routes/shopping.js";
import { Household } from "./models/Household.js";
import authRoutes from "./routes/auth.js";
import householdRoutes from "./routes/household.js";
import familyPlanRoutes from "./routes/familyPlan.js";
import feedbackRoutes from "./routes/feedback.js";
import legalRoutes from "./routes/legal.js";

async function connectMongo() {
  if (config.mongoUri) {
    await mongoose.connect(config.mongoUri);
    console.log("Połączono z MongoDB");
    return;
  }

  if (config.isProduction) {
    throw new Error("Brak MONGODB_URI albo MONGO_URL. Dodaj plugin MongoDB na Railway.");
  }

  const { MongoMemoryServer } = await import("mongodb-memory-server");
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dbPath = path.join(here, "../.mongo-data");
  fs.mkdirSync(dbPath, { recursive: true });
  const mem = await MongoMemoryServer.create({
    instance: {
      dbPath,
      storageEngine: "wiredTiger",
    },
  });
  await mongoose.connect(mem.getUri("budget_planner"));
  console.log("Baza kont działa lokalnie w server/.mongo-data (bez Dockera)");
}

async function main() {
  await connectMongo();
  await Promise.all([Household.init(), ShoppingList.init()]);
  const app = express();
  const here = path.dirname(fileURLToPath(import.meta.url));
  app.set("trust proxy", 1);
  app.engine("ejs", ejs.renderFile);
  app.set("view engine", "ejs");
  app.set("views", path.join(here, "../views"));
  app.use(express.static(path.join(here, "../public")));
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "https://fonts.gstatic.com"],
          imgSrc: ["'self'", "data:"],
          scriptSrc: ["'none'"],
        },
      },
    })
  );
  app.use(cors());
  app.use(express.json({ limit: "8mb" }));
  app.get("/health", (_req, res) => {
    res.json({ ok: true, revision: process.env.RAILWAY_GIT_COMMIT_SHA, calendarOfflineSync: true });
  });
  app.use(legalRoutes);
  app.use(feedbackRoutes);
  app.use(shoppingRoutes);
  app.use(familyPlanRoutes);
  app.use("/auth", authRoutes);
  app.use("/", householdRoutes);

  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: true },
    transports: ["websocket", "polling"],
  });
  attachRealtime(io);

  httpServer.listen(config.port, "0.0.0.0", () => {
    console.log(`API nasłuchuje na porcie ${config.port}`);
  });
}

main().catch((error) => {
  console.error("Nie udało się uruchomić API", error);
  process.exit(1);
});
