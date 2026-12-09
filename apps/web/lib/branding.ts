export function formatUtagName(text: string) {
  return text.replace(/\bUG\s+UTAG\b/gi, "UTAG UG");
}
