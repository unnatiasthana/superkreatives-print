"use client";
import { useState } from "react";
import { Mockup } from "./Mockup";

/** The large hero picture. The dots under it dye the garment. */
export function HeroColours({ category, name, src, colours }: {
  category: string; name: string; src: string | null; colours: { name: string; hex: string; src: string }[];
}) {
  const [picked, setPicked] = useState(0);
  const now = colours[picked];
  return (
    <>
      <Mockup category={category} src={now?.src ?? src} priority alt={`Illustration: ${name}${now ? `, ${now.name}` : ""}`} sizes="(max-width: 900px) 60vw, 420px" />
      {colours.length > 1 && (
        <div className="show-c" role="group" aria-label={`Preview a colour of ${name}`}>
          {colours.map((c, i) => (
            <button key={c.name} type="button" title={c.name} aria-pressed={i === picked} onClick={() => setPicked(i)}>
              <i style={{ background: c.hex }} aria-hidden="true" /><span className="sr">{c.name}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
