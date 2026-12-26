import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Page not found" };

// Sends unknown URLs to the shop's not-found page, inside the shop layout.
export default function Missing() {
  notFound();
}

// This route only ever answers 404, so there is nothing to prepare for instant navigation.
export const instant = false;
