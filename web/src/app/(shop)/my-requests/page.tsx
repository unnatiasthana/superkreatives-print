import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ClientsOnly } from "@/components/ClientsOnly";
import { Mockup } from "@/components/Mockup";
import { PageHead } from "@/components/PageHead";
import { colourLabel } from "@/components/shop-data";
import { NEXT_STEPS, Totals } from "@/components/Totals";
import { listProducts } from "@/lib/catalog";
import { formatCAD, type MyRequest } from "@/lib/contract";
import { colourPicture } from "@/lib/garment-url";
import { getClient, listMyRequests } from "@/lib/session";

export const metadata: Metadata = { title: "My requests", description: "Requests you have sent us.", robots: { index: false } };

const when = new Intl.DateTimeFormat("en-CA", { dateStyle: "long", timeZone: "America/Toronto" });

export default function MyRequestsPage() {
  return (
    <>
      <PageHead title={<h1 className="phead-t">My requests</h1>} />
      <Suspense fallback={<p className="wait">Loading your requests</p>}><Requests /></Suspense>
    </>
  );
}

async function Requests() {
  await connection();
  if (!(await getClient())) return <ClientsOnly what="This page" />;
  const requests = await listMyRequests();
  const products = listProducts();
  const inColour = (l: MyRequest["lines"][number]) => {
    const p = products.find((x) => x.name === l.productName);
    return p ? colourPicture(p.category, p.colours.find((c) => c.name === l.colour)?.hex, { src: l.imageUrl, small: true }) : null;
  };
  if (!requests.length)
    return (
      <div className="nf">
        <h2>No requests yet</h2>
        <p>When you send a request from your cart, it appears here with its reference number.</p>
        <div className="btns"><Link className="btn" href="/products">Browse products</Link></div>
      </div>
    );
  return (
    <div className="reqs">
      <p>{NEXT_STEPS} Prices below are the ones each request was sent with.</p>
      {requests.map((r) => (
        <article className="box req" key={r.reference} aria-labelledby={r.reference}>
          <div className="req-h">
            <h2 id={r.reference}>{r.reference}</h2>
            <p>Sent {when.format(new Date(r.createdAt))}</p>
            <p className="kindtag">{r.status}</p>
          </div>
          <ul className="got">
            {r.lines.map((l, i) => (
              <li key={i}>
                <Mockup category="" src={inColour(l) ?? l.imageUrl} isPrivate alt="" sizes="64px" />
                <div><b>{l.productName}</b><p>{[l.designTitle, l.colour && colourLabel(l.colour), l.summary].filter(Boolean).join(", ")}</p></div>
                <p>{r.quote.lineCents[i] === null || r.quote.lineCents[i] === undefined ? "Priced by our team" : formatCAD(r.quote.lineCents[i])}</p>
              </li>
            ))}
          </ul>
          <dl className="sum"><Totals quote={r.quote} /></dl>
        </article>
      ))}
    </div>
  );
}
