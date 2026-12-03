"use client";

import { useEffect, useState } from "react";
import { formatTime, pauseOthers } from "@/lib/media";
import { getLocalAudio } from "@/lib/local-audio";
import { readAudios, type NoteAudio } from "./types";

// Toca os áudios de um comentário. Com url: está no Storage da dona do caderno. Sem url: foi gravado por um visitante e fica neste aparelho.
function useAudioSrc(a: NoteAudio): { src: string | null; missing: boolean } {
  const safeUrl = a.url && /^https?:\/\//i.test(a.url) ? a.url : null;
  const [state, setState] = useState<{ src: string | null; missing: boolean }>({ src: safeUrl, missing: false });

  useEffect(() => {
    if (safeUrl) {
      setState({ src: safeUrl, missing: false });
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setState({ src: null, missing: false });
    getLocalAudio(a.id)
      .then((blob) => {
        if (cancelled) return;
        if (!blob) {
          setState({ src: null, missing: true });
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setState({ src: objectUrl, missing: false });
      })
      .catch(() => {
        if (!cancelled) setState({ src: null, missing: true });
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [a.id, safeUrl]);

  return state;
}

function NoteAudioPlayer({ audio, onRemove }: { audio: NoteAudio; onRemove?: () => void }) {
  const { src, missing } = useAudioSrc(audio);
  return (
    <div className="pdfnote-audio-row">
      <span aria-hidden="true">🎙</span>
      {src ? (
        <audio controls preload="metadata" src={src} onPlay={(e) => pauseOthers(e.currentTarget)} aria-label={`Áudio de ${formatTime(audio.dur)}`} />
      ) : (
        <span className="pdfnote-audio-miss">{missing ? "Este áudio não está mais neste aparelho." : "Carregando áudio…"}</span>
      )}
      {onRemove && (
        <button type="button" className="pdfnb-btn" aria-label="Remover áudio" title="Remover áudio" onClick={onRemove}>
          ✕
        </button>
      )}
    </div>
  );
}

const CSS = `
  .pdfnote-audios { display: grid; gap: 6px; margin: 6px 0; }
  .pdfnote-audio-row { display: flex; align-items: center; gap: 6px; }
  .pdfnote-audio-row audio { flex: 1; min-width: 0; height: 36px; }
  .pdfnote-audio-miss { flex: 1; font-size: 13px; color: var(--muted, #5b6675); }
`;

// Lista de áudios do comentário. Com onRemove, cada áudio ganha o botão de remover (cartão da dona / do visitante).
export function NoteAudioList({ audios, onRemove }: { audios?: unknown; onRemove?: (id: string) => void }) {
  const list = readAudios(audios);
  if (list.length === 0) return null;
  return (
    <div className="pdfnote-audios">
      {list.map((a) => (
        <NoteAudioPlayer key={a.id} audio={a} onRemove={onRemove ? () => onRemove(a.id) : undefined} />
      ))}
      <style>{CSS}</style>
    </div>
  );
}
