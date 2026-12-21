export interface GenerationHealth {
  spend24h: string | number;
  failures24h: number;
  alertUsd: number;
}

export function ownerAlerts(health?: GenerationHealth) {
  if (!health) return [];
  const alerts: string[] = [];
  if (Number(health.spend24h) >= health.alertUsd) {
    alerts.push('Estimated generation spend reached $'+health.alertUsd+' in the last 24 hours.');
  }
  if (health.failures24h >= 3) {
    alerts.push(health.failures24h+' generation jobs failed in the last 24 hours.');
  }
  return alerts;
}
