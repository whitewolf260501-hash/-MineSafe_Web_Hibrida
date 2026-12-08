import type { AlertThresholdLevel, ThresholdVariableConfig } from '../types';
import type { DemoThresholdLevel } from './readingState';

export const demoStatusColors: Record<DemoThresholdLevel, { backgroundColor: string; color: string }> = {
  normal: { backgroundColor: '#00863D', color: '#FFFFFF' },
  preventivo: { backgroundColor: '#F5D900', color: '#161616' },
  advertencia: { backgroundColor: '#E8790C', color: '#161616' },
  critico: { backgroundColor: '#CE0000', color: '#FFFFFF' },
  sin_datos: { backgroundColor: '#475569', color: '#FFFFFF' },
};

export function highestDemoLevel(levels: DemoThresholdLevel[]): DemoThresholdLevel {
  const order: DemoThresholdLevel[] = ['critico', 'advertencia', 'preventivo', 'sin_datos', 'normal'];
  return order.find(level => levels.includes(level)) ?? 'sin_datos';
}

/** Pure, browser-only classification of synthetic examples; never telemetry or actuator commands. */
export function localThresholdDemo(config: ThresholdVariableConfig, requested: AlertThresholdLevel) {
  const { preventivo, advertencia, critico, minVal, maxVal } = config;
  if (!config.activo || ![preventivo, advertencia, critico, minVal, maxVal].every(Number.isFinite) ||
      !(minVal <= preventivo && preventivo < advertencia && advertencia < critico && critico <= maxVal)) {
    return null;
  }
  if (requested === 'normal' && minVal === preventivo) return null;
  const value = requested === 'normal' ? minVal + (preventivo - minVal) / 2
    : requested === 'preventivo' ? preventivo : requested === 'advertencia' ? advertencia : critico;
  const level: AlertThresholdLevel = value >= critico ? 'critico' : value >= advertencia ? 'advertencia'
    : value >= preventivo ? 'preventivo' : 'normal';
  return { value, level };
}
