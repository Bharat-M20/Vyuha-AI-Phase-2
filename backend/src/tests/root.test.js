import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import app from "../app.js";

test("the Docker UI can handle the root path", async (t) => {
  const original = process.env.SERVE_UI;
  app.get("/", (req, res) => res.send("frontend"));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
    if (original === undefined) delete process.env.SERVE_UI;
    else process.env.SERVE_UI = original;
  });
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  process.env.SERVE_UI = "false";
  assert.equal(await (await fetch(url)).text(), "Vyuha AI Backend Running");
  process.env.SERVE_UI = "true";
  assert.equal(await (await fetch(url)).text(), "frontend");
});
