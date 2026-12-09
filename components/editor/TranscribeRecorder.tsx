"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { formatTime } from "@/lib/media";
import { markdownToHtml } from "@/lib/markdown-paste";

// Gravar e transcrever direto da barra de ferramentas do caderno, usando o reconhecimento de fala do Google
// que já vem no navegador (Chrome). Grátis, sem chave e sem saldo. O texto aparece ao vivo enquanto você fala.
// Ao parar, o TEXTO (não o áudio) vai para /api/meeting/process só para gerar o resumo com o Claude.
// Se o resumo falhar, a transcrição continua disponível para inserir na página.

type SpeechResultLike = { isFinal: boolean; 0: { transcript: string } };
type SpeechEventLike = { results: ArrayLike<SpeechResultLike> };
type SpeechErrorLike = { error: string };
interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechEventLike) => void) | null;
  onerror: ((event: SpeechErrorLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognizerCtor = new () => Recognizer;

function getCtor(): RecognizerCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const BLOCKED = "O navegador bloqueou o microfone. Toque no cadeado ao lado do endereço do site e permita o microfone.";
const ERRORS: Record<string, string> = {
  "not-allowed": BLOCKED,
  "service-not-allowed": BLOCKED,
  "audio-capture": "Não encontrei um microfone neste aparelho.",
  network: "Sem conexão para reconhecer a voz. Confira a internet e tente de novo.",
};

const DEFAULT_PROMPT = "Organize as anotações como material de estudo, destacando conceitos, exemplos, decisões e dúvidas.";

type Phase = "recording" | "paused" | "processing" | "done" | "error";
type Result = { transcript: string; summary: string };
type Kind = "summary" | "transcript" | "both";

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Transcrição em parágrafos (3 frases cada), para ficar legível na página. */
function transcriptToHtml(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  const sentences = clean.match(/[^.!?]+[.!?]*\s*/g) ?? [clean];
  // O reconhecimento de voz quase não põe pontuação: sem pontos, quebra a cada ~45 palavras.
  if (sentences.length < 3 && clean.split(" ").length > 60) {
    const words = clean.split(" ");
    const paragraphs: string[] = [];
    for (let i = 0; i < words.length; i += 45) paragraphs.push(`<p>${escapeHtml(words.slice(i, i + 45).join(" "))}</p>`);
    return paragraphs.join("");
  }
  const paragraphs: string[] = [];
  for (let i = 0; i < sentences.length; i += 3) {
    paragraphs.push(`<p>${escapeHtml(sentences.slice(i, i + 3).join("").trim())}</p>`);
  }
  return paragraphs.join("");
}

const CSS = `
.tr-tabs{display:flex;gap:6px;margin:4px 0 8px}
.tr-tabs .mm-btn.on{background:#0f766e;border-color:#0f766e;color:#fff}
.tr-out{max-height:min(40vh,320px);overflow-y:auto;margin:0 0 10px;padding:10px 12px;border:1px solid #cbd5dc;border-radius:12px;background:#fff;color:#14202b;font-size:.88rem;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;-webkit-overflow-scrolling:touch}
.tr-out.empty{color:#6b7885;font-style:italic}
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
  const [phase, setPhase] = useState<Phase>("recording");
  const [elapsed, setElapsed] = useState(0);
  const [live, setLive] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [view, setView] = useState<"summary" | "transcript">("summary");

  const recRef = useRef<Recognizer | null>(null);
  const wantRef = useRef(false); // ainda quer ouvir (não tocou em pausar/parar)
  const finishingRef = useRef(false);
  const finishedRef = useRef(false);
  const fatalRef = useRef<string | null>(null);
  const committedRef = useRef("");
  const currentRef = useRef("");
  const elapsedRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const outRef = useRef<HTMLDivElement>(null);
  const unmountedRef = useRef(false);

  function stopTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function refreshLive() {
    setLive([committedRef.current, currentRef.current].filter(Boolean).join(" "));
  }

  function commit() {
    if (currentRef.current) {
      committedRef.current = [committedRef.current, currentRef.current].filter(Boolean).join(" ");
      currentRef.current = "";
    }
    refreshLive();
  }

  useEffect(() => {
    unmountedRef.current = false;
    begin_session();
    return () => {
      unmountedRef.current = true;
      wantRef.current = false;
      stopTimer();
      const rec = recRef.current;
      if (rec) {
        rec.onend = null;
        rec.onresult = null;
        rec.onerror = null;
        try {
          rec.abort();
        } catch {
          // já parado
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mantém o texto ao vivo sempre mostrando o final.
  useEffect(() => {
    if (outRef.current) outRef.current.scrollTop = outRef.current.scrollHeight;
  }, [live]);

  function fail(message: string) {
    setError(message);
    setPhase("error");
  }

  /** Começa uma gravação nova do zero. */
  function begin_session() {
    if (!getCtor()) {
      fail("Este navegador não tem reconhecimento de fala. Use o Chrome (ou Edge/Safari) para transcrever.");
      return;
    }
    committedRef.current = "";
    currentRef.current = "";
    fatalRef.current = null;
    finishingRef.current = false;
    finishedRef.current = false;
    elapsedRef.current = 0;
    setElapsed(0);
    setLive("");
    setError(null);
    setNote(null);
    setResult(null);
    setPhase("recording");
    listen();
  }

  /** Liga (ou religa) a escuta e o cronômetro. */
  function listen() {
    wantRef.current = true;
    stopTimer();
    timerRef.current = setInterval(() => {
      if (wantRef.current) {
        elapsedRef.current += 0.25;
        setElapsed(elapsedRef.current);
      }
    }, 250);
    begin();
  }

  // O Chrome encerra a escuta sozinho depois de uma pausa na fala: aqui ela é religada enquanto você não parar.
  function begin() {
    const Ctor = getCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    recRef.current = rec;
    rec.lang = "pt-BR";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    currentRef.current = "";

    rec.onresult = (event) => {
      let spoken = "";
      for (let i = 0; i < event.results.length; i++) spoken += event.results[i][0].transcript;
      currentRef.current = spoken.trim();
      refreshLive();
    };
    rec.onerror = (event) => {
      if (event.error === "aborted" || event.error === "no-speech") return; // silêncio: segue ouvindo
      fatalRef.current = ERRORS[event.error] ?? "Não consegui usar o microfone agora. Tente de novo.";
    };
    rec.onend = () => {
      if (unmountedRef.current) return;
      commit();
      if (fatalRef.current) {
        const message = fatalRef.current;
        wantRef.current = false;
        stopTimer();
        if (!committedRef.current.trim()) {
          fail(message);
        } else {
          setNote(message);
          finish();
        }
        return;
      }
      if (wantRef.current) {
        window.setTimeout(() => {
          if (unmountedRef.current || !wantRef.current) return;
          try {
            begin();
          } catch {
            wantRef.current = false;
            finish();
          }
        }, 200);
        return;
      }
      if (finishingRef.current) finish();
    };

    try {
      rec.start();
    } catch {
      wantRef.current = false;
      stopTimer();
      fail("Não foi possível iniciar a escuta. Feche outros apps que usam o microfone e tente de novo.");
    }
  }

  function pause() {
    if (phase !== "recording") return;
    wantRef.current = false;
    stopTimer();
    try {
      recRef.current?.stop();
    } catch {
      // já parado
    }
    setPhase("paused");
  }

  function resume() {
    if (phase !== "paused") return;
    setPhase("recording");
    listen();
  }

  function stop() {
    finishingRef.current = true;
    wantRef.current = false;
    stopTimer();
    try {
      recRef.current?.stop();
    } catch {
      finish();
      return;
    }
    // se o navegador não avisar que terminou, segue assim mesmo
    window.setTimeout(() => finish(), 2000);
  }

  function finish() {
    if (finishedRef.current || unmountedRef.current) return;
    finishedRef.current = true;
    commit();
    const text = committedRef.current.trim();
    if (!text) {
      fail("Não ouvi nenhuma fala. Chegue mais perto do microfone e grave de novo.");
      return;
    }
    void summarize(text);
  }

  async function summarize(text: string) {
    setPhase("processing");
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sua sessão expirou. Entre novamente.");
      const form = new FormData();
      form.append("transcript", text);
      form.append("prompt", DEFAULT_PROMPT);
      const response = await fetch("/api/meeting/process", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: form,
      });
      let data: { error?: string; summary?: string } = {};
      try {
        data = await response.json();
      } catch {
        // resposta sem JSON (ex.: erro do servidor)
      }
      if (!response.ok || !data.summary) throw new Error(data.error || "Não foi possível gerar o resumo agora.");
      setResult({ transcript: text, summary: data.summary });
      setView("summary");
      setNote(null);
    } catch (cause) {
      // O resumo falhou, mas a transcrição está salva: ainda dá para inserir na página.
      setResult({ transcript: text, summary: "" });
      setView("transcript");
      setNote(`${cause instanceof Error ? cause.message : "Não foi possível gerar o resumo agora."} A transcrição está pronta para inserir.`);
    }
    setPhase("done");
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
    if ((phase === "recording" || phase === "paused") && live.trim() && !window.confirm("Descartar o que foi transcrito até agora?")) return;
    if (phase === "done" && !window.confirm("Fechar sem inserir na página? O resultado será descartado.")) return;
    onClose();
  }

  const active = phase === "recording" || phase === "paused";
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
          <div className={phase === "recording" ? "mm-rec-time live" : "mm-rec-time"} aria-live="off">
            {phase === "recording" && <span className="mm-dot" aria-hidden="true" />}
            {formatTime(elapsed)}
            {phase === "paused" && <span className="mm-note"> pausado</span>}
          </div>
        )}

        {active && (
          <>
            <div ref={outRef} className={live ? "tr-out" : "tr-out empty"} aria-live="polite">
              {live || (phase === "recording" ? "Ouvindo… comece a falar." : "Pausado.")}
            </div>
            <div className="mm-rec-actions">
              {phase === "recording" ? (
                <button type="button" className="mm-btn" onClick={pause}>Pausar</button>
              ) : (
                <button type="button" className="mm-btn" onClick={resume}>Continuar</button>
              )}
              <button type="button" className="mm-play wide" onClick={stop}>■ Parar e finalizar</button>
            </div>
            <p className="mm-note">A voz é transcrita pelo reconhecimento de fala do Google no navegador. Ao finalizar, só o texto é enviado à Anthropic para gerar o resumo. Mantenha esta tela aberta enquanto fala.</p>
          </>
        )}

        {phase === "processing" && (
          <p className="mm-note" role="status">
            <span className="tr-spin" aria-hidden="true" />
            Organizando o resumo…
          </p>
        )}

        {phase === "done" && result && (
          <>
            {note && <p className="mm-error">{note}</p>}
            <p className="mm-note">Pronto! O que você quer colocar na página?</p>
            <div className="tr-tabs" role="tablist" aria-label="Prévia">
              {result.summary && (
                <button type="button" role="tab" aria-selected={view === "summary"} className={view === "summary" ? "mm-btn on" : "mm-btn"} onClick={() => setView("summary")}>Resumo</button>
              )}
              <button type="button" role="tab" aria-selected={view === "transcript"} className={view === "transcript" ? "mm-btn on" : "mm-btn"} onClick={() => setView("transcript")}>Transcrição</button>
            </div>
            <div className="tr-out">{shown}</div>
            <div className="tr-choices">
              {result.summary && (
                <button type="button" className="mm-play wide" onClick={() => insert("summary")}>Inserir o resumo</button>
              )}
              <button type="button" className="mm-play wide" onClick={() => insert("transcript")}>Inserir a transcrição</button>
              {result.summary ? (
                <button type="button" className="mm-btn" onClick={() => insert("both")}>Inserir os dois</button>
              ) : (
                <button type="button" className="mm-btn" onClick={() => void summarize(result.transcript)}>Tentar gerar o resumo de novo</button>
              )}
            </div>
            <p className="mm-note">Revise nomes, números e termos técnicos: o reconhecimento de voz pode errar palavras de medicina.</p>
          </>
        )}

        {phase === "error" && (
          <>
            {error && <p className="mm-error">{error}</p>}
            <div className="mm-rec-actions">
              <button type="button" className="mm-play wide" onClick={begin_session}>● Gravar de novo</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
