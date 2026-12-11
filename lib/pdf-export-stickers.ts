// Transforma um adesivo da página em imagem PNG para gravar dentro do PDF exportado.
// Só roda no navegador (usa canvas). O pdf-lib só aceita PNG/JPG, então emoji, SVG, polaroide e formas viram PNG com fundo transparente.
import type { PdfSticker } from "@/components/pdf/types";

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
// mesmo contorno branco usado na tela para as ilustrações em SVG
const OUTLINE = "drop-shadow(2px 0 0 #fff) drop-shadow(-2px 0 0 #fff) drop-shadow(0 2px 0 #fff) drop-shadow(0 -2px 0 #fff)";

type PolaroidData = {
  shape?: "circle" | "square" | "arrow";
  fill?: string;
  line?: string;
  width?: number;
  dash?: boolean;
  opacity?: number;
  points?: [number, number][];
  src?: string;
  x?: number;
  y?: number;
  zoom?: number;
  caption?: string;
};

export function readPolaroid(value: string): PolaroidData | null {
  if (!value.startsWith("polaroid:")) return null;
  try {
    return JSON.parse(value.slice("polaroid:".length)) as PolaroidData;
  } catch {
    return {};
  }
}

function canvasOf(px: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = px;
  c.height = px;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");
  return [c, ctx];
}

async function toPng(c: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
  if (!blob) throw new Error("não foi possível gerar a imagem do adesivo");
  return new Uint8Array(await blob.arrayBuffer());
}

// Baixa a imagem pelo fetch (assim o canvas não fica "contaminado" por origem diferente) e espera decodificar.
async function loadImage(src: string): Promise<{ im: HTMLImageElement; release: () => void }> {
  let url = src;
  let objectUrl = "";
  if (!src.startsWith("data:")) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`imagem do adesivo indisponível (${res.status})`);
    objectUrl = URL.createObjectURL(await res.blob());
    url = objectUrl;
  }
  const im = await new Promise<HTMLImageElement>((ok, no) => {
    const el = new Image();
    el.onload = () => ok(el);
    el.onerror = () => no(new Error("imagem do adesivo inválida"));
    el.src = url;
  });
  return { im, release: () => objectUrl && URL.revokeObjectURL(objectUrl) };
}

function rasterEmoji(value: string, px: number): Promise<Uint8Array> {
  const [c, ctx] = canvasOf(px);
  ctx.font = `${px * 0.72}px ${EMOJI_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(value, px / 2, px / 2 + px * 0.04);
  return toPng(c);
}

async function rasterImage(src: string, px: number, outline: boolean): Promise<Uint8Array> {
  const { im, release } = await loadImage(src);
  try {
    const [c, ctx] = canvasOf(px);
    const iw = im.naturalWidth || 100;
    const ih = im.naturalHeight || 100;
    const k = Math.min(px / iw, px / ih);
    const dw = iw * k;
    const dh = ih * k;
    if (outline) ctx.filter = OUTLINE; // Safari ignora o filtro: o adesivo sai só sem o contorno branco
    ctx.drawImage(im, (px - dw) / 2, (px - dh) / 2, dw, dh);
    return await toPng(c);
  } finally {
    release();
  }
}

function rasterShape(d: PolaroidData, px: number): Promise<Uint8Array> {
  const [c, ctx] = canvasOf(px);
  const k = px / 100;
  const width = d.width ?? 2;
  const fill = d.fill ?? "#f2a9bd";
  const line = d.line ?? "#c45c84";
  ctx.globalAlpha = d.opacity ?? 1;
  ctx.lineCap = "round";
  ctx.lineWidth = width * k;
  if (d.dash) ctx.setLineDash([0.1 * k, width * 2 * k]);
  ctx.beginPath();
  if (d.shape === "circle") ctx.arc(50 * k, 50 * k, 46 * k, 0, Math.PI * 2);
  else ctx.roundRect(4 * k, 4 * k, 92 * k, 92 * k, 6 * k);
  if (fill !== "none") {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (line !== "none" && width > 0) {
    ctx.strokeStyle = line;
    ctx.stroke();
  }
  return toPng(c);
}

async function rasterPolaroid(d: PolaroidData, px: number): Promise<Uint8Array> {
  const [c, ctx] = canvasOf(px);
  // cartão branco com proporção 0,82 centralizado, como na tela
  const cw = px * 0.82;
  const x0 = (px - cw) / 2;
  const pad = cw * 0.04;
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = px * 0.03;
  ctx.shadowOffsetY = px * 0.01;
  ctx.fillStyle = "#fff";
  ctx.fillRect(x0, 0, cw, px);
  ctx.shadowColor = "transparent";
  const capH = px * 0.16;
  const fx = x0 + pad;
  const fy = pad;
  const fw = cw - pad * 2;
  const fh = px - pad * 2 - capH;
  ctx.fillStyle = "#f3eeee";
  ctx.fillRect(fx, fy, fw, fh);
  if (d.src) {
    const { im, release } = await loadImage(d.src);
    try {
      const iw = im.naturalWidth || 1;
      const ih = im.naturalHeight || 1;
      const s0 = Math.max(fw / iw, fh / ih); // object-fit: cover
      const bw = iw * s0;
      const bh = ih * s0;
      const px100 = (d.x ?? 50) / 100;
      const py100 = (d.y ?? 50) / 100;
      const z = d.zoom ?? 1;
      const bx = (fw - bw) * px100;
      const by = (fh - bh) * py100;
      // o zoom escala em volta do ponto escolhido (transform-origin igual ao object-position)
      const ox = fw * px100;
      const oy = fh * py100;
      ctx.save();
      ctx.beginPath();
      ctx.rect(fx, fy, fw, fh);
      ctx.clip();
      ctx.drawImage(im, fx + ox + (bx - ox) * z, fy + oy + (by - oy) * z, bw * z, bh * z);
      ctx.restore();
    } finally {
      release();
    }
  }
  const caption = (d.caption ?? "").trim();
  if (caption) {
    ctx.fillStyle = "#333";
    ctx.font = `${px * 0.075}px cursive`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, px / 2, px - capH / 2, fw);
  }
  return toPng(c);
}

// Devolve o PNG do adesivo, ou null se for uma seta (ela é desenhada como linha, não como imagem).
export async function rasterizeSticker(s: PdfSticker, px: number): Promise<Uint8Array | null> {
  const size = Math.max(64, Math.min(1024, Math.round(px)));
  const pol = readPolaroid(s.value);
  if (pol) {
    if (pol.shape === "arrow") return null;
    if (pol.shape) return rasterShape(pol, size);
    return rasterPolaroid(pol, size);
  }
  if (s.kind === "emoji") return rasterEmoji(s.value, size);
  return rasterImage(s.value, size, s.value.startsWith("data:image/svg"));
}
