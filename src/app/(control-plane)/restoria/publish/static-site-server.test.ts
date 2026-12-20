import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { serveStaticFolder } from "./static-site-server";

/** The server of a built site for the upgrade's page compare: a temp folder, real requests to 127.0.0.1. */

async function servedSite(t: TestContext, with404 = true) {
  const dir = mkdtempSync(join(tmpdir(), "static-site-"));
  const root = join(dir, "out");
  mkdirSync(join(root, "el", "x"), { recursive: true });
  writeFileSync(join(dir, "secret.txt"), "outside");
  const files: Record<string, string> = { "index.html": "home", "el.html": "greek", "el/about.html": "about", "el/x/index.html": "x", "style.css": "body{}" };
  if (with404) files["404.html"] = "missing page";
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, name), text);
  const served = await serveStaticFolder(root);
  t.after(async () => {
    await served.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return served;
}

/** A request whose path is sent as written (`fetch` would resolve the `..` itself). */
function rawRequest(origin: string, path: string, method = "GET"): Promise<{ status: number; body: string }> {
  const { hostname, port } = new URL(origin);
  return new Promise((done, failed) => {
    const sent = request({ hostname, port, path, method }, (response) => {
      let body = "";
      response.on("data", (chunk) => (body += String(chunk)));
      response.on("end", () => done({ status: response.statusCode ?? 0, body }));
    });
    sent.on("error", failed);
    sent.end();
  });
}

test("the clean-URL order: the file, then .html, then index.html; anything else is 404.html with status 404", async (t) => {
  const { origin } = await servedSite(t);
  const pages = [["/", "home"], ["/el", "greek"], ["/el/about", "about"], ["/el/about?x=1", "about"], ["/el/x/", "x"]];
  for (const [path, text] of pages) {
    const response = await fetch(origin + path);
    assert.deepEqual([response.status, await response.text()], [200, text], path);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
  }
  const css = await fetch(`${origin}/style.css`);
  assert.deepEqual([css.headers.get("content-type"), await css.text()], ["text/css", "body{}"]);
  const missing = await fetch(`${origin}/nothing`);
  assert.deepEqual([missing.status, await missing.text()], [404, "missing page"]);
});

test("without a 404.html a missing page says «not found»", async (t) => {
  const { origin } = await servedSite(t, false);
  const missing = await fetch(`${origin}/nothing`);
  assert.deepEqual([missing.status, await missing.text()], [404, "not found"]);
});

test("nothing outside the folder is read; only GET and HEAD are answered", async (t) => {
  const { origin } = await servedSite(t);
  for (const path of ["/../secret.txt", "/%2e%2e/secret.txt", "/el/..%2f..%2fsecret.txt", "/%2e%2e%5csecret.txt"]) {
    assert.deepEqual(await rawRequest(origin, path), { status: 404, body: "missing page" }, path);
  }
  assert.equal((await rawRequest(origin, "/el", "POST")).status, 405);
  assert.deepEqual(await rawRequest(origin, "/el", "HEAD"), { status: 200, body: "" });
});

test("close frees the port", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "static-site-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const served = await serveStaticFolder(dir);
  await fetch(served.origin);
  await served.close();
  await assert.rejects(fetch(served.origin));
});
