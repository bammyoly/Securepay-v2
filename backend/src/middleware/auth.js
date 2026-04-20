// src/middleware/auth.js
import { User, Employer } from "../db/mongo.js";
import { verifyToken }    from "../routes/auth.js";

export const requireAuth = (req, res, next) => {
  try {
    const header = req.headers["authorization"] || "";
    const token  = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: "Missing Authorization header" });
    req.user = verifyToken(token); // { id, address, role, iat }
    next();
  } catch (err) {
    console.error("[auth]", err.message);
    return res.status(401).json({ error: "Invalid or expired token" });
  }
};

export const requireEmployer = (req, res, next) => {
  requireAuth(req, res, async () => {
    try {
      if (req.user.role !== "employer")
        return res.status(403).json({ error: "Employer access required" });

      const employer = await Employer.findOne({ wallet_address: req.user.address.toLowerCase() }).lean();
      if (!employer)
        return res.status(403).json({ error: "Employer record not found" });

      req.employer = employer; // routes read req.employer._id
      next();
    } catch (err) {
      console.error("[requireEmployer]", err);
      res.status(500).json({ error: "Auth lookup failed" });
    }
  });
};