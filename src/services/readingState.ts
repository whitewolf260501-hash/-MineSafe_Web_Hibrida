import type { SensorDevice, DeviceThresholdsConfig } from '../types';
export type ReadingState = 'normal' | 'critico' | 'peligroso' | 'sin_datos';
export type DemoThresholdLevel = 'normal' | 'preventivo' | 'advertencia' | 'critico' | 'sin_datos';

/** Solo clasificación de demostración: no se utiliza para alertas físicas ni registros reales. */
export function demoThresholdLevel(value: number | undefined, config: DeviceThresholdsConfig['pm25'], valid = true): DemoThresholdLevel {
  if (!valid || !config?.activo || !Number.isFinite(value) || value! < 0 || value! > 1000 ||
    ![config.preventivo, config.advertencia, config.critico].every(Number.isFinite) ||
    !(config.preventivo < config.advertencia && config.advertencia < config.critico)) return 'sin_datos';
  return value! >= config.critico ? 'critico' : value! >= config.advertencia ? 'advertencia' :
    value! >= config.preventivo ? 'preventivo' : 'normal';
}

export const demoThresholdLabels: Record<DemoThresholdLevel, string> = {
  normal: 'Óptimo', preventivo: 'Preventivo', advertencia: 'Advertencia', critico: 'Crítico', sin_datos: 'Sin rango',
};

/** Promedio exclusivamente de muestras demo vigentes, fuera de las series de mediciones físicas. */
export function summarizeDemoPM25(devices: SensorDevice[], configForDevice: (id: string) => DeviceThresholdsConfig['pm25']) {
  const reports = devices.filter(d => d.gatewayOnline && d.status !== 'desconectado' &&
    typeof d.demoPM25 === 'number' && Number.isFinite(d.demoPM25) && d.demoPM25 >= 0 && d.demoPM25 <= 1000)
    .map(d => ({ value: d.demoPM25!, config: configForDevice(d.id) }));
  if (!reports.length) return null;
  const levels = reports.map(r => demoThresholdLevel(r.value, r.config));
  const order: DemoThresholdLevel[] = ['critico', 'advertencia', 'preventivo', 'sin_datos', 'normal'];
  const level = order.find(l => levels.includes(l)) ?? 'sin_datos';
  const value = reports.reduce((total, r) => total + r.value, 0) / reports.length;
  const reference = reports.length === 1 && level !== 'sin_datos' ? reports[0].config : undefined;
  return { value, level, count: reports.length, reference };
}
export function readingState(value: number | undefined, config: DeviceThresholdsConfig['mq2'], valid = true): ReadingState {
  if (!valid || !config?.activo || !Number.isFinite(value) || !Number.isFinite(config.preventivo) || !Number.isFinite(config.critico) || config.preventivo >= config.critico) return 'sin_datos';
  return value! >= config.critico ? 'peligroso' : value! >= config.preventivo ? 'critico' : 'normal';
}
export function deviceReadings(device: SensorDevice, config: DeviceThresholdsConfig) {
  const faults = new Set(device.faultFields || []);
  const online = Boolean(device.gatewayOnline) && device.status !== 'desconectado' && device.signalStrength !== 'sin_conexion';
  return ([['MQ-2', 'CO', device.rawCO, config.mq2], ['PM2.5', 'PM2_5', device.rawPM25, config.pm25], ['Temperatura', 'temperatura', device.rawTemp, config.temperatura], ['Humedad', 'humedad', device.rawHum, config.humedad]] as const).map(([name, field, value, cfg]) => ({name, value, state: readingState(value, cfg, online && !faults.has(field) && !(field === 'CO' && value === 4095) && !(field === 'PM2_5' && value === 4095))}));
}
export function aggregateStates(states: ReadingState[]): ReadingState {
  return states.includes('peligroso') ? 'peligroso' : states.includes('critico') ? 'critico' : !states.length || states.includes('sin_datos') ? 'sin_datos' : 'normal';
}
