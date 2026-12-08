import type { UsbLevel, UsbReadings } from './gatewayUsb';

export type LabLevel = Exclude<UsbLevel, 'normal' | 'sin_datos'>;
export type LabSample = { time: number; data: UsbReadings };
export type LabAlert = {
  id: string;
  level: LabLevel;
  sample: LabSample;
  details: string[];
  documentation?: { text: string; by: string; time: number };
  closed?: { time: number; by: string; note: string };
};
export type LabLog = { samples: LabSample[]; alerts: LabAlert[]; criticalEpisodeResolved?: boolean };
export const emptyLabLog: LabLog = { samples: [], alerts: [] };
const ranks: Partial<Record<UsbLevel, number>> = { preventivo: 1, advertencia: 2, critico: 3 };
const maxSamples = 3600;

export function readLabLog(key: string): LabLog {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Array.isArray(saved?.samples) && Array.isArray(saved?.alerts)) return saved;
  } catch {
    // A browser may block local storage.
  }
  return emptyLabLog;
}

export function resolveLabIncident(
  log: LabLog, id: string | undefined, closed: NonNullable<LabAlert['closed']>, currentLevel: UsbLevel | null,
): LabLog {
  const alert = log.alerts.find(item => item.id === id && !item.closed);
  if (id && !alert) return log;
  return {
    ...log,
    alerts: alert ? log.alerts.map(item => item.id === id ? { ...item, closed } : item) : log.alerts,
    criticalEpisodeResolved: log.criticalEpisodeResolved ||
      (currentLevel === 'critico' && (!alert || alert.level === 'critico')),
  };
}

export function recordLabReading(log: LabLog, sample: LabSample, level: UsbLevel, details: string[]): LabLog {
  const last = log.samples.at(-1);
  const samples = last?.time === sample.time ? log.samples : [...log.samples.slice(1 - maxSamples), sample];
  const pending = log.alerts.find(alert => !alert.closed);
  const rank = ranks[level];
  const pendingRank = pending ? ranks[pending.level]! : 0;
  let alerts = log.alerts;
  const criticalEpisodeResolved = Boolean(log.criticalEpisodeResolved && (level === 'critico' || level === 'sin_datos'));
  if (rank && !criticalEpisodeResolved && (!pending || rank > pendingRank)) {
    const closed = { time: Date.now(), by: 'Sistema', note: 'La lectura escaló a un nivel superior.' };
    alerts = [{ id: crypto.randomUUID(), level: level as LabLevel, sample, details },
      ...log.alerts.map(alert => alert.id === pending?.id ? { ...alert, closed } : alert)];
  } else if (pending && pending.level !== 'critico' && level === 'normal') {
    const closed = { time: Date.now(), by: 'Sistema', note: 'Lectura recuperada a rango óptimo.' };
    alerts = log.alerts.map(alert => alert.id === pending.id ? { ...alert, closed } : alert);
  }
  return samples === log.samples && alerts === log.alerts && criticalEpisodeResolved === Boolean(log.criticalEpisodeResolved)
    ? log : { samples, alerts, criticalEpisodeResolved };
}
