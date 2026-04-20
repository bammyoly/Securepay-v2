// src/routes/payments.js
import { Router } from "express";
import { requireEmployer } from "../middleware/auth.js";
import { Payment, Employee } from "../db/mongo.js";

const router = Router();

// ---------------------------------------------------------------------------
// GET /payments/received/:wallet — public, no auth
// Must be declared BEFORE router.use(requireEmployer)
// ---------------------------------------------------------------------------
router.get("/received/:wallet", async (req, res) => {
  try {
    const wallet = req.params.wallet?.toLowerCase();
    if (!wallet) return res.status(400).json({ error: "wallet address required" });

    const employees = await Employee.find({ wallet_address: wallet }).lean();
    if (!employees.length) return res.json([]);

    const payments = await Payment.find({
      employee_id: { $in: employees.map(e => e._id) },
      status:      { $in: ["confirmed", "submitted"] },
    })
      .populate("employee_id", "name wallet_address")
      .populate("employer_id", "company_name")
      .sort({ created_at: -1 })
      .limit(50)
      .lean();

    res.json(payments);
  } catch (err) {
    console.error("[payments/received]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------------------------------------------------------------------------
// All routes below require employer auth
// ---------------------------------------------------------------------------
router.use(requireEmployer);

// GET /payments
router.get("/", async (req, res) => {
  try {
    const { employee_id, status, limit = 50 } = req.query;
    const query = { employer_id: req.employer._id };
    // Guard: only add employee_id if it's a real value (not the string "undefined")
    if (employee_id && employee_id !== "undefined") query.employee_id = employee_id;
    if (status      && status      !== "undefined") query.status      = status;

    const payments = await Payment.find(query)
      .populate("employee_id", "name wallet_address")
      .sort({ created_at: -1 })
      .limit(parseInt(limit))
      .lean();

    res.json(payments);
  } catch (err) {
    console.error("[payments/list]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// GET /payments/due
// IMPORTANT: must be declared before /:id routes so Express doesn't treat
// "due" as an :id param
router.get("/due", async (req, res) => {
  try {
    const today = new Date().toISOString().split("T")[0];
    const due   = await Payment.find({
      employer_id:    req.employer._id,
      status:         "pending",
      scheduled_date: { $lte: today },
    })
      .populate("employee_id", "name wallet_address salary_usd")
      .sort({ scheduled_date: 1 })
      .lean();

    res.json(due);
  } catch (err) {
    console.error("[payments/due]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// PATCH /payments/confirm-batch
// IMPORTANT: must be declared before /:id/confirm so "confirm-batch" isn't
// treated as an :id param
router.patch("/confirm-batch", async (req, res) => {
  try {
    const { payment_ids, tx_hash } = req.body;
    if (!payment_ids?.length || !tx_hash)
      return res.status(400).json({ error: "payment_ids and tx_hash required" });

    await Payment.updateMany(
      { _id: { $in: payment_ids }, employer_id: req.employer._id },
      { $set: { status: "confirmed", tx_hash, confirmed_at: new Date() } }
    );

    res.json({ confirmed: payment_ids.length });
  } catch (err) {
    console.error("[payments/confirm-batch]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// POST /payments — record single or batch
// Accepts employee_wallets (preferred) OR employee_ids (fallback)
router.post("/", async (req, res) => {
  try {
    const { employee_ids, employee_wallets, tx_hash, scheduled_date } = req.body;

    let employees = [];

    if (employee_wallets?.length) {
      // Primary path — lookup by wallet address
      const wallets = employee_wallets.map(w => w.toLowerCase());
      employees = await Employee.find({
        employer_id:    req.employer._id,
        wallet_address: { $in: wallets },
        active:         true,
      }).lean();

      if (employees.length !== wallets.length) {
        const found   = employees.map(e => e.wallet_address);
        const missing = wallets.filter(w => !found.includes(w));
        return res.status(400).json({
          error:   `${missing.length} wallet(s) not found or inactive`,
          missing,
        });
      }

    } else if (employee_ids?.length) {
      // Fallback path — lookup by MongoDB _id
      employees = await Employee.find({
        _id:         { $in: employee_ids },
        employer_id: req.employer._id,
        active:      true,
      }).lean();

      if (employees.length !== employee_ids.length)
        return res.status(400).json({ error: "One or more employees not found or inactive" });

    } else {
      return res.status(400).json({ error: "employee_wallets or employee_ids required" });
    }

    const docs = employees.map(emp => ({
      employer_id:    req.employer._id,
      employee_id:    emp._id,
      tx_hash:        tx_hash        ?? null,
      amount_usd:     emp.salary_usd,
      status:         tx_hash ? "submitted" : "pending",
      scheduled_date: scheduled_date ?? null,
      triggered_at:   new Date(),
    }));

    const created = await Payment.insertMany(docs);
    res.status(201).json({ payment_ids: created.map(p => p._id), count: created.length });
  } catch (err) {
    console.error("[payments/create]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// PATCH /payments/:id/confirm
router.patch("/:id/confirm", async (req, res) => {
  try {
    const { tx_hash } = req.body;
    const payment = await Payment.findOne({ _id: req.params.id, employer_id: req.employer._id });
    if (!payment) return res.status(404).json({ error: "Payment not found" });

    payment.status       = "confirmed";
    payment.confirmed_at = new Date();
    if (tx_hash) payment.tx_hash = tx_hash;
    await payment.save();
    res.json(payment);
  } catch (err) {
    console.error("[payments/confirm]", err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;