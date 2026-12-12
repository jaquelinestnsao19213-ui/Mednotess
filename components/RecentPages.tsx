"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchRecentPages, timeAgo, type RecentPage } from "@/lib/recent-pages";
import "./recent-pages.css";

const KIND: Record<string, string> = { notebook: "Caderno", lesson: "Aula", page: "Página" };

export default function RecentPages() {
  const [items, setItems] = useState<RecentPage[] | null>(null);

  useEffect(() => {
    let active = true;
    void fetchRecentPages(6).then((list) => {
      if (active) setItems(list);
    });
    return () => {
      active = false;
    };
  }, []);

  // Nada aberto ainda (ou schema25.sql ainda não executado): não mostra o bloco.
  if (!items?.length) return null;

  return (
    <section className="recent-section" aria-labelledby="recent-title">
      <div className="section-heading compact-heading">
        <div>
          <span className="eyebrow">ESTUDADO RECENTEMENTE</span>
          <h2 id="recent-title">Continue de onde parou</h2>
        </div>
      </div>
      <ul className="recent-list">
        {items.map((item, index) => (
          <li key={item.id}>
            <Link href={`/p/${item.id}`} className={index === 0 ? "recent-card is-latest" : "recent-card"}>
              <span className="recent-icon" aria-hidden="true">{item.icon || (item.type === "notebook" ? "📓" : "📄")}</span>
              <span className="recent-copy">
                <strong>{item.title}</strong>
                <small>{item.parentTitle ? `${item.parentTitle} · ` : ""}{KIND[item.type] ?? "Página"}</small>
              </span>
              <span className="recent-when">{index === 0 ? `Última · ${timeAgo(item.openedAt)}` : timeAgo(item.openedAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
