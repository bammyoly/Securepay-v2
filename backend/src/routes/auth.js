// src/routes/auth.js
import { Router } from "express";
import { ethers } from "ethers";
import crypto     from "crypto";
import { User, Employer } from "../db/mongo.js";

const router = Router();

const JWT_SECRET = process.env.JWT_SECRET || "change-this-secret-in-production";

function signToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body   = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString("base64url");
  const sig    = crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token) {
  const [header, body, sig] = (token || "").split(".");
  if (!header || !body || !sig) throw new Error("Malformed token");
  const expected = crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${body}`).digest("base64url");
  if (sig !== expected) throw new Error("Invalid token signature");
  return JSON.parse(Buffer.from(body, "base64url").toString());
}

function buildMessage(nonce) {
  return `Welcome to ConfidentialPayroll\n\nSign this message to verify your wallet.\n\nNonce: ${nonce}\nThis request does not trigger a blockchain transaction.`;
}

function verifySignature(address, message, signature) {
  try {
    return ethers.verifyMessage(message, signature).toLowerCase() === address.toLowerCase();
  } catch { return false; }
}

// ---------------------------------------------------------------------------
// Helper — merge employer company fields into user object for the frontend
// ---------------------------------------------------------------------------
async function enrichUser(user) {
  if (!user) return null;
  const plain = user.toObject ? user.toObject() : { ...user };
  if (plain.role === "employer") {
    const employer = await Employer.findOne({ wallet_address: plain.wallet_address }).lean();
    if (employer) {
      plain.company_name  = employer.company_name  ?? null;
      plain.industry      = employer.industry      ?? null;
      plain.company_size  = employer.company_size  ?? null;
    }
  }
  return plain;
}

// ---------------------------------------------------------------------------
// GET /api/auth/check/:address
// ---------------------------------------------------------------------------
router.get("/check/:address", async (req, res) => {
  try {
    const { address } = req.params;
    if (!ethers.isAddress(address))
      return res.status(400).json({ error: "Invalid wallet address" });

    const user = await User.findOne({ wallet_address: address.toLowerCase() });
    const enriched = await enrichUser(user);
    return res.json({ exists: !!enriched, user: enriched || null });
  } catch (err) {
    console.error("[auth/check]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/login
// ---------------------------------------------------------------------------
router.post("/login", async (req, res) => {
  try {
    const { address, signature, message } = req.body;
    if (!address || !signature || !message)
      return res.status(400).json({ error: "address, signature and message are required" });
    if (!ethers.isAddress(address))
      return res.status(400).json({ error: "Invalid wallet address" });
    if (!verifySignature(address, message, signature))
      return res.status(401).json({ error: "Signature verification failed" });

    const user = await User.findOne({ wallet_address: address.toLowerCase() });
    if (!user)
      return res.status(404).json({ error: "No account found. Please register." });

    const enriched = await enrichUser(user);
    const token    = signToken({ id: user._id.toString(), address: address.toLowerCase(), role: user.role });
    return res.json({ user: enriched, token });
  } catch (err) {
    console.error("[auth/login]", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/register
// ---------------------------------------------------------------------------
router.post("/register", async (req, res) => {
  try {
    const { address, signature, nonce, name, email, role, company_name, industry, company_size } = req.body;

    // Validate required fields
    if (!address || !signature || !nonce || !name || !email || !role)
      return res.status(400).json({ error: "address, signature, nonce, name, email and role are required" });
    if (!ethers.isAddress(address))
      return res.status(400).json({ error: "Invalid wallet address" });
    if (!["employer", "employee"].includes(role))
      return res.status(400).json({ error: "role must be 'employer' or 'employee'" });
    if (!/\S+@\S+\.\S+/.test(email))
      return res.status(400).json({ error: "Invalid email address" });
    if (role === "employer" && !company_name)
      return res.status(400).json({ error: "company_name is required for employers" });

    // Verify signature
    const message = buildMessage(nonce);
    if (!verifySignature(address, message, signature))
      return res.status(401).json({ error: "Signature verification failed" });

    const addr = address.toLowerCase();

    // Check for existing account
    const existing = await User.findOne({
      $or: [{ wallet_address: addr }, { email: email.trim().toLowerCase() }]
    });
    if (existing)
      return res.status(409).json({ error: "Wallet or email already registered" });

    // Remove stale employer rows (from old middleware or previous failed registrations)
    const stale = await Employer.findOne({ wallet_address: addr });
    if (stale) {
      await Employer.deleteOne({ wallet_address: addr });
      console.log(`[auth] removed stale employer row for ${addr}`);
    }

    // Create user
    const user = await User.create({
      wallet_address: addr,
      name:           name.trim(),
      email:          email.trim().toLowerCase(),
      role,
    });

    // Create employer record with company details if needed
    let employer = null;
    if (role === "employer") {
      employer = await Employer.create({
        wallet_address: addr,
        company_name:   company_name.trim(),
        industry:       industry       ?? null,
        company_size:   company_size   ?? null,
      });
    }

    const enriched = await enrichUser(user);
    const token    = signToken({ id: user._id.toString(), address: addr, role: user.role });
    return res.status(201).json({ user: enriched, employer, token });
  } catch (err) {
    if (err.code === 11000)
      return res.status(409).json({ error: "Wallet or email already registered" });
    console.error("[auth/register]", err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;