import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getSetting, setSetting } from "./db";

// Single credential for the product manager app. Existing installs from the
// two-role version already store their manager PIN in this key.
const PIN_KEY = "pin:manager";

export function validPin(pin: string) {
  return /^\d{4,8}$/.test(pin);
}

export function setupComplete() {
  return Boolean(getSetting(PIN_KEY));
}

export function setPin(pin: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(pin, salt, 32).toString("hex");
  setSetting(PIN_KEY, `${salt}:${hash}`);
}

export function verifyPin(pin: string) {
  const stored = getSetting(PIN_KEY);
  if (!stored) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(pin, salt, 32);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}
