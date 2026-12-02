import assert from 'node:assert/strict';
import { canCloseManualAlarm } from '../src/services/firebase';

for (const kind of ['real', 'simulacro'] as const) {
  const control = { active: true, confirmed: true, ownerUid: 'owner-a', kind, targetId: 'device-test', startedAt: 1 };
  assert.equal(canCloseManualAlarm(control, 'owner-a', false), true);
  assert.equal(canCloseManualAlarm(control, 'unrelated-b', false), false);
  assert.equal(canCloseManualAlarm(control, 'supervisor-c', true), true);
  assert.equal(canCloseManualAlarm(control, '', false), false);
  assert.equal(canCloseManualAlarm({ ...control, active: false }, 'unrelated-b', false), true);
}
console.log('OK: cierre por iniciador y excepción autorizada para emergencia y simulacro.');
