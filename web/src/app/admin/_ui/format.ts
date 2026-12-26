import { formatCAD } from "@/lib/contract";

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", ...options });
  return (iso: string) => formatter.format(new Date(iso));
};
export const date = format({ dateStyle: "medium" });
export const dateTime = format({ dateStyle: "medium", timeStyle: "short" });
export const money = (cents: number | null, unknown = "Not known yet") => (cents === null ? unknown : formatCAD(cents));
export const percent = (bps: number) => `${bps / 100}%`;
export const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

export type Query = Record<string, string | string[] | undefined>;
export const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
export function link(path: string, query: Record<string, string | string[]>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) for (const v of [value].flat()) if (v) params.append(key, v);
  return params.size ? `${path}?${params}` : path;
}
