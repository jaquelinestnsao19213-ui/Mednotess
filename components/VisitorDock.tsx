"use client";

import { Clipboard, MessageSquare, PenLine, X } from "lucide-react";
import "@/app/shared-annotate.css";

type Props = {
  placing: null | "blank" | "paste";
  hasClip: boolean;
  commentCount: number;
  onInk: () => void;
  onComment: () => void;
  onPaste: () => void;
  onCancel: () => void;
};

// Barra flutuante do visitante (vidro fosco, cantos bem arredondados): escrever à mão, comentar e colar comentário.
export default function VisitorDock({ placing, hasClip, commentCount, onInk, onComment, onPaste, onCancel }: Props) {
  return (
    <div className="vdock-wrap">
      <div className="vdock" role="toolbar" aria-label="Suas anotações (ficam só neste aparelho)">
        {placing ? (
          <>
            <span className="vdock-hint">{placing === "paste" ? "Toque na página para colar o comentário" : "Toque na página onde quer comentar"}</span>
            <button type="button" className="vdock-btn vdock-icon" onClick={onCancel} aria-label="Cancelar">
              <X size={18} />
            </button>
          </>
        ) : (
          <>
            <button type="button" className="vdock-btn" onClick={onInk} title="Escrever ou desenhar por cima da página">
              <PenLine size={19} />
              <span>Escrever</span>
            </button>
            <span className="vdock-div" aria-hidden="true" />
            <button type="button" className="vdock-btn" onClick={onComment} title="Adicionar um comentário na página">
              <MessageSquare size={19} />
              <span>Comentar</span>
              {commentCount > 0 && <i className="vdock-badge">{commentCount}</i>}
            </button>
            {hasClip && (
              <button type="button" className="vdock-btn" onClick={onPaste} title="Colar o comentário copiado">
                <Clipboard size={19} />
                <span>Colar</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
