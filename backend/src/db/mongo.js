// src/db/mongo.js
// Mongoose connection + all models (replaces schema.js entirely)

import mongoose from "mongoose";
const { Schema, model, models } = mongoose;

// ---------------------------------------------------------------------------
// Connection
// ---------------------------------------------------------------------------
export const connectDB = async () => {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI is not set in .env");

  try {
    await mongoose.connect(uri, { dbName: "confidential_payroll" });
    console.log("[db] MongoDB connected");
  } catch (err) {
    console.error("[db] MongoDB connection failed:", err.message);
    process.exit(1);
  }
};

// ---------------------------------------------------------------------------
// User
// ---------------------------------------------------------------------------
const userSchema = new Schema({
  wallet_address: { type: String, required: true, unique: true, lowercase: true },
  name:           { type: String, required: true },
  email:          { type: String, required: true, unique: true, lowercase: true },
  role:           { type: String, required: true, enum: ["employer", "employee"] },
}, { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } });

export const User = models.User || model("User", userSchema);

// ---------------------------------------------------------------------------
// Employer
// ---------------------------------------------------------------------------
const employerSchema = new Schema({
  wallet_address: { type: String, required: true, unique: true, lowercase: true },
  company_name:   { type: String, required: true },
  industry:       { type: String, default: null },
  company_size:   { type: String, default: null },
}, { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } });

export const Employer = models.Employer || model("Employer", employerSchema);

// ---------------------------------------------------------------------------
// Employee
// ---------------------------------------------------------------------------
const employeeSchema = new Schema({
  employer_id:    { type: Schema.Types.ObjectId, ref: "Employer", required: true },
  wallet_address: { type: String, required: true, lowercase: true },
  name:           { type: String, required: true },
  email:          { type: String, default: null },
  role:           { type: String, default: null },
  department:     { type: String, default: null },
  salary_usd:     { type: Number, required: true },
  active:         { type: Boolean, default: true },
}, { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } });

// Unique wallet per employer
employeeSchema.index({ employer_id: 1, wallet_address: 1 }, { unique: true });

export const Employee = models.Employee || model("Employee", employeeSchema);

// ---------------------------------------------------------------------------
// Payment
// ---------------------------------------------------------------------------
const paymentSchema = new Schema({
  employer_id:    { type: Schema.Types.ObjectId, ref: "Employer", required: true },
  employee_id:    { type: Schema.Types.ObjectId, ref: "Employee", required: true },
  tx_hash:        { type: String, default: null },
  amount_usd:     { type: Number, required: true },
  status:         { type: String, default: "pending", enum: ["pending", "submitted", "confirmed", "failed"] },
  scheduled_date: { type: String, default: null },
  triggered_at:   { type: Date,   default: null },
  confirmed_at:   { type: Date,   default: null },
  error_message:  { type: String, default: null },
}, { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } });

export const Payment = models.Payment || model("Payment", paymentSchema);

// ---------------------------------------------------------------------------
// Schedule
// ---------------------------------------------------------------------------
const scheduleSchema = new Schema({
  employer_id:   { type: Schema.Types.ObjectId, ref: "Employer", required: true },
  name:          { type: String, required: true },
  frequency:     { type: String, required: true, enum: ["weekly", "biweekly", "monthly"] },
  next_run_date: { type: String, required: true },
  employee_ids:  [{ type: Schema.Types.ObjectId, ref: "Employee" }],
  status:        { type: String, default: "active", enum: ["active", "paused"] },
}, { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } });

export const Schedule = models.Schedule || model("Schedule", scheduleSchema);

// ---------------------------------------------------------------------------
// Invoice
// ---------------------------------------------------------------------------
const invoiceSchema = new Schema({
  // Who created it (employee or employer)
  from_user_id:     { type: Schema.Types.ObjectId, ref: "User",     required: true },
  from_wallet:      { type: String, required: true, lowercase: true },
  from_name:        { type: String, required: true },

  // Who it's addressed to (employer)
  to_employer_id:   { type: Schema.Types.ObjectId, ref: "Employer", required: true },
  to_wallet:        { type: String, required: true, lowercase: true },
  to_company_name:  { type: String, required: true },

  // Invoice details
  title:            { type: String, required: true },
  description:      { type: String, default: "" },
  amount_usd:       { type: Number, required: true },

  // Lifecycle
  status:           { type: String, default: "pending", enum: ["pending", "accepted", "paid", "rejected"] },
  rejection_reason: { type: String, default: null },
  tx_hash:          { type: String, default: null },
  paid_at:          { type: Date,   default: null },
  read_by_employer: { type: Boolean, default: false }, // for notification badge
}, { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } });

invoiceSchema.index({ to_employer_id: 1, status: 1 });
invoiceSchema.index({ from_user_id:  1 });

export const Invoice = models.Invoice || model("Invoice", invoiceSchema);

export default connectDB;