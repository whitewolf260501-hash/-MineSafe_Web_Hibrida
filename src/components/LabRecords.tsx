import { useState } from 'react';
import { demoThresholdLabels } from '../services/readingState';
import { demoStatusColors } from '../services/localThresholdDemo';
import { usbDemoPm25, usbMetrics } from '../services/gatewayUsb';
import type { LabAlert, LabSample } from '../services/labLog';

const date = (time: number) => new Date(time).toLocaleString('es-CL');
const origin = (sample: LabSample) => sample.data.source === 'gateway' ? 'Laboratorio local · Gateway ESP-NOW' : 'Laboratorio local · Nodo directo';
const metricLabel = (label: string, key: string) => key === 'pm25' ? 'PM2.5 — Partículas (estimación)' : label;
const showValue = (value: number | null, unit: string) => value === null ? '—' : `${value.toLocaleString('es-CL')} ${unit}`;

export function LabAlerts({ alerts, audit = false, canResolve = false, onResolve, onDocument }: {
  alerts: LabAlert[];
  audit?: boolean;
  canResolve?: boolean;
  onDocument?: (id: string, text: string) => void;
  onResolve?: (id: string, note: string) => void;
}) {
  const [note, setNote] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const visible = alerts.filter(alert => audit ? !alert.documentation : !alert.closed);
  return <section className="my-4 rounded-xl border border-slate-600 p-4">
    <h3 className="font-bold">{audit ? 'Alertas del laboratorio por documentar' : 'Alertas del laboratorio local'} ({visible.length})</h3>
    {visible.length === 0 && <p className="mt-2 text-sm">Sin alertas {audit ? 'por documentar' : 'pendientes'} del laboratorio.</p>}
    <ul className="mt-2 max-h-96 space-y-3 overflow-auto">
      {visible.map(alert => <li key={alert.id} className="rounded-lg border border-slate-600 p-3 text-sm">
        <span className="rounded px-2 py-1 font-semibold" style={demoStatusColors[alert.level]}>{demoThresholdLabels[alert.level]}</span>
        <p className="mt-2">{date(alert.sample.time)} · {origin(alert.sample)}{alert.sample.data.nodeId && ` · ${alert.sample.data.nodeId}`}</p>
        <p>{alert.details.join(' · ')}</p>
        {alert.documentation && <p className="mt-2">Bitácora: {alert.documentation.text} · {alert.documentation.by} · {date(alert.documentation.time)}</p>}
        {audit && onDocument && <form className="my-2 flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault();
          const text = (drafts[alert.id] ?? alert.documentation?.text ?? '').trim();
          if (text) onDocument(alert.id, text);
        }}>
          <label className="flex-1">Descripción de la alerta
            <textarea className="block w-full rounded border bg-transparent p-2" rows={2} maxLength={2000}
              value={drafts[alert.id] ?? alert.documentation?.text ?? ''}
              onChange={event => setDrafts(previous => ({ ...previous, [alert.id]: event.target.value }))}/>
          </label>
          <button className="rounded border px-2 py-1 disabled:opacity-50" type="submit"
            disabled={!(drafts[alert.id] ?? '').trim() || drafts[alert.id] === alert.documentation?.text}>Guardar en bitácora</button>
        </form>}
        {alert.closed ? <p className="mt-1">Cierre {date(alert.closed.time)} · {alert.closed.by} · {alert.closed.note}</p> :
          <p className="mt-1">Pendiente de resolución</p>}
        {!audit && !alert.closed && onResolve && <form className="mt-2 flex flex-wrap gap-2" onSubmit={event => {
          event.preventDefault();
          if (canResolve && note.trim()) { onResolve(alert.id, note.trim()); setNote(''); }
        }}>
          <input aria-label="Observación de resolución" className="rounded border bg-transparent px-2 py-1" placeholder="Observación de resolución" value={note} onChange={event => setNote(event.target.value)} />
          <button type="submit" className="rounded border px-2 py-1 disabled:opacity-50" disabled={!canResolve || !note.trim()}>Resolver alerta</button>
        </form>}
      </li>)}
    </ul>
  </section>;
}

export function LabMeasurements({ samples }: { samples: LabSample[] }) {
  const points = samples.slice(-120).map(sample => ({
    ...sample, data: { ...sample.data, pm25: usbDemoPm25(sample.data.mq2) },
  }));
  const [inspected, setInspected] = useState<number | null>(null);
  const selected = points.find(point => point.time === inspected) ?? points.at(-1);
  return <section className="my-4 rounded-xl border border-slate-600 p-4">
    <h3 className="font-bold">Gráfico de mediciones del laboratorio local</h3>
    <p className="mt-1 text-sm">{samples.length} muestras guardadas en este navegador · últimas {points.length} en el gráfico</p>
    {selected && <>
      <p className="mt-2 text-sm">{date(selected.time)} · {origin(selected)}</p>
      <div className="my-3 grid gap-3 sm:grid-cols-2">
        {usbMetrics.map(([key, label, unit], index) => {
          const chartLabel = key === 'pm25' ? 'PM2.5 · Simulado' : label;
          const values = points.flatMap(point => point.data[key] === null ? [] : [point.data[key]]);
          const min = Math.min(...values);
          const span = Math.max(1, Math.max(...values) - min);
          const color = ['#fb7185', '#c084fc', '#fbbf24', '#38bdf8'][index];
          const x = (pointIndex: number) => 5 + pointIndex / Math.max(1, points.length - 1) * 290;
          const y = (value: number) => 53 - (value - min) / span * 46;
          const path = points.map((point, i) => {
            const value = point.data[key];
            return value === null ? '' : `${i && points[i - 1].data[key] !== null ? 'L' : 'M'}${x(i)},${y(value)}`;
          }).join(' ');
          return <div key={key} className="rounded border border-slate-600 p-2">
            <p className="text-sm">{chartLabel} · {showValue(selected.data[key], unit)}</p>
            <svg viewBox="0 0 300 60" className="mt-1 w-full" role="img" aria-label={`Gráfico de ${chartLabel}`}>
              <path d={path} stroke={color} fill="none" strokeWidth="2" />
              {selected.data[key] !== null && <circle cx={x(points.indexOf(selected))} cy={y(selected.data[key])} r="3" fill={color} />}
            </svg>
          </div>;
        })}
      </div>
      {points.length > 1 && <input type="range" aria-label="Inspeccionar muestra del gráfico" className="w-full" min={0} max={points.length - 1} value={points.indexOf(selected)}
        onChange={event => setInspected(points[Number(event.target.value)].time)} />}
    </>}
    <h3 className="mt-4 font-bold">Bitácora de mediciones del laboratorio local</h3>
    {samples.length === 0 ? <p className="mt-2 text-sm">Sin mediciones registradas.</p> :
      <div className="mt-2 max-h-96 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead><tr><th className="p-2">Hora y origen</th>{usbMetrics.map(([key, label]) => <th key={key} className="p-2">{metricLabel(label, key)}</th>)}</tr></thead>
          <tbody>{samples.slice().reverse().map(sample => <tr key={sample.time} className="border-t border-slate-600">
            <td className="p-2">{date(sample.time)}<br />{origin(sample)}</td>
            {usbMetrics.map(([key, , unit]) => <td key={key} className="p-2">{showValue(sample.data[key], unit)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}
