import assert from 'node:assert/strict';
import { mapRTDBDeviceToSensorDevice } from '../src/services/firebase';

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
console.log('OK: demostración separada de telemetría real y rechazo de mensajes obsoletos.');
