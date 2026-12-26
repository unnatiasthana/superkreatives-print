"use client";
import type { Design } from "@/lib/contract";

/** One button per design. Nothing to switch between means nothing to show. */
export function DesignDots({ designs, value, onChange, subject }: {
  designs: Design[]; value: number | null; onChange: (id: number) => void; subject: string;
}) {
  if (designs.length < 2) return null;
  return (
    <div className="dots" role="group" aria-label={`Preview a design on ${subject}`}>
      {designs.map((d) => (
        <button key={d.id} type="button" aria-pressed={d.id === value} title={d.name} onClick={() => onChange(d.id)}>
          <i aria-hidden="true" />
          <span className="sr">{d.name}</span>
        </button>
      ))}
    </div>
  );
}
