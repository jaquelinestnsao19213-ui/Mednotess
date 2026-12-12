"use client";

import { useParams } from "next/navigation";
import { useEffect } from "react";
import { recordPageVisit } from "@/lib/recent-pages";

// Não desenha nada: só registra que a página aberta agora é a última que você estudou.
// Espera um instante para não marcar páginas abertas sem querer, e registra de novo quando você volta para a aba.
export default function RecordVisit() {
  const params = useParams<{ id?: string }>();
  const id = typeof params?.id === "string" ? params.id : null;

  useEffect(() => {
    if (!id) return;
    let timer = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void recordPageVisit(id), 1500);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") schedule();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [id]);

  return null;
}
