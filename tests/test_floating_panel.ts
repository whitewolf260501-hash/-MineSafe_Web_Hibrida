import assert from 'node:assert/strict';
import { clampPanelPosition } from '../src/utils/floatingPanel';

assert.deepEqual(clampPanelPosition({ x: 100, y: 100 }, 320, 200, 1200, 900), { x: 100, y: 100 });
assert.deepEqual(clampPanelPosition({ x: -40, y: -20 }, 320, 200, 1200, 900), { x: 8, y: 8 });
assert.deepEqual(clampPanelPosition({ x: 1190, y: 890 }, 320, 200, 1200, 900), { x: 872, y: 692 });
assert.deepEqual(clampPanelPosition({ x: 872, y: 692 }, 320, 400, 375, 700), { x: 47, y: 292 });
console.log('OK: el aviso flotante se mantiene dentro de la ventana al arrastrar o cambiar tamaño.');
