// src/index.js
import "dotenv/config";
import express        from "express";
import cors           from "cors";
import { connectDB }  from "./db/mongo.js";
import { startScheduler } from "./services/scheduler.js";
import authRouter      from "./routes/auth.js";
import employeesRouter from "./routes/employees.js";
import paymentsRouter  from "./routes/payments.js";
import schedulesRouter from "./routes/schedules.js";
import invoicesRouter from "./routes/invoices.js";

const app  = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
  origin:       process.env.FRONTEND_URL || "http://localhost:5173",
  methods:      ["GET", "POST", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json());

app.get("/health", (_, res) => res.json({ status: "ok", ts: new Date().toISOString() }));

app.use("/api/auth",      authRouter);
app.use("/api/employees", employeesRouter);
app.use("/api/payments",  paymentsRouter);
app.use("/api/schedules", schedulesRouter);
app.use("/api/invoices", invoicesRouter);

app.use((err, req, res, next) => {
  console.error("[error]", err);
  res.status(500).json({ error: err.message ?? "Internal server error" });
});

// Connect to MongoDB first, then start server
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`[server] running on http://localhost:${PORT}`);
    startScheduler();
  });
});