import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import type { Readable } from "node:stream";

// Busca páginas externas com proteção contra SSRF: só http(s) público, portas 80/443,
// IPs privados/locais bloqueados NA HORA DA CONEXÃO (anti DNS-rebinding), redirecionamentos
// revalidados a cada salto, limite de tamanho e de tempo.

export class UnsafeUrlError extends Error {
  constructor(message = "Endereço não permitido.") {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

const MAX_REDIRECTS = 3;
const DEFAULT_MAX_BYTES = 1024 * 1024;
const TOTAL_TIMEOUT_MS = 8_000;

const blocked = new net.BlockList();
const V4: [string, number][] = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];
const V6: [string, number][] = [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["100::", 64], ["2001::", 32],
  ["2001:db8::", 32], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
];
for (const [addr, prefix] of V4) blocked.addSubnet(addr, prefix, "ipv4");
for (const [addr, prefix] of V6) blocked.addSubnet(addr, prefix, "ipv6");

export function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 0) return true;
  try {
    return blocked.check(ip, family === 4 ? "ipv4" : "ipv6");
  } catch {
    return true;
  }
}

export function assertSafeUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError("Endereço inválido.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new UnsafeUrlError("Use um endereço http ou https.");
  if (url.username || url.password) throw new UnsafeUrlError();
  if (url.port && url.port !== "80" && url.port !== "443") throw new UnsafeUrlError();
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host) throw new UnsafeUrlError();
  const isIp = net.isIP(host) !== 0;
  if (!isIp && !host.includes(".")) throw new UnsafeUrlError();
  if (host === "localhost" || /\.(localhost|local|internal|lan|home|corp)$/.test(host)) throw new UnsafeUrlError();
  if (isIp && isBlockedIp(host)) throw new UnsafeUrlError();
  return url;
}

// Resolve o DNS e recusa se QUALQUER endereço for privado; a conexão usa o IP já validado.
const safeLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    if (!addresses.length || addresses.some((a) => isBlockedIp(a.address))) {
      return callback(new UnsafeUrlError() as NodeJS.ErrnoException, "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

function requestOnce(url: URL, timeoutMs: number): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        lookup: safeLookup,
        agent: false,
        timeout: timeoutMs,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; MednotesLinkPreview/1.0)",
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
          "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
          "Accept-Encoding": "gzip, deflate, br",
        },
      },
      resolve
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}

function readLimited(res: http.IncomingMessage, max: number, timeoutMs: number): Promise<Buffer> {
  return new Promise((resolve) => {
    const encoding = String(res.headers["content-encoding"] ?? "").toLowerCase();
    let stream: Readable = res;
    if (encoding === "gzip" || encoding === "x-gzip") stream = res.pipe(zlib.createGunzip());
    else if (encoding === "deflate") stream = res.pipe(zlib.createInflate());
    else if (encoding === "br") stream = res.pipe(zlib.createBrotliDecompress());
    else if (encoding && encoding !== "identity") {
      res.destroy();
      return resolve(Buffer.alloc(0));
    }
    const chunks: Buffer[] = [];
    let size = 0;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      stream.destroy();
      res.destroy();
      resolve(Buffer.concat(chunks));
    };
    const timer = setTimeout(finish, Math.max(500, timeoutMs));
    stream.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
      size += chunk.length;
      if (size >= max) finish();
    });
    stream.on("end", finish);
    stream.on("error", finish); // conteúdo cortado: usa o que já chegou
  });
}

function decodeBody(buf: Buffer, contentType: string): string {
  let charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  if (!charset) charset = /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 2048).toString("latin1"))?.[1];
  try {
    return new TextDecoder(charset ?? "utf-8").decode(buf);
  } catch {
    return buf.toString("utf8");
  }
}

export type SafePage = {
  finalUrl: string;
  status: number;
  headers: http.IncomingHttpHeaders;
  html: string;
};

export async function safeFetchPage(rawUrl: string, maxBytes = DEFAULT_MAX_BYTES): Promise<SafePage> {
  const started = Date.now();
  let current = assertSafeUrl(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const remaining = TOTAL_TIMEOUT_MS - (Date.now() - started);
    if (remaining <= 0) throw new Error("timeout");
    const res = await requestOnce(current, remaining);
    const status = res.statusCode ?? 0;
    const location = res.headers.location;
    if (status >= 300 && status < 400 && location) {
      res.resume();
      current = assertSafeUrl(new URL(location, current).href);
      continue;
    }
    const contentType = String(res.headers["content-type"] ?? "");
    const isHtml = /text\/html|application\/xhtml\+xml/i.test(contentType);
    let html = "";
    if (isHtml) {
      const buf = await readLimited(res, maxBytes, TOTAL_TIMEOUT_MS - (Date.now() - started));
      html = decodeBody(buf, contentType);
    } else {
      res.destroy();
    }
    return { finalUrl: current.href, status, headers: res.headers, html };
  }
  throw new Error("redirects");
}
