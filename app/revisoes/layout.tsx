import type { ReactNode } from "react";
import Doubts from "@/components/Doubts";

export default function ReviewLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Doubts />
      {children}
    </>
  );
}
