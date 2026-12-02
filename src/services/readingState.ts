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
