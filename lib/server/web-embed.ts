import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { assertSafeUrl, safeFetchPage, type SafePage } from "./safe-fetch";

// Contrato usado por components/editor/WebEmbedView.tsx
export type WebEmbedInfo = {
  finalUrl: string;
  host: string;
  title: string;
  embeddable: boolean;
  readerHtml: string | null;
  description: string;
  image: string | null;
  siteName: string;
};

const BRANDS: { test: RegExp; name: string; title: string }[] = [
  { test: /(^|\.)(chatgpt\.com|chat\.openai\.com)$/, name: "ChatGPT", title: "Conversa do ChatGPT" },
  { test: /(^|\.)claude\.ai$/, name: "Claude", title: "Conversa do Claude" },
  { test: /(^|\.)gemini\.google\.com$/, name: "Gemini", title: "Conversa do Gemini" },
  { test: /(^|\.)(notion\.so|notion\.site)$/, name: "Notion", title: "Página do Notion" },
  { test: /(^|\.)canva\.com$/, name: "Canva", title: "Design do Canva" },
  { test: /(^|\.)(docs|drive)\.google\.com$/, name: "Google", title: "Documento do Google" },
];

const BLOCK_PAGE_TITLE = /^(just a moment|attention required|access denied|403 forbidden|are you a robot|verifying you are human)/i;
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const MAX_READER_CHARS = 300_000;

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try {
        return String.fromCodePoint(code);
      } catch {
        return m;
      }
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
}

const clean = (s: string | undefined, max: number) => decodeEntities(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function parseMeta(html: string, baseUrl: string) {
  const end = html.search(/<\/head>/i);
  const head = end > 0 ? html.slice(0, end) : html.slice(0, 200_000);
  const metas: Record<string, string> = {};
  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const key = (attr(m[0], "property") ?? attr(m[0], "name") ?? "").toLowerCase();
    const content = attr(m[0], "content");
    if (key && content && !(key in metas)) metas[key] = content;
  }
  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1];
  let image = "";
  const rawImage = (metas["og:image"] ?? metas["og:image:url"] ?? metas["twitter:image"] ?? "").trim();
  if (rawImage) {
    try {
      const u = new URL(decodeEntities(rawImage), baseUrl);
      if (u.protocol === "http:" || u.protocol === "https:") image = u.href;
    } catch {
      /* imagem inválida: ignora */
    }
  }
  return {
    title: clean(metas["og:title"] ?? metas["twitter:title"] ?? titleTag, 200),
    description: clean(metas["og:description"] ?? metas["twitter:description"] ?? metas["description"], 300),
    image,
    siteName: clean(metas["og:site_name"], 80),
  };
}

// Só diz que dá para exibir dentro do app quando o site não proíbe (X-Frame-Options / frame-ancestors).
export function canFrame(page: Pick<SafePage, "finalUrl" | "status" | "headers" | "html">): boolean {
  if (!page.finalUrl.startsWith("https:") || page.status >= 400 || !page.html) return false;
  if (page.headers["x-frame-options"]) return false;
  return !/frame-ancestors/i.test(String(page.headers["content-security-policy"] ?? ""));
}

const REMOVE = "script,style,iframe,frame,object,embed,form,input,button,textarea,select,link,meta,svg,math,noscript,base";

/** Modo leitura: texto principal do artigo, sem scripts, estilos ou formulários, com links absolutos. */
export function buildReaderHtml(html: string, baseUrl: string): string | null {
  try {
    const { document } = parseHTML(html);
    const article = new Readability(document as unknown as Document).parse();
    if (!article?.content || (article.textContent ?? "").trim().length < 200) return null;
    const { document: out } = parseHTML(`<!doctype html><html><body>${article.content}</body></html>`);
    out.querySelectorAll(REMOVE).forEach((el: Element) => el.remove());
    out.querySelectorAll("*").forEach((el: Element) => {
      for (const a of Array.from(el.attributes)) {
        const name = a.name.toLowerCase();
        if (name.startsWith("on") || name === "style" || name === "srcdoc" || name === "srcset") {
          el.removeAttribute(a.name);
        } else if (name === "href" || name === "src") {
          try {
            const u = new URL(a.value, baseUrl);
            if (u.protocol === "http:" || u.protocol === "https:") el.setAttribute(name, u.href);
            else el.removeAttribute(name);
          } catch {
            el.removeAttribute(name);
          }
        }
      }
    });
    const result = out.body.innerHTML as string;
    return result.length > MAX_READER_CHARS ? result.slice(0, MAX_READER_CHARS) : result;
  } catch {
    return null;
  }
}

/** Lança UnsafeUrlError se o endereço não for permitido; em falhas de rede devolve um cartão básico. */
export async function buildWebEmbed(raw: string): Promise<WebEmbedInfo> {
  const url = assertSafeUrl(raw);
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const brand = BRANDS.find((b) => b.test.test(url.hostname.toLowerCase()));
  const base: WebEmbedInfo = {
    finalUrl: url.href,
    host,
    title: brand?.title ?? host,
    embeddable: false,
    readerHtml: null,
    description: "",
    image: null,
    siteName: brand?.name ?? host,
  };
  try {
    const page = await safeFetchPage(url.href);
    if (page.status >= 400 || !page.html) return { ...base, finalUrl: page.finalUrl };
    const meta = parseMeta(page.html, page.finalUrl);
    if (BLOCK_PAGE_TITLE.test(meta.title)) return base; // página de verificação anti-robô
    const finalHost = new URL(page.finalUrl).hostname.replace(/^www\./, "");
    return {
      finalUrl: page.finalUrl,
      host: finalHost,
      title: meta.title || base.title,
      embeddable: canFrame(page),
      readerHtml: buildReaderHtml(page.html, page.finalUrl),
      description: meta.description,
      image: meta.image || null,
      siteName: meta.siteName || base.siteName,
    };
  } catch {
    return base;
  }
}
