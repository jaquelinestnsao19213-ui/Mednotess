import type { ReactNode } from "react";
import RecordVisit from "@/components/RecordVisit";

export default function PageLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <RecordVisit />
      {children}
    </>
  );
}
