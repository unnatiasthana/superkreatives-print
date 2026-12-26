import type { Metadata } from "next";
import { Suspense } from "react";
import { AccessContinue } from "@/components/AccessContinue";
import { PageHead } from "@/components/PageHead";

// The address contains a private token: send no referrer from this page and keep it out of search results.
export const metadata: Metadata = {
  title: "Client login",
  description: "Sign in to your private catalogue.",
  referrer: "no-referrer",
  robots: { index: false, follow: false, noarchive: true },
};

export default function AccessPage({ params }: PageProps<"/access/[token]">) {
  return (
    <>
      <PageHead title={<p className="phead-t">Client login</p>} />
      <Suspense fallback={<p className="wait">Loading</p>}><Access params={params} /></Suspense>
    </>
  );
}

async function Access({ params }: Pick<PageProps<"/access/[token]">, "params">) {
  return <AccessContinue token={(await params).token} />;
}
