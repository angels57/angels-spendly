// La base permite altas directas con RLS. Validar de nuevo antes de enviar.
export function isPushEndpoint(value: string): boolean {
  if (typeof value !== "string" || !URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return false;
  return (
    url.hostname === "fcm.googleapis.com" ||
    url.hostname === "updates.push.services.mozilla.com" ||
    url.hostname === "web.push.apple.com" ||
    url.hostname.endsWith(".notify.windows.com")
  );
}
