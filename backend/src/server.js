import {startClock} from "./modules/simulation/services/exercises.js";
import express from "express";
import {fileURLToPath} from "node:url";
import mongoose from "mongoose";
import "dotenv/config";
import http from "node:http";
import app from "./app.js";
import connectDB from "./config/db.js";
import { attachSockets } from "./services/socketService.js";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("Configure a random JWT_SECRET of at least 32 characters");
}
await connectDB();
await Promise.all(Object.values(mongoose.models).map(model=>model.init()));
if(process.env.SERVE_UI==="true"){
  const dist=fileURLToPath(new URL("../../frontend/vyuha-ai/dist/",import.meta.url));
  app.use(express.static(dist));
  app.get(/^(?!\/api(?:\/|$)).*/, (req,res)=>res.sendFile("index.html",{root:dist}));
}
const server = http.createServer(app);
attachSockets(server);
startClock();
const port = process.env.PORT || 5000;
server.listen(port, () => console.log("Server running on port", port));
