/** Product types with a picture we can recolour. See scripts/garments for how the maps are made. */
export const GARMENTS = ["t-shirts", "hoodies", "caps"] as const;

/** The picture of a garment in one colour, or null when we have no recolourable picture of it.
 *  `src` is the design picture to recolour; leave it out for the garment with nothing printed on it. */
export function colourPicture(category: string, hex: string | undefined, { src, small }: { src?: string | null; small?: boolean }) {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex) || !(GARMENTS as readonly string[]).includes(category)) return null;
  if (src !== undefined && src !== `/designs/${category}/b.webp`) return null;
  return `/colour/${category}/${hex.slice(1).toLowerCase()}${src === undefined ? "-plain" : ""}${small ? "-s" : ""}.webp`;
}
