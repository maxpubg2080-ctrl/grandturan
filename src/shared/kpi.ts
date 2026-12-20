export interface KpiInput {
  userId: number;
  name: string;
  target: number; // monthly profit target
  bonusPct: number; // % of profit
  profit: number; // sum(brutto - netto) of closed deals in period
  closedDeals: number;
  totalDeals: number;
  aiScores: number[]; // xabarlar.ball values (0..100)
  firstReplyMinutes: number[]; // minutes from inbound to first reply
}

export interface KpiResult {
  userId: number;
  name: string;
  target: number;
  bonusPct: number;
  profit: number;
  targetProgressPct: number;
  closedDeals: number;
  totalDeals: number;
  aiBall: number;
  replyMedianMin: number;
  replyScore: number;
  conversionPct: number;
  finalScore: number;
  suggestedBonus: number;
  rank: number;
}

export function median(values: number[]): number {
  const valid = values.filter((v) => Number.isFinite(v) && v >= 0).sort((a, b) => a - b);
  if (valid.length === 0) return 0;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

export function computeKpiMetrics(input: KpiInput): Omit<KpiResult, 'rank'> {
  const profit = Math.max(0, Number(input.profit) || 0);
  const target = Math.max(0, Number(input.target) || 0);
  const targetProgressPct = target > 0 ? Math.min(100, (profit / target) * 100) : profit > 0 ? 100 : 0;

  const validScores = input.aiScores.filter((s) => Number.isFinite(s) && s >= 0 && s <= 100);
  const aiBall = validScores.length > 0 ? validScores.reduce((a, b) => a + b, 0) / validScores.length : 0;

  const replyMedianMin = median(input.firstReplyMinutes);
  const replyScore =
    input.firstReplyMinutes.length > 0 ? Math.max(0, Math.min(100, 100 - replyMedianMin / 2)) : 0;

  const conversionPct = input.totalDeals > 0 ? Math.min(100, (input.closedDeals / input.totalDeals) * 100) : 0;

  // Formula (§16): 0.50 * targetProgress + 0.20 * aiBall + 0.20 * replyScore + 0.10 * conversion
  const rawScore = 0.5 * targetProgressPct + 0.2 * aiBall + 0.2 * replyScore + 0.1 * conversionPct;
  const finalScore = Math.round(rawScore);

  const bonusPct = Math.max(0, Number(input.bonusPct) || 0);
  const suggestedBonus = Math.round((profit * bonusPct) / 100);

  return {
    userId: input.userId,
    name: input.name,
    target,
    bonusPct,
    profit: Math.round(profit),
    targetProgressPct: Math.round(targetProgressPct),
    closedDeals: input.closedDeals,
    totalDeals: input.totalDeals,
    aiBall: Math.round(aiBall),
    replyMedianMin: Math.round(replyMedianMin * 10) / 10,
    replyScore: Math.round(replyScore),
    conversionPct: Math.round(conversionPct),
    finalScore,
    suggestedBonus,
  };
}

export function rankKpis(inputs: KpiInput[]): KpiResult[] {
  const rows = inputs.map(computeKpiMetrics);
  rows.sort((a, b) => b.finalScore - a.finalScore || b.profit - a.profit);
  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
}
