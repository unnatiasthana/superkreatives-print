"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { PublicProduct } from "@/lib/contract";
import { BrandCard } from "./BrandCard";
import { FilterSections, matches, type FilterState, type ListKey } from "./Filters";
import { Icon } from "./Icons";
import { LeadButton } from "./LeadButton";
import { ProductCard } from "./ProductCard";
import { offeredCategories } from "./shop-data";

const PER_PAGE = [8, 12, 24];
const DEFAULT_PER = 24;
const TABS = [["", "All"], ["priced", "Priced"], ["quote", "Quote"]] as const;

const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);
const num = (v: string | null) => (v !== null && v !== "" && Number(v) >= 0 ? Number(v) : null);

export function ProductBrowser({ products, isClient, own }: {
  products: PublicProduct[]; isClient: boolean; /** Product slug to the client's own design. */ own: Record<string, number>;
}) {
  const params = useSearchParams();
  const [aside, setAside] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const results = useRef<HTMLHeadingElement>(null);

  const show = params.get("show");
  const state: FilterState = {
    type: list(params.get("type")), brand: list(params.get("brand")), material: list(params.get("material")),
    colour: list(params.get("colour")), min: num(params.get("min")), max: num(params.get("max")),
    show: show === "priced" || show === "quote" ? show : "", q: params.get("q") ?? "",
  };
  const per = PER_PAGE.includes(Number(params.get("per"))) ? Number(params.get("per")) : DEFAULT_PER;

  // The URL is the only filter state. replaceState keeps it shareable without a server round trip.
  const write = (changes: Record<string, string | number | null>) => {
    const next = new URLSearchParams(window.location.search);
    if (!("page" in changes)) next.delete("page");
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, String(v));
    }
    const s = next.toString().replaceAll("%2C", ",");
    window.history.replaceState(null, "", s ? `?${s}` : window.location.pathname);
  };
  const toggle = (key: ListKey, value: string) => {
    const now = list(new URLSearchParams(window.location.search).get(key));
    write({ [key]: (now.includes(value) ? now.filter((v) => v !== value) : [...now, value]).join(",") });
  };
  const clear = () => write({ type: null, brand: null, material: null, colour: null, min: null, max: null, show: null, q: null });

  const found = products.filter((p) => matches(p, state));
  const pages = Math.max(1, Math.ceil(found.length / per));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.get("page"))) || 1));
  const visible = found.slice((page - 1) * per, page * per);
  const active = state.type.length + state.brand.length + state.material.length + state.colour.length
    + (state.min !== null || state.max !== null ? 1 : 0) + (state.show ? 1 : 0);

  const goTo = (n: number) => {
    write({ page: n === 1 ? null : n });
    results.current?.focus();
    results.current?.scrollIntoView({ block: "start" });
  };

  useEffect(() => {
    if (drawer && !dialog.current?.open) dialog.current?.showModal();
  }, [drawer]);
  // The drawer belongs to narrow screens; close it if the window grows.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1100px)");
    const onChange = () => { if (mq.matches) dialog.current?.close(); };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const openFilters = () => {
    if (window.matchMedia("(min-width: 1100px)").matches) setAside(!aside);
    else setDrawer(true);
  };
  const sections = (
    <FilterSections products={products} state={state} toggle={toggle}
      setShow={(v) => write({ show: v })} setPrice={(min, max) => write({ min, max })} />
  );
  const categories = offeredCategories(products);
  const invite = page === 1 && (!isClient || !Object.keys(own).length);
  const total = `${found.length} ${found.length === 1 ? "product" : "products"}`;

  return (
    <div className={aside ? "browse" : "browse browse-wide"}>
      {aside && (
        <aside className="box filters" aria-label="Filters">
          <div className="box-h">
            <h2>Filters</h2>
            {active > 0 && <button className="txt" type="button" onClick={clear}>Clear all</button>}
            <button className="icon-b" type="button" aria-label="Hide filters" onClick={() => setAside(false)}><Icon name="close" size={20} /></button>
          </div>
          {sections}
        </aside>
      )}

      <dialog ref={dialog} className="drawer" aria-label="Filters" onClose={() => setDrawer(false)}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        {drawer && (
          <div className="drawer-in">
            <div className="box-h">
              <h2>Filters</h2>
              {active > 0 && <button className="txt" type="button" onClick={clear}>Clear all</button>}
              <button className="icon-b" type="button" aria-label="Close filters" onClick={() => dialog.current?.close()}><Icon name="close" size={20} /></button>
            </div>
            <div className="drawer-b">{sections}</div>
            <div className="drawer-f">
              <button className="btn" type="button" onClick={() => dialog.current?.close()}>Show {total}</button>
            </div>
          </div>
        )}
      </dialog>

      <section className="box results" aria-labelledby="results-h">
        <div className="tools">
          <div className="seg" role="group" aria-label="Pricing">
            {TABS.map(([v, l]) => (
              <button key={l} type="button" aria-pressed={state.show === v} onClick={() => write({ show: v })}>{l}</button>
            ))}
          </div>
          <SearchBox value={state.q} commit={(q) => write({ q })} />
          <button className="tool" type="button" onClick={openFilters} aria-haspopup="dialog">
            <Icon name="filter" size={18} /> Filter{active > 0 && <b><span className="sr">, active: </span>{active}</b>}
          </button>
          {isClient
            ? <a className="btn btn-s" href="#contact"><Icon name="plus" size={18} /> Request something custom</a>
            : <LeadButton className="btn btn-s" categories={categories}><Icon name="plus" size={18} /> Request something custom</LeadButton>}
        </div>

        <h2 className="sr" id="results-h" ref={results} tabIndex={-1}>Product results</h2>
        <p className="sr" role="status">{total}{pages > 1 ? `, page ${page} of ${pages}` : ""}</p>

        {(invite || visible.length > 0) && (
          <ul className="grid">
            {invite && <BrandCard categories={categories} />}
            {visible.map((p) => <ProductCard key={p.slug} product={p} ownItem={own[p.slug]} families={state.colour} priority={products.indexOf(p) < 4} />)}
          </ul>
        )}
        {!visible.length && (
          <div className="empty">
            <p className="empty-h">Nothing matches those filters</p>
            <p>Clear them to see all {products.length} products.</p>
            <button className="btn btn-s" type="button" onClick={clear}>Clear filters</button>
          </div>
        )}

        <div className="pager">
          <label className="per">Show
            <select value={per} onChange={(e) => write({ per: +e.target.value === DEFAULT_PER ? null : e.target.value })}>
              {PER_PAGE.map((n) => <option key={n}>{n}</option>)}
            </select>
            per page
          </label>
          {pages > 1 && (
            <nav aria-label="Pages">
              <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => goTo(page - 1)}><Icon name="left" size={18} /></button>
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined} onClick={() => goTo(n)}>{n}</button>
              ))}
              <button type="button" aria-label="Next page" disabled={page === pages} onClick={() => goTo(page + 1)}><Icon name="right" size={18} /></button>
            </nav>
          )}
        </div>
      </section>
    </div>
  );
}

function SearchBox({ value, commit }: { value: string; commit: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Follow outside changes (Clear, back button) without overwriting what is being typed.
  if (value !== seen) {
    setSeen(value);
    if (value !== text.trim()) setText(value);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div className="search" role="search">
      <Icon name="search" size={19} />
      <input type="search" aria-label="Search products" placeholder="Search products" value={text}
        onChange={(e) => {
          const v = e.target.value;
          setText(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => commit(v.trim()), 220);
        }} />
    </div>
  );
}
