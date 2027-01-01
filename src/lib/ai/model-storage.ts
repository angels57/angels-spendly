// Cache Storage persiste entre sesiones. Pedir almacenamiento persistente
// reduce el riesgo de desalojo, pero su concesión depende del navegador.
let persistence: Promise<void> | undefined;
export function requestModelStorage() {
  if (!navigator.storage?.persist) return;
  persistence ??= (async () => {
    try {
      const storage = navigator.storage;
      if (storage?.persist && !(await storage.persisted?.()))
        await storage.persist();
    } catch {
      // En modo privado aún puede estar disponible la caché de la sesión.
    }
  })();
}

const pending = new Map<string, Promise<void>>();
export function withModelLock(name: string, task: () => Promise<void>) {
  if (navigator.locks) return navigator.locks.request(name, task);
  const next = (pending.get(name) ?? Promise.resolve())
    .catch(() => {})
    .then(task);
  pending.set(name, next);
  const forget = () => {
    if (pending.get(name) === next) pending.delete(name);
  };
  void next.then(forget, forget);
  return next;
}
