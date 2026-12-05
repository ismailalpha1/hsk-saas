export function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (typeof error === "number" || typeof error === "boolean") return String(error);
  if (!error || typeof error !== "object") return "Unknown error";

  const record = error as Record<string, unknown>;
  const message = typeof record.message === "string" ? record.message : "";
  const code = typeof record.code === "string" || typeof record.code === "number"
    ? `Code: ${record.code}`
    : "";
  const details = typeof record.details === "string" ? `Details: ${record.details}` : "";
  const hint = typeof record.hint === "string" ? `Hint: ${record.hint}` : "";
  return [message, code, details, hint].filter(Boolean).join(" · ") || "Unknown error object";
}
