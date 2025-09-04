import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import { connectGa, disconnectGa, statusGa, llmMetrics, llmPages, llmTimeseries, llmSourcesForPage, initiateOAuth, handleOAuthCallback } from "./routes/ga";

export function createServer() {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.text({ limit: "2mb", type: "text/plain" }));
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

  // Example API routes
  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

  app.get("/api/demo", handleDemo);

  // GA4 connection + analytics endpoints
  app.get("/api/ga/status", statusGa);
  app.post("/api/ga/connect", connectGa);
  app.post("/api/ga/disconnect", disconnectGa);

  // OAuth endpoints
  app.get("/api/auth/google", initiateOAuth);
  app.get("/api/auth/google/callback", handleOAuthCallback);

  // Analytics endpoints
  app.get("/api/ga/llm-metrics", llmMetrics);
  app.get("/api/ga/llm-pages", llmPages);
  app.get("/api/ga/llm-timeseries", llmTimeseries);
  app.get("/api/ga/llm-sources", llmSourcesForPage);

  return app;
}
