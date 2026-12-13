// A small client for the test API (port 4100). Signs in like the admin app (cookie session) and
// calls the same routes the admin screens call. Every call is logged to the run log, so a failed
// step can be reproduced by hand.
import { randomUUID } from "node:crypto";

export const API_URL = process.env.QA_API_URL ?? "http://localhost:4100";

const log = [];
export function runLog() {
  return log;
}

export class ApiError extends Error {
  constructor(method, path, status, body) {
    super(`${method} ${path} -> ${status}: ${typeof body === "string" ? body : JSON.stringify(body)}`);
    this.status = status;
    this.body = body;
  }
}

export class Session {
  constructor(label) {
    this.label = label;
    this.cookie = null;
  }

  async signIn(email, password) {
    const res = await fetch(`${API_URL}/auth/sign-in`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError("POST", "/auth/sign-in", res.status, body);
    const raw = res.headers.get("set-cookie") ?? "";
    this.cookie = raw.split(";")[0];
    return body;
  }

  /** Makes a call; returns { status, body } and never throws for an HTTP error. */
  async raw(method, path, body) {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(this.cookie ? { cookie: this.cookie } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }
    log.push({ who: this.label, method, path, request: body, status: res.status, response: parsed });
    return { status: res.status, body: parsed };
  }

  /** Makes a call and throws ApiError unless it succeeded. */
  async call(method, path, body) {
    const { status, body: out } = await this.raw(method, path, body);
    if (status < 200 || status >= 300) throw new ApiError(method, path, status, out);
    return out;
  }

  get(path) {
    return this.call("GET", path);
  }
  post(path, body) {
    return this.call("POST", path, body ?? {});
  }
  put(path, body) {
    return this.call("PUT", path, body ?? {});
  }
  del(path) {
    return this.call("DELETE", path);
  }
}

export const newId = () => randomUUID();
