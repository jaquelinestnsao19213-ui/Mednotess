import type { ReactNode } from "react";
import CiteSources from "@/components/CiteSources";
import RecordVisit from "@/components/RecordVisit";

export default function PageLayout({ children }: { children: ReactNode }) {
  return (
    <CiteSources>
      <RecordVisit />
      {children}
    </CiteSources>
  );
}
