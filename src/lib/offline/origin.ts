// Next normaliza 127.0.0.1 a localhost en request.url. El navegador conserva
// el host y el puerto originales. No aceptar sustitutos de X-Forwarded-Host.
export function sameOrigin(request: Request): boolean {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  return request.headers.get("origin") === url.protocol + "//" + host;
}
