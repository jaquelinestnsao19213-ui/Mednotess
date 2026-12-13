import Notebooks from "@/app/cadernos/page";

// Disciplinas e cadernos numa página só.
export default function DisciplinasLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Notebooks />
    </>
  );
}
