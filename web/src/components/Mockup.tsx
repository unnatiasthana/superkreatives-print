"use client";
import Image from "next/image";
import { useCallback, useState } from "react";
import { ProductGlyph } from "./Icons";

/** A product picture. Shows a line drawing when there is no picture or it fails to load. */
export function Mockup({ category, src, alt, sizes, priority, isPrivate }: {
  category: string; src: string | null; alt: string; sizes: string; priority?: boolean;
  /** Client catalogue images need the visitor's cookie, so they must skip the shared image optimiser. */
  isPrivate?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  // An image can fail before hydration, when no onError handler is attached yet.
  const check = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth === 0 && img.currentSrc) setFailed(src);
  }, [src]);

  if (!src || failed === src)
    return <span className="mock mock-none"><ProductGlyph category={category} /></span>;
  return (
    <span className="mock">
      <Image key={src} ref={check} src={src} alt={alt} width={1200} height={1200} sizes={sizes} unoptimized={isPrivate || src.startsWith("/colour/")}
        preload={priority} onError={() => setFailed(src)} />
    </span>
  );
}
