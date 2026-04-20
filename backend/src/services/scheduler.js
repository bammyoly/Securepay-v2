// src/services/scheduler.js
import cron from "node-cron";
import { Schedule } from "../db/mongo.js";

export const startScheduler = () => {
  // Run every day at 8am
  cron.schedule("0 8 * * *", async () => {
    try {
      const today = new Date().toISOString().split("T")[0];
      const due   = await Schedule.find({ status: "active", next_run_date: { $lte: today } }).lean();

      if (due.length > 0) {
        console.log(`[scheduler] ${due.length} payroll schedule(s) due today`);
      }
    } catch (err) {
      console.error("[scheduler] error:", err.message);
    }
  });

  console.log("[scheduler] started — checking daily at 8am");
};