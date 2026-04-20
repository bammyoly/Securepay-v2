// backend/cleanup.js
// Run this to wipe all data from MongoDB.
// Usage: node cleanup.js
// Add --collections flag to delete specific ones:
//   node cleanup.js --collections payments,schedules

import "dotenv/config";
import mongoose from "mongoose";
import { connectDB, User, Employer, Employee, Payment, Schedule } from "./src/db/mongo.js";

const ALL_COLLECTIONS = {
  users:     User,
  employers: Employer,
  employees: Employee,
  payments:  Payment,
  schedules: Schedule,
};

const run = async () => {
  await connectDB();

  // Parse --collections flag
  const flag = process.argv.find(a => a.startsWith("--collections="));
  const targets = flag
    ? flag.replace("--collections=", "").split(",").map(s => s.trim().toLowerCase())
    : Object.keys(ALL_COLLECTIONS);

  console.log("\n🗑️  Collections to clear:", targets.join(", "));
  console.log("─".repeat(40));

  let totalDeleted = 0;

  for (const name of targets) {
    const Model = ALL_COLLECTIONS[name];
    if (!Model) {
      console.log(`⚠️  Unknown collection: ${name} — skipped`);
      continue;
    }
    const result = await Model.deleteMany({});
    console.log(`✓  ${name}: ${result.deletedCount} documents deleted`);
    totalDeleted += result.deletedCount;
  }

  console.log("─".repeat(40));
  console.log(`✅ Total deleted: ${totalDeleted} documents`);

  await mongoose.disconnect();
  console.log("[db] Disconnected\n");
  process.exit(0);
};

run().catch(err => {
  console.error("Cleanup failed:", err.message);
  process.exit(1);
});