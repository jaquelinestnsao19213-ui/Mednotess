"use client";

import { Clipboard, Copy, Download, MessageSquare, PenLine, X } from "lucide-react";
import "@/app/shared-annotate.css";

type Props = {
  placing: null | "blank" | "paste";
  hasClip: boolean;
  commentCount: number;
  toast: string | null;
  onInk: () => void;
  onComment: () => void;
  onPaste: () => void;
  onCancel: () => void;
  onCopyAll: () => void;
  onPdf: () => void;
};

// Barra flutuante do visitante (vidro fosco, cantos bem arredondados): escrever à mão, comentar, colar comentário,
// copiar todos os comentários e baixar a página em PDF com a escrita e os comentários.
export default function VisitorDock({ placing, hasClip, commentCount, toast, onInk, onComment, onPaste, onCancel, onCopyAll, onPdf }: Props) {
  return (
    <div className="vdock-wrap">
      {toast && (
        <div className="vdock-toast" role="status">
          {toast}
        </div>
      )}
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
              <button type="button" className="vdock-btn vdock-sec" onClick={onPaste} title="Colar o comentário copiado" aria-label="Colar comentário">
                <Clipboard size={19} />
                <span>Colar</span>
              </button>
            )}
            <span className="vdock-div" aria-hidden="true" />
            {commentCount > 0 && (
              <button type="button" className="vdock-btn vdock-sec" onClick={onCopyAll} title="Copiar todos os comentários" aria-label="Copiar todos os comentários">
                <Copy size={19} />
                <span>Copiar</span>
              </button>
            )}
            <button type="button" className="vdock-btn vdock-sec" onClick={onPdf} title="Baixar em PDF com a sua escrita e os seus comentários" aria-label="Baixar PDF">
              <Download size={19} />
              <span>PDF</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
