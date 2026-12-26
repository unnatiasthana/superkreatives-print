import { CatalogueCta } from "./CatalogueCta";
import { BOOK_A_CALL } from "./shop-data";

export function ClientsOnly({ what }: { what: string }) {
  return (
    <div className="nf">
      <h2>{what} is for clients</h2>
      <p>If you&rsquo;re already a client, open the private login link we sent you. If not, tell us what you need and we&rsquo;ll plan your catalogue with you.</p>
      <div className="btns"><CatalogueCta>Get your personalised catalogue</CatalogueCta><a className="btn btn-l" href={BOOK_A_CALL}>Book a call</a></div>
    </div>
  );
}
