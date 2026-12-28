export const PIPELINE_STAGES = ['yangi', 'jarayonda', 'taklif', 'yopildi', 'sotilmadi'] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export interface PipelineDealLike {
  bosqich: string;
  summa: number;
  valyuta?: string;
}

export interface StageSummary {
  stage: PipelineStage;
  count: number;
  totalsByCurrency: Record<string, number>;
}

/**
 * Pure aggregation helper for amoCRM-style Kanban pipeline columns.
 * Keeps currencies strictly separated so USD and UZS are never falsely summed together.
 */
export function summarizePipeline(deals: PipelineDealLike[]): {
  totalCount: number;
  totalsByCurrency: Record<string, number>;
  stages: StageSummary[];
} {
  const totalCur: Record<string, number> = {};
  const byStage = new Map<string, { count: number; totalsByCurrency: Record<string, number> }>();

  for (const s of PIPELINE_STAGES) {
    byStage.set(s, { count: 0, totalsByCurrency: {} });
  }

  for (const deal of deals) {
    const cur = (deal.valyuta || 'USD').toUpperCase();
    const amount = Number(deal.summa || 0);
    if (Number.isFinite(amount)) {
      totalCur[cur] = (totalCur[cur] || 0) + amount;
    }
    const bucket = byStage.get(deal.bosqich) || byStage.get('yangi')!;
    bucket.count += 1;
    if (Number.isFinite(amount)) {
      bucket.totalsByCurrency[cur] = (bucket.totalsByCurrency[cur] || 0) + amount;
    }
  }

  return {
    totalCount: deals.length,
    totalsByCurrency: totalCur,
    stages: PIPELINE_STAGES.map((stage) => {
      const bucket = byStage.get(stage)!;
      return { stage, count: bucket.count, totalsByCurrency: bucket.totalsByCurrency };
    }),
  };
}

/**
 * Returns the adjacent stage key when moving a card left (-1) or right (+1).
 */
export function adjacentStage(current: string, delta: -1 | 1): PipelineStage | null {
  const idx = PIPELINE_STAGES.indexOf(current as PipelineStage);
  if (idx === -1) return null;
  const next = idx + delta;
  if (next < 0 || next >= PIPELINE_STAGES.length) return null;
  return PIPELINE_STAGES[next];
}
