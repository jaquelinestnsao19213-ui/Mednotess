"use client";

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { uploadFile } from "@/lib/upload";
import type { PageRow } from "@/lib/types";
import { BannerDecor, type Decor } from "./BannerDecor";
import { CoverArt, coverSvgOf, type CoverVisual } from "./NotebookCover";
import BannerEditor, { type EditorTab } from "./BannerEditor";
import { coverColorsOf, coverPartsOf } from "./cover-edit";

type Rec = Record<string, unknown>;

// Enquadramento do banner: deslocamento (fração da largura/altura do banner), zoom e altura em pixels (nulo = altura padrão).
// Com foto, x/y são o ponto da foto em foco (0–100%), z o zoom, f mostra a foto inteira e l é o brilho.
type BannerView = { x: number; y: number; z: number; h: number | null; f?: boolean; l?: number };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const isBannerKey = (k: string) => k.startsWith("banner");

// valor undefined apaga a chave
function applyPatch(base: Rec, patch: Rec): Rec {
  const next = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete next[k];
    else next[k] = v;
  }
  return next;
}

// Foto que aparece no banner: a do próprio banner, ou (páginas antigas, sem capa ilustrada) a foto da capa.
// "bannerHidePhoto" guarda a foto, mas mostra a capa escolhida no lugar.
export function bannerPhotoOf(visual: Rec, coverUrl?: string | null): string {
  if (visual.bannerHidePhoto === true) return "";
  const own = typeof visual.bannerPhoto === "string" ? visual.bannerPhoto : "";
  return own || (!visual.coverStyle ? coverUrl ?? "" : "");
}

export default function SubjectBanner({ page, notebookView, hideTitle, update, onError }: {
  page: PageRow;
  notebookView: boolean;
  hideTitle: boolean;
  update: (patch: Partial<PageRow>) => void;
  onError: (message: string) => void;
}) {
  const saved = (page.props?.visual ?? {}) as Rec;

  // Edição: tudo vai para um rascunho (com desfazer e refazer) e só vira definitivo ao tocar em Salvar.
  const [bannerEdit, setBannerEdit] = useState(false);
  const [draft, setDraftState] = useState<Rec | null>(null);
  const draftRef = useRef<Rec | null>(null);
  const hist = useRef<{ past: Rec[]; future: Rec[]; key: string; t: number }>({ past: [], future: [], key: "", t: 0 });
  const [tab, setTab] = useState<EditorTab>("capas");
  const [sel, setSel] = useState<string | null>(null);
  const [decorState, setDecorState] = useState<{ list: Decor[]; velvet: boolean }>({ list: [], velvet: false });

  // Ajuste do banner por gestos: arrastar (mover), pinça (zoom) e puxar a borda de baixo (altura).
  const [liveBanner, setLiveBanner] = useState<BannerView | null>(null);
  const liveRef = useRef<BannerView | null>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ kind: "pan"; sx: number; sy: number; bx: number; by: number } | { kind: "pinch"; d0: number; z0: number } | null>(null);
  const dragH = useRef<{ y0: number; h0: number } | null>(null);

  const vis: Rec = bannerEdit && draft ? draft : saved;

  const setDraft = (next: Rec | null) => {
    draftRef.current = next;
    setDraftState(next);
  };
  // Cada mudança entra no histórico. Mudanças contínuas (barras de tamanho, texto, cor) com a mesma chave viram um passo só.
  const mutate = (patch: Rec, key?: string) => {
    const cur = draftRef.current;
    if (!cur) return;
    const h = hist.current;
    const now = Date.now();
    if (!(key && h.key === key && now - h.t < 900)) {
      h.past = [...h.past, cur].slice(-60);
      h.future = [];
    }
    h.key = key ?? "";
    h.t = now;
    setDraft(applyPatch(cur, patch));
  };
  const undo = () => {
    const h = hist.current;
    const cur = draftRef.current;
    if (!cur || !h.past.length) return;
    const prev = h.past[h.past.length - 1];
    h.past = h.past.slice(0, -1);
    h.future = [cur, ...h.future];
    h.key = "";
    setDraft(prev);
  };
  const redo = () => {
    const h = hist.current;
    const cur = draftRef.current;
    if (!cur || !h.future.length) return;
    const next = h.future[0];
    h.future = h.future.slice(1);
    h.past = [...h.past, cur];
    h.key = "";
    setDraft(next);
  };
  // Fora do editor (menu •••) grava direto na página; dentro, vai para o rascunho.
  const setBanner = (patch: Rec, key?: string) => {
    if (draftRef.current) return mutate(patch, key);
    update({ props: { ...page.props, visual: applyPatch(saved, patch) } });
  };

  const setLive = (v: BannerView | null) => {
    liveRef.current = v;
    setLiveBanner(v);
  };

  const openEditor = () => {
    menuRef.current?.removeAttribute("open");
    hist.current = { past: [], future: [], key: "", t: 0 };
    setDraft({ ...saved });
    setSel(null);
    setTab("capas");
    setLive(null);
    setBannerEdit(true);
  };
  const finish = (save: boolean) => {
    const d = draftRef.current;
    if (save && d) {
      const next: Rec = { ...saved };
      for (const k of Object.keys(next)) if (isBannerKey(k)) delete next[k];
      for (const k of Object.keys(d)) if (isBannerKey(k)) next[k] = d[k];
      update({ props: { ...page.props, visual: next } });
    }
    setLive(null);
    setSel(null);
    setDraft(null);
    setBannerEdit(false);
  };
  const save = () => {
    commitBanner();
    finish(true);
  };
  const close = () => {
    if (hist.current.past.length > 0 && !window.confirm("Descartar as alterações do banner?")) return;
    finish(false);
  };

  async function onCover(file: File | undefined) {
    if (!file) return;
    try {
      const url = await uploadFile(file);
      // A foto do banner é separada da capa do caderno: enviar uma foto não mexe na capa.
      if (!draftRef.current) openEditor();
      setTab("fotos");
      mutate({ bannerPhoto: url, bannerHidePhoto: undefined, bannerPX: 50, bannerPY: 50, bannerPZ: 1, bannerFit: false, bannerLight: 100 });
    } catch {
      onError("Não foi possível enviar a capa. Confira se rodou o schema2.sql no Supabase.");
    }
  }

  const ownPhoto = typeof vis.bannerPhoto === "string" ? vis.bannerPhoto : "";
  const photo = bannerPhotoOf(vis, page.cover_url);
  const height = typeof vis.bannerH === "number" && Number.isFinite(vis.bannerH) ? clamp(vis.bannerH, 70, 360) : null;
  const stored: BannerView = photo
    ? {
        x: clamp(num(vis.bannerPX, 50), 0, 100),
        y: clamp(num(vis.bannerPY, 50), 0, 100),
        z: clamp(num(vis.bannerPZ, 1), 1, 4),
        h: height,
        f: vis.bannerFit === true,
        l: clamp(num(vis.bannerLight, 100), 50, 150),
      }
    : {
        x: clamp(num(vis.bannerX, 0), -1, 1),
        y: clamp(num(vis.bannerY, 0), -1, 1),
        z: clamp(num(vis.bannerZoom, 1), 0.3, 4),
        h: height,
      };
  const view = liveBanner ?? stored;
  const zMin = photo ? 1 : 0.3;
  const reset = photo ? { x: 50, y: 50, z: 1, f: false, l: 100 } : { x: 0, y: 0, z: 1 };
  const hasCustomBanner = stored.h !== null || stored.x !== reset.x || stored.y !== reset.y || stored.z !== 1 || !!stored.f || (stored.l ?? 100) !== 100;
  const toProps = (v: BannerView) => photo
    ? { bannerPX: v.x, bannerPY: v.y, bannerPZ: v.z, bannerH: v.h, bannerFit: !!v.f, bannerLight: v.l ?? 100 }
    : { bannerX: v.x, bannerY: v.y, bannerZoom: v.z, bannerH: v.h };

  function commitBanner() {
    const v = liveRef.current;
    if (!v) return;
    setLive(null);
    setBanner(toProps(v));
  }
  const startPan = (clientX: number, clientY: number) => {
    const b = liveRef.current ?? stored;
    gesture.current = { kind: "pan", sx: clientX, sy: clientY, bx: b.x, by: b.y };
  };
  const onArtDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!bannerEdit) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...touches.current.values()];
    if (pts.length >= 2) {
      const b = liveRef.current ?? stored;
      gesture.current = { kind: "pinch", d0: Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)), z0: b.z };
    } else {
      startPan(e.clientX, e.clientY);
    }
  };
  const onArtMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!bannerEdit || !touches.current.has(e.pointerId)) return;
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    const base = liveRef.current ?? stored;
    if (g.kind === "pinch") {
      const pts = [...touches.current.values()];
      if (pts.length < 2) return;
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      setLive({ ...base, z: clamp((g.z0 * d) / g.d0, zMin, 4) });
    } else if (photo) {
      // Arrasta a própria foto, revelando as partes cortadas.
      const img = artRef.current?.querySelector("img");
      if (!img || !img.naturalWidth) return;
      const W = img.clientWidth, H = img.clientHeight;
      const k = (base.f ? Math.min : Math.max)(W / img.naturalWidth, H / img.naturalHeight);
      const move = (from: number, delta: number, size: number, box: number) => {
        const spare = size * base.z - box;
        return Math.abs(spare) < 1 ? from : clamp(from - (delta / spare) * 100, 0, 100);
      };
      setLive({ ...base, x: move(g.bx, e.clientX - g.sx, img.naturalWidth * k, W), y: move(g.by, e.clientY - g.sy, img.naturalHeight * k, H) });
      gesture.current = { kind: "pan", sx: e.clientX, sy: e.clientY, bx: liveRef.current!.x, by: liveRef.current!.y };
    } else {
      const rect = artRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      setLive({
        ...base,
        x: clamp(g.bx + (e.clientX - g.sx) / rect.width, -1, 1),
        y: clamp(g.by + (e.clientY - g.sy) / rect.height, -1, 1),
      });
    }
  };
  const onArtUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    touches.current.delete(e.pointerId);
    if (touches.current.size === 1) {
      // Soltou um dedo da pinça: continua arrastando com o outro, sem pular.
      const p = [...touches.current.values()][0];
      startPan(p.x, p.y);
      return;
    }
    if (touches.current.size === 0) {
      gesture.current = null;
      commitBanner();
    }
  };
  const onHandleDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragH.current = { y0: e.clientY, h0: artRef.current?.getBoundingClientRect().height ?? 150 };
  };
  const onHandleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragH.current;
    if (!d) return;
    const base = liveRef.current ?? stored;
    setLive({ ...base, h: clamp(d.h0 + e.clientY - d.y0, 70, 360) });
  };
  const onHandleUp = () => {
    if (!dragH.current) return;
    dragH.current = null;
    commitBanner();
  };

  // Capa do banner: a do caderno (padrão) ou outra escolhida só para o banner. A foto fica guardada, só deixa de aparecer.
  const coverStyle = typeof vis.bannerCoverStyle === "string" ? vis.bannerCoverStyle : "";
  const coverVariant = num(vis.bannerCoverVariant, 0);
  const pickCover = (style: string | null, variant = 0) => {
    // Trocar de capa ou de cor da capa descarta as cores e os elementos escondidos da anterior.
    const changed = (style ?? "") !== coverStyle || (style ? variant : 0) !== coverVariant;
    setBanner({
      bannerCoverStyle: style ?? undefined,
      bannerCoverVariant: style ? variant : undefined,
      bannerHidePhoto: photo ? true : undefined,
      ...(changed ? { bannerRecolor: undefined, bannerHide: undefined } : {}),
    });
  };

  // Edição do desenho da capa: cores trocadas (original -> nova) e elementos escondidos, só neste banner.
  const recolor = (vis.bannerRecolor && typeof vis.bannerRecolor === "object" ? vis.bannerRecolor : {}) as Record<string, string>;
  const hidden = Array.isArray(vis.bannerHide) ? (vis.bannerHide as number[]) : [];
  const baseCover = (coverStyle ? { ...vis, coverStyle, coverVariant } : vis) as CoverVisual;
  const coverVisual: CoverVisual = { ...baseCover, coverRecolor: recolor, coverHide: hidden };
  const baseKey = `${baseCover.coverStyle ?? ""}|${baseCover.coverVariant ?? 0}`;
  const baseSvg = useMemo(
    () => (bannerEdit && !photo ? coverSvgOf(page.id, baseCover, page.title) : ""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bannerEdit, photo, baseKey, page.id, page.title],
  );
  const coverColors = useMemo(() => coverColorsOf(baseSvg), [baseSvg]);
  const coverParts = useMemo(() => coverPartsOf(baseSvg), [baseSvg]);

  return (
    <>
      <section className={`subject-banner${bannerEdit ? " is-editing" : ""}`} style={{ ["--subject-color" as string]: (vis.widgetColor as string | undefined) ?? "#526d62" }}>
        <BannerDecor
          items={Array.isArray(vis.bannerDecor) ? (vis.bannerDecor as Decor[]) : []}
          title={page.title || "Sem título"}
          editing={bannerEdit}
          selected={sel}
          onSelect={setSel}
          hideFab
          onState={setDecorState}
          onChange={(next) => setBanner({ bannerDecor: next })}
        >
          <div
            ref={artRef}
            className={`subject-banner-art${bannerEdit ? " editing" : ""}`}
            style={view.h ? { height: view.h } : undefined}
            onPointerDown={onArtDown}
            onPointerMove={onArtMove}
            onPointerUp={onArtUp}
            onPointerCancel={onArtUp}
          >
            {photo ? (
              <img
                className="banner-photo"
                src={photo}
                alt="Foto do banner"
                draggable={false}
                style={{ objectFit: view.f ? "contain" : "cover", objectPosition: `${view.x}% ${view.y}%`, transformOrigin: `${view.x}% ${view.y}%`, transform: `scale(${view.z})`, filter: `brightness(${view.l ?? 100}%)` }}
              />
            ) : (
              <div className="subject-banner-pan" style={{ transform: `translate(${view.x * 100}%, ${view.y * 100}%) scale(${view.z})` }}>
                <CoverArt id={page.id} visual={coverVisual} name={page.title} photo={page.cover_url ?? null} />
              </div>
            )}
            {bannerEdit && <p className="subject-banner-hint">Toque num elemento para ajustar · arraste para mover · pince para ampliar</p>}
          </div>
        </BannerDecor>
        {bannerEdit && (
          <div className="subject-banner-handle" role="separator" aria-label="Arraste para ajustar a altura do banner" onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp}>
            <span />
          </div>
        )}
        <div className="subject-banner-actions">
          {bannerEdit ? (
            <button type="button" className="subject-banner-done" aria-label="Salvar banner" onClick={save}>✓</button>
          ) : (
            <details className="subject-action-menu" ref={menuRef}>
              <summary aria-label="Mais ações">•••</summary>
              <div className="subject-action-popover">
                {notebookView && <button type="button" onClick={() => { menuRef.current?.removeAttribute("open"); setBanner({ showTitle: hideTitle }); }}>{hideTitle ? "Mostrar título abaixo da capa" : "Ocultar título abaixo da capa"}</button>}
                <button type="button" onClick={openEditor}>Editar banner</button>
                <button type="button" onClick={() => coverInput.current?.click()}>{photo ? "Trocar foto do banner" : "Usar uma foto no banner"}</button>
                {ownPhoto && <button type="button" onClick={() => setBanner({ bannerPhoto: null })}>Banner acompanha a capa</button>}
                {ownPhoto && <button type="button" onClick={() => { const v = { ...saved }; delete v.coverStyle; update({ cover_url: ownPhoto, props: { ...page.props, visual: v } }); }}>Usar esta foto também na capa</button>}
                {!ownPhoto && photo && <button type="button" onClick={() => update({ cover_url: null })}>Remover foto da capa e do banner</button>}
                {hasCustomBanner && <button type="button" onClick={() => { setLive(null); setBanner(toProps({ ...reset, h: null })); }}>Restaurar enquadramento</button>}
              </div>
            </details>
          )}
        </div>
        <div className="subject-banner-heading">
          <span className="subject-banner-icon" aria-hidden>{page.icon || "📓"}</span>
          <div>
            <h1 className="display">{page.title || "Sem título"}</h1>
            <p>Seu espaço de estudo · organize aulas, revisões e prioridades</p>
          </div>
        </div>
        {bannerEdit && (
          <BannerEditor
            pageId={page.id}
            title={page.title || ""}
            tab={tab}
            onTab={setTab}
            list={decorState.list}
            velvet={decorState.velvet}
            sel={sel}
            onSel={setSel}
            onList={(next, key) => setBanner({ bannerDecor: next }, key)}
            cover={{ style: coverStyle, variant: coverVariant }}
            onCover={pickCover}
            coverColors={coverColors}
            recolor={recolor}
            onRecolor={(orig, next) => setBanner({ bannerRecolor: { ...recolor, [orig]: next } }, `recolor:${orig}`)}
            onRecolorReset={() => setBanner({ bannerRecolor: undefined })}
            parts={coverParts}
            hiddenParts={hidden}
            onTogglePart={(i) => setBanner({ bannerHide: hidden.includes(i) ? hidden.filter((h) => h !== i) : [...hidden, i] })}
            onPartsReset={() => setBanner({ bannerHide: undefined })}
            photo={photo}
            hasPhoto={!!ownPhoto}
            photoHidden={vis.bannerHidePhoto === true}
            view={{ z: view.z, y: view.y, l: view.l ?? 100, f: !!view.f }}
            onView={(next) => setLive({ ...view, ...next })}
            onViewCommit={commitBanner}
            onToggleFit={() => setBanner(toProps({ ...view, f: !view.f, z: 1 }))}
            onPickPhoto={() => coverInput.current?.click()}
            onUseSavedPhoto={() => setBanner({ bannerHidePhoto: undefined })}
            canUndo={hist.current.past.length > 0}
            canRedo={hist.current.future.length > 0}
            onUndo={undo}
            onRedo={redo}
            onSave={save}
            onClose={close}
          />
        )}
      </section>
      <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => { void onCover(e.target.files?.[0]); e.target.value = ""; }} />
    </>
  );
}
