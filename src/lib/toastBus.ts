export type AppToastTone = 'success' | 'info' | 'warning' | 'error';

export interface AppToastMessage {
  id: number;
  message: string;
  tone: AppToastTone;
  durationMs: number;
}

type ToastListener = (toast: AppToastMessage) => void;

const listeners = new Set<ToastListener>();
let nextToastId = 1;

export function notifyAppToast(
  message: string,
  tone: AppToastTone = 'success',
  durationMs = 3500
): void {
  const payload: AppToastMessage = {
    id: nextToastId++,
    message,
    tone,
    durationMs,
  };
  listeners.forEach((fn) => fn(payload));
}

export function subscribeAppToasts(listener: ToastListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
