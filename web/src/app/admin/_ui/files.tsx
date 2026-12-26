"use client";
import { useId, useState } from "react";
import s from "../admin.module.css";

const MAX_BYTES = 8 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp"];

/** A quick check before sending. The server checks the file contents again. */
export function fileProblem(file: File): string | null {
  if (!TYPES.includes(file.type)) return "Use a PNG, JPEG or WebP image.";
  return file.size > MAX_BYTES ? "The image is larger than 8 MB." : null;
}

/** Sends one image to the upload route. Never throws. */
export async function sendImage(file: File, fields: Record<string, string>): Promise<{ ok: boolean; message: string }> {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  body.set("image", file);
  try {
    const response = await fetch("/admin/upload", { method: "POST", body });
    return (await response.json()) as { ok: boolean; message: string };
  } catch {
    return { ok: false, message: "The upload did not finish. Please try again." };
  }
}

export function FilePicker({ label, multiple = true, onFiles }: { label: string; multiple?: boolean; onFiles: (files: File[]) => void }) {
  const id = useId();
  const [over, setOver] = useState(false);
  return (
    <div className={s.drop} data-over={over}
      onDragOver={(event) => { event.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const files = [...event.dataTransfer.files];
        if (files.length) onFiles(multiple ? files : files.slice(0, 1));
      }}>
      <label htmlFor={id}><strong>{label}</strong><span>Drag {multiple ? "files" : "a file"} here, or click to choose. PNG, JPEG or WebP, up to 8 MB{multiple ? " each" : ""}.</span></label>
      <input id={id} type="file" multiple={multiple} accept={TYPES.join(",")} onChange={(event) => {
        const files = [...(event.target.files ?? [])];
        event.target.value = ""; // so the same file can be chosen again
        if (files.length) onFiles(files);
      }} />
    </div>
  );
}
