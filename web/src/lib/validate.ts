import "server-only";

/** One line of text without control characters. */
export const cleanLine = (text: string) => text.replace(/\p{Cc}+/gu, " ").trim();
/** Text that may keep its line breaks. */
export const cleanText = (text: string) => text.replace(/\r\n?/g, "\n").replace(/[^\P{Cc}\n\t]/gu, "").trim();

export const emailError = (email: string) =>
  /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email) ? null : "Enter a valid email address.";

export function phoneError(phone: string) {
  if (!/^\+?[\d\s().-]+(\s*(x|ext\.?)\s*\d+)?$/i.test(phone)) return "Enter a valid phone number.";
  return phone.replace(/\D/g, "").length < 10 ? "Include the area code." : null;
}

export const formatPostalCode = (code: string) => code.toUpperCase().replace(/^(\w{3})[ -]?(\w{3})$/, "$1 $2");
export const postalCodeError = (code: string) =>
  /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] \d[ABCEGHJ-NPRSTV-Z]\d$/.test(code) ? null : "Enter a valid Canadian postal code, for example K1A 0B1.";
