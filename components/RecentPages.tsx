"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchRecentPages, type RecentPage } from "@/lib/recent-pages";

export default function RecentPages() {
  const [items, setItems] = useState<RecentPage[] | null>(null);

  useEffect(() => {
    let active = true;
    void fetchRecentPages(4).then((list) => {
      if (active) setItems(list);
    });
    return () => {
      active = false;
    };
  }, []);

  // Nada aberto ainda (ou schema25.sql ainda não executado): não mostra o bloco.
  if (!items?.length) return null;

  return (
    <section className="subject-shortcuts" aria-labelledby="recent-title">
      <div className="section-heading compact-heading">
        <div>
          <span className="eyebrow">ESTUDADO RECENTEMENTE</span>
          <h2 id="recent-title">Continue de onde parou</h2>
        </div>
        <Link href="/disciplinas" className="text-link">
          Todos <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="subject-shortcut-list">
        {items.map((item) => (
          <Link key={item.id} href={`/p/${item.id}`} className="subject-shortcut">
            <span className="subject-shortcut-icon" aria-hidden="true">
              {item.icon || (item.type === "notebook" ? "📓" : "📄")}
            </span>
            <span>{item.title}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
