// Keeps other websites from acting on the backend through the browser of someone who can reach it.
// CORS only stops them from reading the answer: a form or a text/plain fetch is sent without asking
// first. With the login the SameSite cookie stops them too, without it (or behind an authentication
// proxy with a laxer cookie) only this does.
import type { Context, MiddlewareHandler } from "hono";

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

const hostnameOf = (origin: string): string | null => {
  try {
    return new URL(origin).hostname;
  } catch {
    return null; // "null", from a sandboxed frame or a file
  }
};

/**
 * Whether a request comes from the UI itself or from no website at all (curl, a script). Compared
 * by host name, the development frontend runs on another port.
 */
export const isOwnOrigin = (c: Context): boolean => {
  const origin = c.req.header("origin");
  if (!origin) return c.req.header("sec-fetch-site") !== "cross-site";
  if (c.req.header("sec-fetch-site") === "same-origin") return true;
  const hostname = hostnameOf(origin);
  if (!hostname) return false;
  // A proxy may pass its own Host on and the one the browser asked for in X-Forwarded-Host
  const forwarded = c.req.header("x-forwarded-host")?.split(",")[0].trim();
  return hostname === new URL(c.req.url).hostname || (!!forwarded && hostname === hostnameOf(`http://${forwarded}`));
};

/**
 * Refuses requests that change something and that another website could have sent. One with a JSON
 * body passes: the browser asks first before it sends that to another origin, and the CORS answer is
 * no. So the UI, which always says JSON, also works behind a proxy that does not pass the Host on.
 */
export const requestGuard: MiddlewareHandler = async (c, next) => {
  const isJson = /^application\/json\b/i.test(c.req.header("content-type") ?? "");
  if (SAFE_METHODS.includes(c.req.method) || isJson || isOwnOrigin(c)) return next();
  return c.json({ error: "Cross-origin request refused" }, 403);
};
