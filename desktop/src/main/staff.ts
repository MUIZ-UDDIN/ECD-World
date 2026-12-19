import { getSettings } from "./db";
import type { Staff } from "../shared/types";

export type StaffSession = { token: string; staff: Staff };

export async function staffLogin(
  username: string,
  password: string,
): Promise<{ ok: true; session: StaffSession } | { ok: false; error: string }> {
  const { serverUrl } = getSettings();
  try {
    const response = await fetch(`${serverUrl.replace(/\/+$/, "")}/api/staff/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      staff?: Staff;
      error?: string;
    };
    if (!response.ok || !data.ok || !data.token || !data.staff) {
      return { ok: false, error: data.error ?? "Invalid username or password." };
    }
    return { ok: true, session: { token: data.token, staff: data.staff } };
  } catch {
    return { ok: false, error: "Could not reach the website. Check your internet connection." };
  }
}

export async function ownerLogin(
  email: string,
  password: string,
): Promise<{ ok: true; session: { token: string; email: string } } | { ok: false; error: string }> {
  const { serverUrl } = getSettings();
  try {
    const response = await fetch(`${serverUrl.replace(/\/+$/, "")}/api/owner/desktop-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      error?: string;
    };
    if (!response.ok || !data.ok || !data.token) {
      return { ok: false, error: data.error ?? "Those details don't match the owner account." };
    }
    return { ok: true, session: { token: data.token, email } };
  } catch {
    return { ok: false, error: "Could not reach the website. Check your internet connection." };
  }
}

export async function staffHeartbeat(token: string): Promise<{ ok: boolean; disabled?: boolean }> {
  const { serverUrl } = getSettings();
  try {
    const response = await fetch(`${serverUrl.replace(/\/+$/, "")}/api/staff/heartbeat`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 401 || response.status === 403) {
      return { ok: false, disabled: true };
    }
    return { ok: response.ok };
  } catch {
    return { ok: false };
  }
}

export async function staffLogout(token: string): Promise<void> {
  const { serverUrl } = getSettings();
  try {
    await fetch(`${serverUrl.replace(/\/+$/, "")}/api/staff/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // best effort
  }
}
