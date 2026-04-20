// src/routes/invoices.js
import { Router } from "express";
import { requireAuth, requireEmployer } from "../middleware/auth.js";
import { Invoice, Employer, User } from "../db/mongo.js";

const router = Router();

// ---------------------------------------------------------------------------
// GET /api/invoices/employers/search?q=name
// Public — employees search for employers by company name to address invoices
// ---------------------------------------------------------------------------
router.get("/employers/search", async (req, res) => {
  try {
    const q = (req.query.q || "").trim();
    if (q.length < 2) return res.json([]);

    const employers = await Employer.find({
      company_name: { $regex: q, $options: "i" },
    })
      .select("_id company_name wallet_address industry")
      .limit(8)
      .lean();

    res.json(employers);
  } catch (err) {
    console.error("[invoices/search]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------------------------------------------------------------------------
// GET /api/invoices/notifications
// Employer — count of unread pending invoices (for badge)
// ---------------------------------------------------------------------------
router.get("/notifications", requireEmployer, async (req, res) => {
  try {
    const count = await Invoice.countDocuments({
      to_employer_id:   req.employer._id,
      status:           "pending",
      read_by_employer: false,
    });
    res.json({ unread: count });
  } catch (err) {
    console.error("[invoices/notifications]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------------------------------------------------------------------------
// GET /api/invoices/received — employer sees invoices addressed to them
// ---------------------------------------------------------------------------
router.get("/received", requireEmployer, async (req, res) => {
  try {
    const { status } = req.query;
    const query = { to_employer_id: req.employer._id };
    if (status) query.status = status;

    const invoices = await Invoice.find(query)
      .sort({ created_at: -1 })
      .limit(50)
      .lean();

    // Mark all as read
    await Invoice.updateMany(
      { to_employer_id: req.employer._id, read_by_employer: false },
      { $set: { read_by_employer: true } }
    );

    res.json(invoices);
  } catch (err) {
    console.error("[invoices/received]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------------------------------------------------------------------------
// GET /api/invoices/sent — any user sees invoices they created
// ---------------------------------------------------------------------------
router.get("/sent", requireAuth, async (req, res) => {
  try {
    const invoices = await Invoice.find({ from_user_id: req.user.id })
      .sort({ created_at: -1 })
      .limit(50)
      .lean();
    res.json(invoices);
  } catch (err) {
    console.error("[invoices/sent]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------------------------------------------------------------------------
// POST /api/invoices — create an invoice (any authenticated user)
// ---------------------------------------------------------------------------
router.post("/", requireAuth, async (req, res) => {
  try {
    const { to_employer_id, title, description, amount_usd } = req.body;

    if (!to_employer_id || !title || !amount_usd)
      return res.status(400).json({ error: "to_employer_id, title and amount_usd are required" });
    if (amount_usd <= 0)
      return res.status(400).json({ error: "amount_usd must be positive" });

    // Resolve employer
    const employer = await Employer.findById(to_employer_id).lean();
    if (!employer)
      return res.status(404).json({ error: "Employer not found" });

    // Resolve sender info
    const sender = await User.findById(req.user.id).lean();
    if (!sender)
      return res.status(404).json({ error: "User not found" });

    const invoice = await Invoice.create({
      from_user_id:    req.user.id,
      from_wallet:     sender.wallet_address,
      from_name:       sender.name,
      to_employer_id:  employer._id,
      to_wallet:       employer.wallet_address,
      to_company_name: employer.company_name,
      title:           title.trim(),
      description:     description?.trim() ?? "",
      amount_usd,
    });

    res.status(201).json(invoice);
  } catch (err) {
    console.error("[invoices/create]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------------------------------------------------------------------------
// PATCH /api/invoices/:id/accept — employer accepts → triggers payment note
// The actual blockchain payment still happens from the frontend via vault
// ---------------------------------------------------------------------------
router.patch("/:id/accept", requireEmployer, async (req, res) => {
  try {
    const invoice = await Invoice.findOne({
      _id:           req.params.id,
      to_employer_id: req.employer._id,
      status:        "pending",
    });
    if (!invoice) return res.status(404).json({ error: "Invoice not found or already actioned" });

    invoice.status = "accepted";
    await invoice.save();
    res.json(invoice);
  } catch (err) {
    console.error("[invoices/accept]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------------------------------------------------------------------------
// PATCH /api/invoices/:id/pay — employer marks as paid after tx confirms
// ---------------------------------------------------------------------------
router.patch("/:id/pay", requireEmployer, async (req, res) => {
  try {
    const { tx_hash } = req.body;
    const invoice = await Invoice.findOne({
      _id:           req.params.id,
      to_employer_id: req.employer._id,
      status:        { $in: ["pending", "accepted"] },
    });
    if (!invoice) return res.status(404).json({ error: "Invoice not found or already actioned" });

    invoice.status  = "paid";
    invoice.tx_hash = tx_hash ?? null;
    invoice.paid_at = new Date();
    await invoice.save();
    res.json(invoice);
  } catch (err) {
    console.error("[invoices/pay]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------------------------------------------------------------------------
// PATCH /api/invoices/:id/reject — employer rejects with a reason
// ---------------------------------------------------------------------------
router.patch("/:id/reject", requireEmployer, async (req, res) => {
  try {
    const { reason } = req.body;
    const invoice = await Invoice.findOne({
      _id:           req.params.id,
      to_employer_id: req.employer._id,
      status:        "pending",
    });
    if (!invoice) return res.status(404).json({ error: "Invoice not found or already actioned" });

    invoice.status           = "rejected";
    invoice.rejection_reason = reason ?? "No reason provided";
    await invoice.save();
    res.json(invoice);
  } catch (err) {
    console.error("[invoices/reject]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------------------------------------------------------------------------
// DELETE /api/invoices/:id — sender can delete their own pending invoice
// ---------------------------------------------------------------------------
router.delete("/:id", requireAuth, async (req, res) => {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, from_user_id: req.user.id, status: "pending" });
    if (!invoice) return res.status(404).json({ error: "Invoice not found or cannot be deleted" });
    await invoice.deleteOne();
    res.json({ success: true });
  } catch (err) {
    console.error("[invoices/delete]", err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;