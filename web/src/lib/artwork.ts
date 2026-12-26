import "server-only";
import { getDb, transaction } from "./db";
import { removeUnusedImage, type StoredImage } from "./images";
import { cleanLine, cleanText } from "./validate";

/**
 * Generic designs belong to a product and catalogue items belong to a client. Both are ordered lists of
 * drafts and published artwork, so they share this code. Every call names the owner as well as the item.
 */
export type ArtworkOwner = { kind: "design"; productId: number } | { kind: "catalogue"; clientId: number };
/** colour is set when a catalogue design fits one colour only. Generic designs have none. */
export type ArtworkDetails = { productId: number; title: string; note: string; colour: string | null };

// Fixed names only: these strings go into SQL.
const place = (owner: ArtworkOwner) => owner.kind === "design"
  ? { table: "designs", column: "product_id", id: owner.productId }
  : { table: "catalogue_items", column: "client_id", id: owner.clientId };

/** Checks the text for a design. An empty title becomes the product name. */
export function parseArtwork(raw: { productSlug: string; title: string; note: string; colour: string }): ArtworkDetails | string {
  const product = getDb().prepare("SELECT id, name, colours FROM products WHERE slug = ?").get(raw.productSlug);
  if (!product) return "Choose a product.";
  const title = cleanLine(raw.title) || String(product.name);
  const note = cleanText(raw.note);
  const colour = raw.colour || null;
  if (title.length > 160) return "Use 160 characters or fewer for the title.";
  if (note.length > 1000) return "Use 1,000 characters or fewer for the note.";
  if (colour && !(JSON.parse(String(product.colours)) as { name: string }[]).some((c) => c.name === colour)) {
    return "This product does not come in that colour.";
  }
  return { productId: product.id as number, title, note, colour };
}

/** Adds a draft at the end of the list. */
export function addArtwork(owner: ArtworkOwner, d: ArtworkDetails, image: StoredImage): number {
  const { table, column, id } = place(owner);
  const db = getDb();
  const position = db.prepare(`SELECT COALESCE(MAX(position), 0) + 1 AS n FROM ${table} WHERE ${column} = ?`).get(id)!.n;
  const { lastInsertRowid } = owner.kind === "design"
    ? db.prepare("INSERT INTO designs (product_id, title, note, image_file, image_hash, position) VALUES (?,?,?,?,?,?)")
      .run(owner.productId, d.title, d.note, image.file, image.hash, position)
    : db.prepare("INSERT INTO catalogue_items (client_id, product_id, title, note, colour, image_file, image_hash, position) VALUES (?,?,?,?,?,?,?,?)")
      .run(owner.clientId, d.productId, d.title, d.note, d.colour, image.file, image.hash, position);
  return Number(lastInsertRowid);
}

export function updateArtwork(owner: ArtworkOwner, itemId: number, d: ArtworkDetails): boolean {
  const db = getDb();
  const { changes } = owner.kind === "design"
    ? db.prepare("UPDATE designs SET title = ?, note = ? WHERE id = ? AND product_id = ?").run(d.title, d.note, itemId, owner.productId)
    : db.prepare("UPDATE catalogue_items SET product_id = ?, title = ?, note = ?, colour = ? WHERE id = ? AND client_id = ?")
      .run(d.productId, d.title, d.note, d.colour, itemId, owner.clientId);
  return Number(changes) > 0;
}

/** Publishes the drafts that were reviewed, and nothing else. */
export function publishArtwork(owner: ArtworkOwner, itemIds: number[]): number {
  const { table, column, id } = place(owner);
  return Number(getDb().prepare(`UPDATE ${table} SET published = 1
    WHERE ${column} = ? AND published = 0 AND id IN (SELECT value FROM json_each(?))`).run(id, JSON.stringify(itemIds)).changes);
}

export function replaceImage(owner: ArtworkOwner, itemId: number, image: StoredImage): boolean {
  const db = getDb();
  const { table, column, id } = place(owner);
  const old = db.prepare(`SELECT image_file FROM ${table} WHERE id = ? AND ${column} = ?`).get(itemId, id);
  if (!old) return false;
  db.prepare(`UPDATE ${table} SET image_file = ?, image_hash = ? WHERE id = ?`).run(image.file, image.hash, itemId);
  if (old.image_file) removeUnusedImage(String(old.image_file));
  return true;
}

export type ArtworkCommand = "publish" | "unpublish" | "up" | "down" | "delete";
export const isArtworkCommand = (value: string): value is ArtworkCommand =>
  ["publish", "unpublish", "up", "down", "delete"].includes(value);

export function runArtworkCommand(owner: ArtworkOwner, itemId: number, command: ArtworkCommand): boolean {
  const db = getDb();
  const { table, column, id } = place(owner);
  const ids = db.prepare(`SELECT id FROM ${table} WHERE ${column} = ? ORDER BY position, id`).all(id).map((r) => r.id as number);
  const index = ids.indexOf(itemId);
  if (index < 0) return false;
  if (command === "publish" || command === "unpublish") {
    db.prepare(`UPDATE ${table} SET published = ? WHERE id = ?`).run(command === "publish" ? 1 : 0, itemId);
  } else if (command === "delete") {
    const file = db.prepare(`SELECT image_file FROM ${table} WHERE id = ?`).get(itemId)!.image_file;
    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(itemId);
    if (file) removeUnusedImage(String(file));
  } else {
    const other = command === "up" ? index - 1 : index + 1;
    if (other < 0 || other >= ids.length) return true;
    [ids[index], ids[other]] = [ids[other], ids[index]];
    transaction(db, () => {
      const update = db.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`);
      ids.forEach((value, position) => update.run(position, value));
    });
  }
  return true;
}

export function addLogo(clientId: number, title: string, imageFile: string) {
  getDb().prepare("INSERT INTO client_logos (client_id, title, image_file) VALUES (?, ?, ?)")
    .run(clientId, cleanLine(title).slice(0, 120) || "Logo", imageFile);
}

export function deleteLogo(clientId: number, logoId: number): boolean {
  const row = getDb().prepare("DELETE FROM client_logos WHERE id = ? AND client_id = ? RETURNING image_file").get(logoId, clientId);
  if (row) removeUnusedImage(String(row.image_file));
  return Boolean(row);
}
