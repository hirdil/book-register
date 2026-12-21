import http from "node:http";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";

const {
  API = "http://127.0.0.1:18080",
  KEYCLOAK = "http://127.0.0.1:8180",
  PORT = 3000,
} = process.env;

// Only proxy the browser login endpoints and theme assets. Never forward
// the hosting platform's cookies or authorization header to Keycloak.
function identity(req, res, path) {
  const headers = {};
  for (const name of [
    "content-type",
    "accept",
    "accept-language",
    "user-agent",
    "origin",
  ]) {
    if (req.headers[name]) headers[name] = req.headers[name];
  }
  headers.cookie = (req.headers.cookie || "")
    .split(/; */)
    .filter((value) => /^(KEYCLOAK_|AUTH_SESSION_ID|KC_)/.test(value))
    .join("; ");
  const upstream = http.request(
    KEYCLOAK + path,
    { method: req.method, headers },
    (response) => {
      // Preserve the browser's Origin on sign-in POSTs without sharing the login URL.
      if (response.headers["content-type"]?.startsWith("text/html")) {
        response.headers["referrer-policy"] = "strict-origin";
      }
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    },
  );
  upstream.on("error", () => res.writeHead(502).end());
  req.pipe(upstream);
}

http
  .createServer(async (req, res) => {
    const { pathname, search } = new URL(req.url, "http://localhost");
    const get = req.method === "GET";
    const fail = (code) => res.writeHead(code).end();
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (
      /^\/(resources\/|realms\/books\/(login-actions|protocol\/openid-connect)\/)/.test(
        pathname,
      ) &&
      (get || req.method === "POST")
    )
      return identity(req, res, pathname + search);
    res.setHeader("Cache-Control", "no-store");
    try {
      if (
        get &&
        (pathname === "/" || /^\/[\w-]+\.(js|css|woff2?)$/.test(pathname))
      ) {
        const file = pathname === "/" ? "index.html" : pathname.slice(1);
        const types = {
          html: "text/html",
          js: "text/javascript",
          css: "text/css",
          woff2: "font/woff2",
          woff: "font/woff",
        };
        res.setHeader("Content-Type", types[file.split(".").pop()]);
        return res.end(await readFile("dist/" + file));
      }
      if (get && /^\/covers\/\d{13}\.jpg$/.test(pathname)) {
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("Cache-Control", "private, max-age=86400");
        if (process.env.COVER_CACHE) {
          try {
            return res.end(
              await readFile(process.env.COVER_CACHE + pathname.slice(7)),
            );
          } catch {}
        }
        const cover = await fetch(
          "https://covers.openlibrary.org/b/isbn/" +
            pathname.slice(8, -4) +
            "-L.jpg?default=false",
          { signal: AbortSignal.timeout(15000) },
        );
        if (
          !cover.ok ||
          !cover.headers.get("content-type")?.startsWith("image/")
        )
          return fail(404);
        return Readable.fromWeb(cover.body).pipe(res);
      }
      const catalog = /^\/api\/books(\/\d{13})?$/.test(pathname);
      if (!catalog && !(get && pathname.startsWith("/q/"))) return fail(404);
      const headers = { "Content-Type": "application/json" };
      if (req.headers.authorization)
        headers.Authorization = req.headers.authorization;
      const response = await fetch(API + pathname + search, {
        method: req.method,
        headers,
        body: get ? undefined : req,
        duplex: "half",
        redirect: "manual",
      });
      res.statusCode = response.status;
      res.setHeader("Cache-Control", "no-store");
      res.setHeader(
        "Content-Type",
        response.headers.get("content-type") || "application/json",
      );
      if (response.body) Readable.fromWeb(response.body).pipe(res);
      else res.end();
    } catch (error) {
      fail(error.code === "ENOENT" ? 404 : 503);
    }
  })
  .listen(Number(PORT), "0.0.0.0");
