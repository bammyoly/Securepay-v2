// src/routes/schedules.js
import { Router } from "express";
import { requireEmployer } from "../middleware/auth.js";
import { Schedule, Employee } from "../db/mongo.js";

const router = Router();
router.use(requireEmployer);

const nextRunDate = (frequency, from = new Date()) => {
  const d = new Date(from);
  switch (frequency) {
    case "weekly":   d.setDate(d.getDate() + 7);   break;
    case "biweekly": d.setDate(d.getDate() + 14);  break;
    default:         d.setMonth(d.getMonth() + 1); break; // monthly
  }
  return d.toISOString().split("T")[0];
};

// GET /schedules
router.get("/", async (req, res) => {
  try {
    const schedules = await Schedule.find({ employer_id: req.employer._id })
      .sort({ next_run_date: 1 })
      .lean();

    // Enrich each schedule with full employee objects
    const enriched = await Promise.all(schedules.map(async s => {
      const employees = s.employee_ids?.length
        ? await Employee.find({ _id: { $in: s.employee_ids } })
            .select("id name wallet_address salary_usd").lean()
        : [];
      return { ...s, employees };
    }));

    res.json(enriched);
  } catch (err) {
    console.error("[schedules/list]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// POST /schedules
router.post("/", async (req, res) => {
  try {
    const { name, frequency, next_run_date, employee_ids } = req.body;

    if (!name || !frequency || !next_run_date || !employee_ids?.length)
      return res.status(400).json({ error: "name, frequency, next_run_date, employee_ids required" });
    if (!["weekly", "biweekly", "monthly"].includes(frequency))
      return res.status(400).json({ error: "frequency must be weekly, biweekly, or monthly" });

    const schedule = await Schedule.create({
      employer_id:   req.employer._id,
      name,
      frequency,
      next_run_date,
      employee_ids,
    });

    res.status(201).json(schedule);
  } catch (err) {
    console.error("[schedules/create]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// PATCH /schedules/:id
router.patch("/:id", async (req, res) => {
  try {
    const sched = await Schedule.findOne({ _id: req.params.id, employer_id: req.employer._id });
    if (!sched) return res.status(404).json({ error: "Schedule not found" });

    const { name, status, employee_ids } = req.body;
    if (name         !== undefined) sched.name         = name;
    if (status       !== undefined) sched.status       = status;
    if (employee_ids !== undefined) sched.employee_ids = employee_ids;

    await sched.save();
    res.json(sched);
  } catch (err) {
    console.error("[schedules/update]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// POST /schedules/:id/run — returns employees ready to pay, advances next_run_date
router.post("/:id/run", async (req, res) => {
  try {
    const sched = await Schedule.findOne({
      _id:         req.params.id,
      employer_id: req.employer._id,
      status:      "active",
    });
    if (!sched) return res.status(404).json({ error: "Schedule not found or inactive" });

    const employees = await Employee.find({
      _id:    { $in: sched.employee_ids },
      active: true,
    }).select("id name wallet_address salary_usd").lean();

    // Advance next run date
    const next = nextRunDate(sched.frequency);
    sched.next_run_date = next;
    await sched.save();

    res.json({
      schedule_id:   sched._id,
      name:          sched.name,
      employees,
      next_run_date: next,
    });
  } catch (err) {
    console.error("[schedules/run]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// DELETE /schedules/:id — pause
router.delete("/:id", async (req, res) => {
  try {
    await Schedule.updateOne(
      { _id: req.params.id, employer_id: req.employer._id },
      { $set: { status: "paused" } }
    );
    res.json({ success: true });
  } catch (err) {
    console.error("[schedules/pause]", err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;