import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel cells starting with
 * =, +, -, @, tab, or carriage return) by prefixing with a single quote.
 */
export function sanitizeSpreadsheetCell<T>(value: T): T | string {
  if (typeof value !== "string") return value;
  const trimmed = value.replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

/**
 * Masks a phone number for browser-side display/history storage (e.g. ******3210).
 */
export function maskPhoneNumber(phone: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 4) return "****";
  return `${"*".repeat(Math.max(digits.length - 4, 4))}${digits.slice(-4)}`;
}
