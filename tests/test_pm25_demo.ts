import assert from 'node:assert/strict';
import { mapRTDBDeviceToSensorDevice } from '../src/services/firebase';
import { demoThresholdLevel } from '../src/services/readingState';
import type { ThresholdVariableConfig } from '../src/types';

const now = Date.now();
const physical = { CO: 30, PM2_5: 0, temperatura: 26.7, humedad: 50,
  msgId: 17, last_update_server: now };
const demo = { ...physical, PM2_5_demo_activo: true, PM2_5_simulado: 20,
  PM2_5_simulado_msgId: 17, PM2_5_simulado_uptime: now };
const map = (data: unknown) => mapRTDBDeviceToSensorDevice('device_38A839E81F84', data, 20, now);

assert.equal(map(demo).demoPM25, 20);
assert.equal(map(demo).rawPM25, 0);
assert.equal(map(demo).metrics.polvoPM, map(physical).metrics.polvoPM);
assert.equal(map(demo).status, map(physical).status);
assert.equal(map({ ...demo, PM2_5_demo_activo: false }).demoPM25, undefined);
assert.equal(map({ ...demo, msgId: 18 }).demoPM25, undefined);
assert.equal(map({ ...demo, last_update_server: now + 1 }).demoPM25, undefined);
assert.equal(map({ ...demo, PM2_5_simulado: 1001 }).demoPM25, undefined);
const cfg: ThresholdVariableConfig = { activo: true, notificaciones: false, preventivo: 30,
  advertencia: 55, critico: 150, unidad: 'µg/m³', minVal: 0, maxVal: 4095, label: 'PM2.5' };
assert.equal(demoThresholdLevel(20, cfg), 'normal');
assert.equal(demoThresholdLevel(20, { ...cfg, preventivo: 10 }), 'preventivo');
assert.equal(demoThresholdLevel(20, { ...cfg, preventivo: 10, advertencia: 15 }), 'advertencia');
assert.equal(demoThresholdLevel(20, { ...cfg, preventivo: 10, advertencia: 15, critico: 20 }), 'critico');
assert.equal(demoThresholdLevel(20, { ...cfg, activo: false }), 'sin_datos');
assert.equal(demoThresholdLevel(20, { ...cfg, critico: 15 }), 'sin_datos');
assert.equal(demoThresholdLevel(20, cfg, false), 'sin_datos');
console.log('OK: demostración separada de telemetría real y rechazo de mensajes obsoletos.');
