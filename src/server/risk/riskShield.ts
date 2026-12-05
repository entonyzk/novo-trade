import type { RiskValidationRequest, RiskValidationResult } from '../../shared/types.js';

export function evaluateRiskShield(req: RiskValidationRequest): RiskValidationResult {
  const reasons: string[] = [];
  const cfg = req.riskConfig;

  if (cfg.killSwitchActive) {
    reasons.push('Kill Switch ativo: todas as novas entradas estão bloqueadas.');
  }
  if (!req.connectionHealthy) {
    reasons.push('Conexão com provedor de dados comprometida.');
  }
  if (!req.dataIsFresh) {
    reasons.push('Dados de mercado desatualizados ou incompletos.');
  }
  if (req.currentDailyLossPct >= cfg.maxDailyLossPct) {
    reasons.push(`Limite de perda diária atingido (${req.currentDailyLossPct.toFixed(2)}% >= ${cfg.maxDailyLossPct}%).`);
  }
  if (req.currentWeeklyLossPct >= cfg.maxWeeklyLossPct) {
    reasons.push(`Limite de perda semanal atingido (${req.currentWeeklyLossPct.toFixed(2)}% >= ${cfg.maxWeeklyLossPct}%).`);
  }
  if (req.currentDrawdownPct >= cfg.maxDrawdownPct) {
    reasons.push(`Drawdown máximo ultrapassado (${req.currentDrawdownPct.toFixed(2)}% >= ${cfg.maxDrawdownPct}%).`);
  }
  if (req.dailyTradesCount >= cfg.maxDailyTrades) {
    reasons.push(`Limite máximo de operações diárias atingido (${req.dailyTradesCount}/${cfg.maxDailyTrades}).`);
  }
  if (req.consecutiveLosses >= cfg.maxConsecutiveLosses) {
    reasons.push(`Limite de perdas consecutivas atingido (${req.consecutiveLosses}/${cfg.maxConsecutiveLosses}).`);
  }
  if (req.openPositionsCount >= cfg.maxOpenPositions) {
    reasons.push(`Limite de posições abertas atingido (${req.openPositionsCount}/${cfg.maxOpenPositions}).`);
  }
  if (req.currentExposurePct >= cfg.maxMarketExposurePct) {
    reasons.push(`Exposição de mercado excedida (${req.currentExposurePct.toFixed(1)}% >= ${cfg.maxMarketExposurePct}%).`);
  }
  if (req.spreadBps > 45) {
    reasons.push(`Liquidez inadequada: spread elevado (${req.spreadBps.toFixed(1)} bps > 45 bps).`);
  }

  // Stop Loss validation
  let validStop = true;
  if (!req.stopLoss || req.stopLoss <= 0 || !Number.isFinite(req.stopLoss)) {
    validStop = false;
    reasons.push('Stop Loss obrigatório ausente ou inválido.');
  } else if (req.side === 'LONG' && req.stopLoss >= req.entryPrice) {
    validStop = false;
    reasons.push('Para posição LONG, Stop Loss deve estar estritamente abaixo do preço de entrada.');
  } else if (req.side === 'SHORT' && req.stopLoss <= req.entryPrice) {
    validStop = false;
    reasons.push('Para posição SHORT, Stop Loss deve estar estritamente acima do preço de entrada.');
  }

  if (req.capital <= 0 || req.entryPrice <= 0 || !validStop) {
    return {
      approved: false,
      reasons,
      recommendedQty: 0,
      positionNotional: 0,
      maxLossAmount: 0,
      riskDistancePct: 0,
      effectiveLeverage: 0,
      estimatedCosts: 0,
    };
  }

  const pointValue = req.pointValue && req.pointValue > 0 ? req.pointValue : 1;
  const feesBps = req.feesBps ?? 10;
  const slippageBps = req.slippageBps ?? 5;
  const roundTripCostRate = ((feesBps + slippageBps) * 2) / 10_000;

  const riskBudget = req.capital * (cfg.riskPerTradePct / 100);
  const stopDistPerUnit = Math.abs(req.entryPrice - req.stopLoss!) * pointValue;
  const riskDistancePct = (Math.abs(req.entryPrice - req.stopLoss!) / req.entryPrice) * 100;

  // Include round-trip cost per unit in risk denominator so total worst-case loss stays within riskBudget
  const effectiveRiskPerUnit = stopDistPerUnit + req.entryPrice * pointValue * roundTripCostRate;
  let qty = effectiveRiskPerUnit > 0 ? riskBudget / effectiveRiskPerUnit : 0;

  // Cap by max leverage & remaining market exposure budget
  const remainingExposurePct = Math.max(0, cfg.maxMarketExposurePct - req.currentExposurePct);
  const maxNotionalByLeverage = req.capital * cfg.maxLeverage;
  const maxNotionalByExposure = req.capital * (remainingExposurePct / 100);
  const maxAllowedNotional = Math.min(maxNotionalByLeverage, maxNotionalByExposure);

  let notional = qty * req.entryPrice * pointValue;
  if (notional > maxAllowedNotional) {
    notional = maxAllowedNotional;
    qty = notional / (req.entryPrice * pointValue);
  }

  const effectiveLeverage = req.capital > 0 ? notional / req.capital : 0;
  const estimatedCosts = notional * roundTripCostRate;
  const maxLossAmount = qty * stopDistPerUnit + estimatedCosts;

  if (qty <= 0 || notional <= 0) {
    reasons.push('Dimensionamento resultou em quantidade nula devido aos limites de exposição ou alavancagem.');
  }

  return {
    approved: reasons.length === 0,
    reasons,
    recommendedQty: Number(qty.toFixed(6)),
    positionNotional: Number(notional.toFixed(2)),
    maxLossAmount: Number(maxLossAmount.toFixed(2)),
    riskDistancePct: Number(riskDistancePct.toFixed(3)),
    effectiveLeverage: Number(effectiveLeverage.toFixed(2)),
    estimatedCosts: Number(estimatedCosts.toFixed(2)),
  };
}
