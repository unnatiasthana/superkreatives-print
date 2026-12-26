import "server-only";
import { after } from "next/server";

/**
 * Tells the team about new orders and leads. Nothing is sent yet: no email service has been chosen.
 * To add one, implement Notifier here and return it from fromEnvironment() when its environment variables are set.
 */
export type Notice = { subject: string; text: string };
export interface Notifier {
  send(notice: Notice): Promise<void>;
}

function fromEnvironment(): Notifier | null {
  return null;
}

let notifier = fromEnvironment();

export const areAlertsSetUp = () => notifier !== null;
/** For tests. */
export const setNotifier = (next: Notifier | null) => { notifier = next; };

/** Sends after the visitor has their answer. Never throws, so a failed email cannot affect what was already saved. */
export function notifyTeam(notice: Notice): void {
  const failed = (error: unknown) => console.error("Team alert failed", error);
  try {
    after(async () => { await notifier?.send(notice).catch(failed); });
  } catch (error) {
    failed(error);
  }
}
