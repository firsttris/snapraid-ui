import { expect, test } from "bun:test";
import { Hono } from "hono";
import { isOwnOrigin, requestGuard } from "../request-guard.ts";

const app = new Hono();
app.use("/api/*", requestGuard);
app.all("/api/do", (c) => c.text("done"));
app.get("/own", (c) => c.text(String(isOwnOrigin(c))));

const send = async (headers: Record<string, string>, method = "POST") =>
  (await app.request("http://nas:3000/api/do", { method, headers })).status;

test("request guard - another website cannot send a form or plain text", async () => {
  expect(await send({ origin: "http://evil.example", "content-type": "text/plain" })).toEqual(403);
  expect(await send({ origin: "http://evil.example" })).toEqual(403);
  expect(await send({ origin: "null", "content-type": "text/plain" })).toEqual(403);
  expect(await send({ "sec-fetch-site": "cross-site" })).toEqual(403);
  // JSON hidden in a parameter is still plain text to the browser
  expect(await send({ origin: "http://evil.example", "content-type": "text/plain; application/json" })).toEqual(403);
});

test("request guard - the UI, the dev frontend and scripts pass", async () => {
  expect(await send({ origin: "http://nas:3000" })).toEqual(200);
  expect(await send({ origin: "http://nas:5173" })).toEqual(200);
  expect(await send({})).toEqual(200);
});

test("request guard - behind a proxy that changes the host", async () => {
  expect(await send({ origin: "https://raid.example", "x-forwarded-host": "raid.example" })).toEqual(200);
  expect(await send({ origin: "https://raid.example", "sec-fetch-site": "same-origin" })).toEqual(200);
  expect(await send({ origin: "https://raid.example", "content-type": "application/json" })).toEqual(200);
});

test("request guard - reading is left to CORS, the WebSocket asks for the origin itself", async () => {
  expect(await send({ origin: "http://evil.example" }, "GET")).toEqual(200);
  const own = async (origin: string) =>
    (await app.request("http://nas:3000/own", { headers: { origin } })).text();
  expect(await own("http://evil.example")).toEqual("false");
  expect(await own("http://nas:3000")).toEqual("true");
});
