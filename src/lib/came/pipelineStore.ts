/**
 * CAME Pipeline Store — in-process Map for pipeline state
 *
 * Shared between the POST trigger route and GET status polling route.
 * Survives across Next.js hot reloads in dev (module is cached).
 */

export interface PipelineState {
  id: string;
  stage: string;
  skill: string;
  city: string;
  country: string;
  candidates: number;
  actions: Array<{ type: string; humanName: string; success?: boolean }>;
  feasibility: Record<string, unknown> | null;
  events: string[];
  createdAt: string;
}

const store = new Map<string, PipelineState>();

export function getPipeline(id: string): PipelineState | undefined {
  return store.get(id);
}

export function setPipeline(state: PipelineState): void {
  store.set(state.id, state);
}

export function updatePipeline(id: string, updates: Partial<PipelineState>): void {
  const existing = store.get(id);
  if (existing) {
    store.set(id, { ...existing, ...updates });
  }
}
