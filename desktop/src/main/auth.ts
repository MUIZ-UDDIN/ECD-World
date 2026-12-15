import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getSetting, setSetting } from "./db";
import type { Role } from "../shared/types";

function settingKey(role: Role) {
  return `pin:${role}`;
}

export function validPin(pin: string) {
  return /^\d{4,8}$/.test(pin);
}

export function hasPin(role: Role) {
  return Boolean(getSetting(settingKey(role)));
}

export function setupComplete() {
  return hasPin("owner") && hasPin("manager");
}

export function setPin(role: Role, pin: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(pin, salt, 32).toString("hex");
  setSetting(settingKey(role), `${salt}:${hash}`);
}

export function verifyPin(role: Role, pin: string) {
  const stored = getSetting(settingKey(role));
  if (!stored) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(pin, salt, 32);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}
