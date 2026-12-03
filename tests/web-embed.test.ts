import assert from "node:assert/strict";
import test from "node:test";
import { assertSafeUrl, isBlockedIp, safeFetchPage, UnsafeUrlError } from "../lib/server/safe-fetch";
import { buildReaderHtml, canFrame, parseMeta } from "../lib/server/web-embed";

test("bloqueia endereços locais, privados e protocolos perigosos", () => {
  const bad = [
    "http://localhost/", "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/",
    "http://[::ffff:127.0.0.1]/", "http://169.254.169.254/latest/meta-data", "http://10.0.0.5/",
    "http://192.168.1.1/", "http://172.16.0.1/", "http://100.64.0.1/", "http://[fd00::1]/", "http://[fe80::1]/",
    "https://user:pw@example.com/", "https://example.com:8080/", "ftp://example.com/", "file:///etc/passwd",
    "javascript:alert(1)", "http://intranet/", "http://foo.internal/",
  ];
  for (const u of bad) assert.throws(() => assertSafeUrl(u), UnsafeUrlError, u);
});

test("aceita sites públicos comuns", () => {
  for (const u of ["https://chatgpt.com/share/abc", "https://www.gov.br/anvisa", "http://93.184.216.34/"]) {
    assert.doesNotThrow(() => assertSafeUrl(u), u);
  }
  assert.equal(isBlockedIp("8.8.8.8"), false);
  assert.equal(isBlockedIp("2606:4700::1111"), false);
});

test("não conecta em endereço local mesmo se pedirem", async () => {
  await assert.rejects(() => safeFetchPage("http://127.0.0.1/"), UnsafeUrlError);
});

test("lê título, descrição, imagem e site da página", () => {
  const html = `<html><head><meta charset="utf-8"><title>Fallback &amp; título</title>
    <meta property="og:title" content="Interpretação &#39;teste&#39;"><meta property="og:description" content='Prévia &quot;do assunto&quot;'>
    <meta property="og:image" content="/img/a.png"><meta property="og:site_name" content="ChatGPT"></head><body></body></html>`;
  assert.deepEqual(parseMeta(html, "https://chatgpt.com/share/abc"), {
    title: "Interpretação 'teste'",
    description: 'Prévia "do assunto"',
    image: "https://chatgpt.com/img/a.png",
    siteName: "ChatGPT",
  });
  assert.equal(parseMeta(`<meta property="og:image" content="javascript:alert(1)">`, "https://a.com").image, "");
});

test("só diz que dá para incorporar quando o site permite", () => {
  const page = { finalUrl: "https://a.com/", status: 200, html: "<p>x</p>", headers: {} };
  assert.equal(canFrame(page), true);
  assert.equal(canFrame({ ...page, headers: { "x-frame-options": "DENY" } }), false);
  assert.equal(canFrame({ ...page, headers: { "content-security-policy": "frame-ancestors 'self'" } }), false);
  assert.equal(canFrame({ ...page, finalUrl: "http://a.com/" }), false);
  assert.equal(canFrame({ ...page, status: 403 }), false);
});

test("modo leitura remove scripts, eventos e links perigosos", () => {
  const body = "<p>" + "Texto de estudo sobre fisiologia renal. ".repeat(15) + "</p>";
  const html = `<html><head><title>T</title></head><body><article><h1>T</h1>${body}
    <script>alert(1)</script><a href="javascript:alert(2)" onclick="x()">ruim</a><a href="/rel">ok</a>
    <img src="/i.png" onerror="y()"><iframe src="https://evil.test"></iframe></article></body></html>`;
  const out = buildReaderHtml(html, "https://site.com/artigo") ?? "";
  assert.ok(out.includes("fisiologia renal"));
  assert.ok(!/<script|<iframe|onclick|onerror|javascript:/i.test(out), out);
  assert.ok(out.includes('href="https://site.com/rel"'));
  assert.equal(buildReaderHtml("<html><body><p>curto</p></body></html>", "https://a.com"), null);
});
