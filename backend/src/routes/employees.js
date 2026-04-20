// src/routes/employees.js
import { Router } from "express";
import { ethers }  from "ethers";
import { requireEmployer } from "../middleware/auth.js";
import { Employee } from "../db/mongo.js";

const router = Router();
router.use(requireEmployer);

// GET /employees
router.get("/", async (req, res) => {
  try {
    const employees = await Employee.find({ employer_id: req.employer._id })
      .sort({ name: 1 }).lean();
    res.json(employees);
  } catch (err) {
    console.error("[employees/list]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// GET /employees/:id
router.get("/:id", async (req, res) => {
  try {
    const emp = await Employee.findOne({ _id: req.params.id, employer_id: req.employer._id }).lean();
    if (!emp) return res.status(404).json({ error: "Employee not found" });
    res.json(emp);
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

// POST /employees
router.post("/", async (req, res) => {
  try {
    const { wallet_address, name, email, role, department, salary_usd } = req.body;

    if (!wallet_address || !name || !salary_usd)
      return res.status(400).json({ error: "wallet_address, name, salary_usd are required" });
    if (!ethers.isAddress(wallet_address))
      return res.status(400).json({ error: "Invalid wallet address" });
    if (salary_usd <= 0)
      return res.status(400).json({ error: "salary_usd must be positive" });

    const emp = await Employee.create({
      employer_id:    req.employer._id,
      wallet_address: wallet_address.toLowerCase(),
      name,
      email:          email     ?? null,
      role:           role      ?? null,
      department:     department ?? null,
      salary_usd,
    });

    res.status(201).json(emp);
  } catch (err) {
    if (err.code === 11000)
      return res.status(409).json({ error: "Employee with this wallet already exists" });
    console.error("[employees/create]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// PATCH /employees/:id
router.patch("/:id", async (req, res) => {
  try {
    const emp = await Employee.findOne({ _id: req.params.id, employer_id: req.employer._id });
    if (!emp) return res.status(404).json({ error: "Employee not found" });

    const { name, email, role, department, salary_usd, active } = req.body;
    if (name        !== undefined) emp.name        = name;
    if (email       !== undefined) emp.email       = email;
    if (role        !== undefined) emp.role        = role;
    if (department  !== undefined) emp.department  = department;
    if (salary_usd  !== undefined) emp.salary_usd  = salary_usd;
    if (active      !== undefined) emp.active      = Boolean(active);

    await emp.save();
    res.json(emp);
  } catch (err) {
    console.error("[employees/update]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// DELETE /employees/:id — soft delete
router.delete("/:id", async (req, res) => {
  try {
    const emp = await Employee.findOne({ _id: req.params.id, employer_id: req.employer._id });
    if (!emp) return res.status(404).json({ error: "Employee not found" });
    emp.active = false;
    await emp.save();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

export default router;