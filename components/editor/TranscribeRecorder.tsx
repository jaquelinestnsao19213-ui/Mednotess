"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { extFromMime, formatTime, pickRecorderMime } from "@/lib/media";
import { markdownToHtml } from "@/lib/markdown-paste";

// Gravar e transcrever direto da barra de ferramentas do caderno.
// Toca no botão → já começa a gravar. Ao parar, o áudio vai para /api/meeting/process
// (transcrição + resumo) e você escolhe o que inserir na página: o resumo ou a transcrição.

const MAX_BYTES = 4_000_000; // limite do servidor (/api/meeting/process)
const SAFE_BYTES = MAX_BYTES - 200_000;
const BITS_PER_SECOND = 24_000; // voz em baixa taxa: ~3 KB por segundo, cabe cerca de 20 minutos
const MAX_SECONDS = 20 * 60;
const DEFAULT_PROMPT = "Organize as anotações como material de estudo, destacando conceitos, exemplos, decisões e dúvidas.";

type Phase = "starting" | "recording" | "paused" | "processing" | "done" | "error";
type Result = { transcript: string; summary: string };
type Kind = "summary" | "transcript" | "both";

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Transcrição em parágrafos (4 frases cada), para ficar legível na página. */
function transcriptToHtml(text: string) {
  const sentences = text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]*\s*/g) ?? [text];
  const paragraphs: string[] = [];
  for (let i = 0; i < sentences.length; i += 4) {
    paragraphs.push(`<p>${escapeHtml(sentences.slice(i, i + 4).join("").trim())}</p>`);
  }
  return paragraphs.join("");
}

const CSS = `
.tr-tabs{display:flex;gap:6px;margin:4px 0 8px}
.tr-tabs .mm-btn.on{background:#0f766e;border-color:#0f766e;color:#fff}
.tr-out{max-height:min(40vh,320px);overflow-y:auto;margin:0 0 10px;padding:10px 12px;border:1px solid #cbd5dc;border-radius:12px;background:#fff;color:#14202b;font-size:.88rem;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;-webkit-overflow-scrolling:touch}
.tr-choices{display:grid;gap:8px}
.tr-choices .mm-play.wide{width:100%}
.tr-spin{display:inline-block;width:14px;height:14px;margin-right:8px;vertical-align:-2px;border:2px solid #cbd5dc;border-top-color:#0f766e;border-radius:50%;animation:tr-spin .8s linear infinite}
@keyframes tr-spin{to{transform:rotate(360deg)}}
`;

export default function TranscribeRecorder({
  onClose,
  onInsert,
}: {
  onClose: () => void;
  /** Recebe o HTML pronto para entrar na página, na posição do cursor. */
  onInsert: (html: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>("starting");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [view, setView] = useState<"summary" | "transcript">("summary");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const runRef = useRef(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bytesRef = useRef(0);
  const blobRef = useRef<Blob | null>(null);
  const elapsedRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const urlRef = useRef<string | null>(null);

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  function stopTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function dropAudio() {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setAudioUrl(null);
    blobRef.current = null;
  }

  // Começa a gravar assim que o painel abre; ao fechar, solta o microfone.
  useEffect(() => {
    void start();
    return () => {
      runRef.current += 1;
      stopTimer();
      const rec = recRef.current;
      if (rec && rec.state !== "inactive") {
        rec.onstop = null;
        try {
          rec.stop();
        } catch {
          // já parado
        }
      }
      stopStream();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function fail(message: string) {
    setError(message);
    setPhase("error");
  }

  async function start() {
    const run = ++runRef.current;
    setError(null);
    setNote(null);
    setResult(null);
    setPhase("starting");
    dropAudio();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      fail("Este navegador não permite gravar áudio direto no app.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (run !== runRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const mime = pickRecorderMime();
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: BITS_PER_SECOND } : { audioBitsPerSecond: BITS_PER_SECOND });
      } catch {
        rec = new MediaRecorder(stream);
      }
      chunksRef.current = [];
      bytesRef.current = 0;
      rec.ondataavailable = (event) => {
        if (!event.data || event.data.size === 0) return;
        chunksRef.current.push(event.data);
        bytesRef.current += event.data.size;
        if (bytesRef.current >= SAFE_BYTES && rec.state !== "inactive") {
          setNote("A gravação chegou ao limite de envio (4 MB) e foi encerrada.");
          rec.stop();
        }
      };
      rec.onstop = () => {
        stopTimer();
        stopStream();
        const type = rec.mimeType || mime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        if (blob.size === 0) {
          fail("A gravação saiu vazia. Verifique o microfone e tente de novo.");
          return;
        }
        blobRef.current = blob;
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        setAudioUrl(url);
        if (blob.size > MAX_BYTES) {
          fail("A gravação passou de 4 MB e não dá para enviar. Grave um trecho menor.");
          return;
        }
        void process(blob);
      };
      rec.onerror = () => setError("A gravação foi interrompida por um erro do navegador.");
      recRef.current = rec;
      elapsedRef.current = 0;
      setElapsed(0);
      rec.start(1000);
      timerRef.current = setInterval(() => {
        if (rec.state !== "recording") return;
        elapsedRef.current += 0.25;
        setElapsed(elapsedRef.current);
        if (elapsedRef.current >= MAX_SECONDS) {
          setNote("A gravação chegou a 20 minutos e foi encerrada.");
          rec.stop();
        }
      }, 250);
      setPhase("recording");
    } catch (cause) {
      stopStream();
      const name = cause instanceof DOMException ? cause.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        fail("O navegador não liberou o microfone. Permita o acesso nas configurações do site e tente de novo.");
      } else if (name === "NotFoundError") {
        fail("Nenhum microfone foi encontrado neste aparelho.");
      } else {
        fail("Não foi possível iniciar a gravação.");
      }
    }
  }

  function pause() {
    const rec = recRef.current;
    if (rec && rec.state === "recording") {
      rec.pause();
      setPhase("paused");
    }
  }

  function resume() {
    const rec = recRef.current;
    if (rec && rec.state === "paused") {
      rec.resume();
      setPhase("recording");
    }
  }

  function stop() {
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
  }

  async function process(blob: Blob) {
    setPhase("processing");
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sua sessão expirou. Entre novamente.");
      const form = new FormData();
      form.append("audio", blob, `gravacao.${extFromMime(blob.type) || "webm"}`);
      form.append("prompt", DEFAULT_PROMPT);
      const response = await fetch("/api/meeting/process", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: form,
      });
      let data: { error?: string; transcript?: string; summary?: string } = {};
      try {
        data = await response.json();
      } catch {
        // resposta sem JSON (ex.: erro do servidor)
      }
      if (!response.ok) {
        throw new Error(data.error || (response.status === 413 ? "O áudio passou do limite de envio (4 MB)." : "Não foi possível processar o áudio agora."));
      }
      const next = { transcript: data.transcript ?? "", summary: data.summary ?? "" };
      setResult(next);
      setView(next.summary ? "summary" : "transcript");
      setPhase("done");
    } catch (cause) {
      fail(cause instanceof Error ? cause.message : "Ocorreu um erro. Tente novamente.");
    }
  }

  function insert(kind: Kind) {
    if (!result) return;
    const when = new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    const parts: string[] = [];
    if (kind !== "transcript" && result.summary) parts.push(`<h3>Resumo da gravação · ${when}</h3>${markdownToHtml(result.summary)}`);
    if (kind !== "summary" && result.transcript) parts.push(`<h3>Transcrição · ${when}</h3>${transcriptToHtml(result.transcript)}`);
    if (parts.length) onInsert(parts.join(""));
  }

  function requestClose() {
    if (phase === "processing") return;
    if ((phase === "recording" || phase === "paused") && !window.confirm("Descartar a gravação em andamento?")) return;
    if (phase === "done" && !window.confirm("Fechar sem inserir na página? O resultado será descartado.")) return;
    onClose();
  }

  const live = phase === "recording" || phase === "paused";
  const shown = result ? (view === "summary" ? result.summary : result.transcript) : "";

  return (
    <div className="mm-modal" role="dialog" aria-modal="true" aria-label="Transcrever áudio" onMouseDown={(e) => e.stopPropagation()}>
      <style>{CSS}</style>
      <div className="mm-modal-card">
        <div className="mm-modal-head">
          <strong>Transcrever áudio</strong>
          <button type="button" className="mm-btn" aria-label="Fechar" disabled={phase === "processing"} onClick={requestClose}>✕</button>
        </div>

        {phase !== "done" && (
          <div className={live ? "mm-rec-time live" : "mm-rec-time"} aria-live="off">
            {phase === "recording" && <span className="mm-dot" aria-hidden="true" />}
            {formatTime(elapsed)}
            {phase === "paused" && <span className="mm-note"> pausado</span>}
          </div>
        )}

        {phase === "starting" && <p className="mm-note">Liberando o microfone…</p>}

        {live && (
          <>
            <p className="mm-note">Fale normalmente. Ao parar, a IA transcreve e prepara o resumo.</p>
            <div className="mm-rec-actions">
              {phase === "recording" ? (
                <button type="button" className="mm-btn" onClick={pause}>Pausar</button>
              ) : (
                <button type="button" className="mm-btn" onClick={resume}>Continuar</button>
              )}
              <button type="button" className="mm-play wide" onClick={stop}>■ Parar e transcrever</button>
            </div>
            <p className="mm-note">Ao parar, o áudio é enviado para transcrição (OpenAI) e resumo (Anthropic). Limite: 4 MB, cerca de 20 minutos.</p>
          </>
        )}

        {phase === "processing" && (
          <p className="mm-note" role="status">
            <span className="tr-spin" aria-hidden="true" />
            Transcrevendo e organizando… pode levar até um minuto.
          </p>
        )}

        {phase === "done" && result && (
          <>
            {note && <p className="mm-note">{note}</p>}
            <p className="mm-note">Pronto! O que você quer colocar na página?</p>
            <div className="tr-tabs" role="tablist" aria-label="Prévia">
              {result.summary && (
                <button type="button" role="tab" aria-selected={view === "summary"} className={view === "summary" ? "mm-btn on" : "mm-btn"} onClick={() => setView("summary")}>Resumo</button>
              )}
              {result.transcript && (
                <button type="button" role="tab" aria-selected={view === "transcript"} className={view === "transcript" ? "mm-btn on" : "mm-btn"} onClick={() => setView("transcript")}>Transcrição</button>
              )}
            </div>
            <div className="tr-out">{shown}</div>
            <div className="tr-choices">
              {result.summary && (
                <button type="button" className="mm-play wide" onClick={() => insert("summary")}>Inserir o resumo</button>
              )}
              {result.transcript && (
                <button type="button" className="mm-play wide" onClick={() => insert("transcript")}>Inserir a transcrição</button>
              )}
              {result.summary && result.transcript && (
                <button type="button" className="mm-btn" onClick={() => insert("both")}>Inserir os dois</button>
              )}
            </div>
            <p className="mm-note">Revise nomes, números e decisões antes de usar como material de estudo.</p>
          </>
        )}

        {phase === "error" && (
          <>
            {error && <p className="mm-error">{error}</p>}
            <div className="mm-rec-actions">
              {blobRef.current && blobRef.current.size <= MAX_BYTES && (
                <button type="button" className="mm-btn" onClick={() => blobRef.current && void process(blobRef.current)}>Tentar enviar de novo</button>
              )}
              <button type="button" className="mm-play wide" onClick={() => void start()}>● Gravar de novo</button>
            </div>
            {audioUrl && (
              <a className="mm-note" href={audioUrl} download={`gravacao.${extFromMime(blobRef.current?.type) || "webm"}`}>
                Baixar uma cópia da gravação
              </a>
            )}
          </>
        )}
      </div>
    </div>
  );
}
