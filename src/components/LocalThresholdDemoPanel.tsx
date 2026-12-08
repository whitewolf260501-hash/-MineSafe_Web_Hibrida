import React, { useState } from 'react';
import type { AlertThresholdLevel, DeviceThresholdsConfig } from '../types';
import { localThresholdDemo } from '../services/localThresholdDemo';

const labels: Record<AlertThresholdLevel, string> = {
  normal: 'Óptimo', preventivo: 'Preventivo', advertencia: 'Advertencia', critico: 'Crítico',
};
const tones: Record<AlertThresholdLevel, string> = {
  normal: 'bg-emerald-100 text-emerald-900 border-emerald-500',
  preventivo: 'bg-yellow-100 text-yellow-950 border-yellow-500',
  advertencia: 'bg-orange-100 text-orange-950 border-orange-500',
  critico: 'bg-rose-100 text-rose-950 border-rose-500',
};
const metrics = [
  ['temperatura', 'Temperatura'], ['humedad', 'Humedad'], ['mq2', 'Gases MQ-2'], ['pm25', 'PM2.5'],
] as const;

export function LocalThresholdDemoPanel({ config, deviceName }: { config: DeviceThresholdsConfig; deviceName: string }) {
  const [expanded, setExpanded] = useState(false);
  const [level, setLevel] = useState<AlertThresholdLevel | null>(null);
  return (
    <section className="mb-5 rounded-2xl border border-violet-400 bg-slate-900 p-4 text-slate-100" aria-label="Escenario local de prueba de umbrales">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-base text-violet-300">Prueba de niveles · DEMO LOCAL</h2>
          <p className="text-xs text-slate-300 mt-1">Escenarios ficticios con los umbrales actuales de {deviceName}. No son mediciones ni generan alarmas, registros o comandos.</p>
        </div>
        <button type="button" className="rounded-lg border border-violet-400 px-4 py-2 text-sm font-bold text-violet-200" aria-expanded={expanded} onClick={() => { setExpanded(!expanded); setLevel(null); }}>
          {expanded ? 'Cerrar prueba' : 'Abrir prueba de niveles'}
        </button>
      </div>
      {expanded && <div className="mt-4 space-y-3">
        <div className="flex flex-wrap gap-2" aria-label="Elegir nivel de prueba">
          {(Object.keys(labels) as AlertThresholdLevel[]).map(l => <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)} className={`rounded-lg border px-3 py-2 font-semibold text-sm ${tones[l]} ${level === l ? 'ring-2 ring-violet-500 ring-offset-2 ring-offset-slate-900' : ''}`}>{labels[l]}</button>)}
          <button type="button" onClick={() => setLevel(null)} className="rounded-lg border border-slate-400 px-3 py-2 text-sm font-bold text-slate-100">Limpiar</button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3" role="status" aria-live="polite">
          {metrics.map(([key, label]) => {
            const cfg = config[key];
            const sample = level && localThresholdDemo(cfg, level);
            return <div key={key} className="rounded-xl border border-slate-600 bg-slate-800 p-3">
              <div className="font-bold text-slate-100">{label} · DEMO</div>
              <p className="text-xs text-slate-300 mt-1">Prev ≥ {cfg.preventivo} · Adv ≥ {cfg.advertencia} · Crít ≥ {cfg.critico} {cfg.unidad}</p>
              {sample ? <><div className="text-xl font-bold mt-2 text-slate-100">{sample.value.toLocaleString('es-CL', { maximumFractionDigits: 8 })} <span className="text-xs">{cfg.unidad}</span></div><span className={`inline-block rounded-md border px-2 py-1 text-xs font-bold mt-2 ${tones[sample.level]}`}>{labels[sample.level]} · DEMO</span></> : <p className="mt-3 text-xs text-slate-300">{level ? 'Nivel no disponible con esta configuración.' : 'Selecciona un nivel de prueba.'}</p>}
            </div>;
          })}
        </div>
        <p className="text-xs text-slate-300">Valores generados solo en este panel, incluso si superan el rango de la demostración del ESP32. No modifican los umbrales ni las lecturas del dashboard.</p>
      </div>}
    </section>
  );
}
