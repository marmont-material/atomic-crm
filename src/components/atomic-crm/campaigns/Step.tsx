import type { ReactNode } from "react";

interface StepProps {
  number: number;
  title: string;
  hint?: string;
  children: ReactNode;
}

export const Step = ({ number, title, hint, children }: StepProps) => (
  <section className="space-y-3 rounded-xl border p-4">
    <div>
      <div className="text-xs text-muted-foreground">Step {number}</div>
      <h2 className="text-lg font-semibold">{title}</h2>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
    {children}
  </section>
);
