import type { ReactNode } from "react";
import { ActionForm } from "./action-form";
import { DeleteButton } from "./client-forms";
import { ReplaceImage } from "./uploader";
import { artworkAction, artworkCommandAction, publishAction } from "../actions";
import s from "../admin.module.css";

export type ArtworkEntry = {
  id: number; title: string; note: string; imageUrl: string; published: boolean; subtitle?: string; warning?: string; productSlug: string; edit?: ReactNode;
};

/** Saved designs of one product or one client. `owner` holds the hidden fields that name the list. */
export function ArtworkList({ items, owner, target, hideLabel, noteLabel }: {
  items: ArtworkEntry[]; owner: Record<string, string>; target: "design" | "catalogue"; hideLabel: string; noteLabel: string;
}) {
  return items.map((item, index) => {
    const ids = { ...owner, itemId: String(item.id) };
    const hidden = Object.entries(ids).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);
    return (
      <article key={item.id} className={s.orderLine}>
        <a href={item.imageUrl} target="_blank" className={s.lineThumb} style={{ backgroundImage: `url(${item.imageUrl})` }} aria-label={`Open image, ${item.title}`} />
        <div className={s.stack}>
          <div><h3>{item.title}</h3>{item.subtitle && <small>{item.subtitle}</small>}</div>
          <span><span className={s.badge} data-status={item.published ? "ready" : "not started"}>{item.published ? "Published" : "Draft"}</span></span>
          {item.note && <p className={s.preserve}>{item.note}</p>}
          {item.warning && <p className={s.warning}>{item.warning}</p>}
          <form action={artworkCommandAction} className={s.commands}>
            {hidden}
            {item.published && <button name="command" value="unpublish" className={s.buttonQuiet}>{hideLabel}</button>}
            <button name="command" value="up" className={s.buttonQuiet} disabled={index === 0} aria-label={`Move ${item.title} up`}>↑</button>
            <button name="command" value="down" className={s.buttonQuiet} disabled={index === items.length - 1} aria-label={`Move ${item.title} down`}>↓</button>
            <DeleteButton title={item.title} />
          </form>
          <details>
            <summary>Edit</summary>
            <ActionForm action={artworkAction} submit="Save details" className={s.stack}>
              {hidden}
              {item.edit}
              <label className={s.field}><span>Title</span><input name="title" maxLength={160} defaultValue={item.title} /></label>
              <label className={s.field}><span>{noteLabel}</span><textarea name="note" rows={2} maxLength={1000} defaultValue={item.note} /></label>
            </ActionForm>
            <ReplaceImage fields={{ ...ids, target, productSlug: item.productSlug }} />
          </details>
        </div>
      </article>
    );
  });
}

/** One review step for every draft, with pictures large enough to check. */
export function ReviewDrafts({ items, owner, submit }: { items: ArtworkEntry[]; owner: Record<string, string>; submit: string }) {
  const drafts = items.filter((i) => !i.published);
  if (!drafts.length) return null;
  return (
    <details className={s.review}>
      <summary>Review and publish {drafts.length} {drafts.length === 1 ? "design" : "designs"}</summary>
      <ActionForm action={publishAction} submit={submit}>
          {Object.entries(owner).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
          <div className={s.reviewGrid}>{drafts.map((d) => (
            <figure key={d.id}>
              <input type="hidden" name="itemIds" value={d.id} />
              <span style={{ backgroundImage: `url(${d.imageUrl})` }} role="img" aria-label={d.title} />
              <figcaption><strong>{d.title}</strong>{d.subtitle && <small>{d.subtitle}</small>}{d.note && <small>{d.note}</small>}
                {d.warning && <span className={s.warnText}>{d.warning}</span>}</figcaption>
            </figure>
          ))}</div>
      </ActionForm>
    </details>
  );
}
