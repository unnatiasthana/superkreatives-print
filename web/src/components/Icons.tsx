import type { ReactNode } from "react";

const PATHS = {
  home: <><path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z" /><path d="M10 20.5V15h4v5.5" /></>,
  box: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></>,
  steps: <><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8.5 6H15a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h6.5" /></>,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2.9-1.2 1.8M12 16.6v.01" /></>,
  headset: <><path d="M4.5 14v-2a7.5 7.5 0 0 1 15 0v2" /><rect x="3.5" y="13" width="4" height="6" rx="1.6" /><rect x="16.5" y="13" width="4" height="6" rx="1.6" /><path d="M18.5 19c0 1.5-1.5 2.3-4 2.3" /></>,
  out: <><path d="M14 4.5h5.5V10M19.5 4.5 11 13" /><path d="M18 14v4a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 18V8a1.5 1.5 0 0 1 1.5-1.5h4" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m20 20-5.2-5.2" /></>,
  filter: <path d="M4 5h16l-6.2 7.4V19l-3.6-1.8v-4.8z" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  chevron: <path d="m6 9.5 6 6 6-6" />,
  left: <path d="m14.5 6-6 6 6 6" />,
  right: <path d="m9.5 6 6 6-6 6" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="m5.5 12.5 4.2 4.2 8.8-9.4" />,
  cart: <><path d="M5.5 8.5h13l1 11h-15z" /><path d="M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11" /></>,
  gallery: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M4 15.5 9 11l4 3.5 2.5-2 4.5 4" /><circle cx="14.8" cy="8.6" r="1.4" /></>,
  menu: <path d="M4 8h16M4 16h16" />,
  list: <><rect x="4.5" y="3.5" width="15" height="17" rx="2" /><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" /></>,
  exit: <><path d="M10 4.5H6A1.5 1.5 0 0 0 4.5 6v12A1.5 1.5 0 0 0 6 19.5h4" /><path d="M10 12h10M16 8l4 4-4 4" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg className="ico" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}

const PRODUCT_PATHS: Record<string, ReactNode> = {
  "t-shirts": <path d="M34 22 18 31l6 16 8-3v36h36V44l8 3 6-16-16-9c-3 6-9 9-16 9s-13-3-16-9z" />,
  hoodies: <><path d="M36 24 22 32l-6 40h12l3-22v32h38V50l3 22h12l-6-40-14-8" /><path d="M36 24c0-8 6-12 14-12s14 4 14 12c0 8-6 14-14 14s-14-6-14-14zM40 64h20l4 10H36z" /></>,
  caps: <><path d="M20 60c0-20 13-34 30-34s30 14 30 34c-9-5-19-7-30-7s-21 2-30 7z" /><path d="M20 60c-6 3-9 8-8 13 10-6 23-9 38-9 12 0 22 2 30 5V60M50 26v-5M50 26c-6 8-8 17-8 27M50 26c6 8 8 17 8 27" /></>,
  bags: <><path d="M24 38h52l5 46H19z" /><path d="M38 46V30c0-8 5-14 12-14s12 6 12 14v16" /></>,
  tumblers: <><path d="M32 26h36l-5 60H37zM29 18h42v8H29z" /><path d="M56 18 60 6" /></>,
  bottles: <path d="M42 12h16v10H42zM40 22h20v6c0 5 7 7 7 15v39c0 4-2 6-6 6H39c-4 0-6-2-6-6V43c0-8 7-10 7-15z" />,
  calendars: <><path d="M22 24h56v58H22zM22 40h56" /><path d="M36 16v14M64 16v14M35 53h6M50 53h6M65 53h2M35 67h6M50 67h6" /></>,
  notepads: <><path d="M26 18h48v66H26zM26 30h48" /><path d="M36 44h28M36 55h28M36 66h18" /></>,
  keychains: <><circle cx="50" cy="22" r="11" /><path d="M50 33v9M38 42h24v40c0 3-2 5-5 5H43c-3 0-5-2-5-5z" /></>,
  stickers: <path d="M22 22h56v36L58 78H22zM58 78V58h20" />,
};

export function ProductGlyph({ category }: { category: string }) {
  return (
    <svg className="glyph" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      {PRODUCT_PATHS[category] ?? PRODUCT_PATHS.stickers}
    </svg>
  );
}
