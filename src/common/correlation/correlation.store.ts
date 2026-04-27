import { AsyncLocalStorage } from 'async_hooks';

export interface RequestContext {
  correlationId: string;
  userId?: string;
}

export const requestContextStore = new AsyncLocalStorage<RequestContext>();

export function getCorrelationId(): string | undefined {
  return requestContextStore.getStore()?.correlationId;
}

export function getRequestContext(): RequestContext | undefined {
  return requestContextStore.getStore();
}
