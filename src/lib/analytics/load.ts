export type Report<T> =
  | { status: "ready"; data: T }
  | { status: "denied" | "offline" | "error"; data: null };

/** Un informe solo existe si el servidor acaba de autorizarlo. */
export async function loadReport<T>(
  url: string,
  {
    get = (...args) => fetch(...args),
    online,
    signal,
  }: {
    get?: (url: string, init?: RequestInit) => Promise<Response>;
    online: boolean;
    signal?: AbortSignal;
  },
): Promise<Report<T>> {
  if (!online) return { status: "offline", data: null };
  try {
    const response = await get(url, { cache: "no-store", signal });
    if ([401, 403, 404].includes(response.status))
      return { status: "denied", data: null };
    if (!response.ok) return { status: "error", data: null };
    return { status: "ready", data: (await response.json()) as T };
  } catch {
    return { status: "error", data: null };
  }
}
