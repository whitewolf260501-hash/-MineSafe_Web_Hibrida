import type { LabSample } from '../services/labLog';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createDiagnosticParser, diagnosticSetCommand, parseUsbTelemetry, usbDemoPm25, usbLevel, usbLevelDetails, usbSummary, usbMetrics, type DiagnosticChannel, type DiagnosticFrame, type UsbReadings, type LiveUsbReadings, type UsbLevel, type UsbThresholds } from '../services/gatewayUsb';
import { demoStatusColors } from '../services/localThresholdDemo';
import { demoThresholdLabels } from '../services/readingState';

type Port = { readable: ReadableStream<Uint8Array> | null; writable: WritableStream<Uint8Array> | null; open(options: { baudRate: number }): Promise<void>; close(): Promise<void> };
type Serial = { requestPort(): Promise<Port> };
type UsbSession = {
  canceled: boolean;
  port?: Port;
  reader?: ReadableStreamDefaultReader<Uint8Array>;
  diagnostic?: DiagnosticFrame;
  commandQueue: Promise<void>;
  lastPageLevel?: string;
  lastPageLevelSentAt?: number;
  gatewayMode?: boolean;
  pending?: { key: DiagnosticChannel; thresholds: UsbThresholds; timer: ReturnType<typeof setTimeout> };
};
const thresholdFields = ['preventive', 'warning', 'critical'] as const;
const metrics = usbMetrics.filter(([key]) => key !== 'pm25');
const initial = { mq2: { preventive: 300, warning: 400, critical: 500 }, pm25: { preventive: 500, warning: 600, critical: 700 }, temperature: { preventive: 40, warning: 45, critical: 49 }, humidity: { preventive: 70, warning: 80, critical: 90 } };

function sendSerialLine(s: UsbSession, line: string): Promise<void> {
  const write = async () => {
    if (s.canceled || !s.port?.writable) throw new Error('Puerto USB no disponible.');
    const writer = s.port.writable.getWriter();
    try { await writer.write(new TextEncoder().encode(`${line}\n`)); }
    finally { writer.releaseLock(); }
  };
  const task = s.commandQueue.then(write, write);
  s.commandQueue = task.catch(() => {});
  return task;
}

function QuickUsbThresholds({ value, min, max, integer, disabled, onSelect }: {
  value: number | null;
  min: number;
  max: number;
  integer?: boolean;
  disabled?: boolean;
  onSelect: (thresholds: UsbThresholds) => void;
}) {
  const levels = ['normal', 'preventivo', 'advertencia', 'critico'] as const;
  const scale = integer ? 1 : 10;
  return <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Umbrales rápidos de prueba">
    {levels.map((level, index) => {
      const start = value === null ? 0 : Math.max(min * scale,
        Math.min(max * scale - 2, Math.floor(value * scale) + 1 - index));
      const preset = { preventive: start / scale, warning: (start + 1) / scale, critical: (start + 2) / scale };
      const available = value !== null && usbLevel(value, preset) === level;
      return <button key={level} type="button" disabled={disabled || !available}
        className="rounded border border-slate-500 px-2 py-1 text-xs disabled:opacity-50"
        onClick={() => onSelect(preset)}>{demoThresholdLabels[level]}</button>;
    })}
  </div>;
}

function UsbDemoPm25Card({ mq2, thresholds, disabledReason, onChange, onPreset }: {
  mq2: number | null;
  thresholds: UsbThresholds;
  disabledReason: string;
  onChange: (field: keyof UsbThresholds, value: number) => void;
  onPreset: (thresholds: UsbThresholds) => void;
}) {
  const demo = usbDemoPm25(mq2);
  const valid = Object.values(thresholds).every(value => Number.isFinite(value) && value >= 0 && value <= 1000)
    && thresholds.preventive < thresholds.warning && thresholds.warning < thresholds.critical;
  const level = usbLevel(valid ? demo : null, thresholds);
  return <div className="rounded-xl border border-amber-500/70 p-3">
    <div className="font-bold">PM2.5 — Partículas</div>
    <div className="text-xl font-bold">{demo === null ? '—' : demo.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} µg/m³</div>
    <div className="rounded px-2 py-1 text-xs font-bold mt-2" style={demoStatusColors[level]}>
      {demoThresholdLabels[level]} · Simulado
    </div>
    <QuickUsbThresholds value={demo} min={0} max={1000} onSelect={onPreset} />
    {thresholdFields.map((field, index) => <label key={field} className="block mt-2 text-xs">
      {['Preventivo', 'Advertencia', 'Crítico'][index]}
      <input type="number" min={0} max={1000} step="any" className="block w-full bg-slate-800 border rounded p-1"
        value={Number.isFinite(thresholds[field]) ? thresholds[field] : ''}
        onChange={event => onChange(field, event.currentTarget.valueAsNumber)} />
    </label>)}
    {!valid && <p className="mt-2 text-xs text-amber-300">Ingresa tres límites entre 0 y 1000 en orden ascendente.</p>}
    <button type="button" disabled className="mt-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50">
      Aplicar al ESP32
    </button>
    <p className="mt-2 text-xs text-slate-300">{disabledReason}</p>
  </div>;
}

export function GatewayPm25Notice({ demo }: { demo?: LiveUsbReadings['gatewayPm25Demo'] }) {
  if (!demo || demo.level === 'normal' || demo.level === 'sin_datos') return null;
  return <div role="status" className="rounded-lg px-3 py-2 text-sm" style={demoStatusColors[demo.level]}>
    <div data-drag-handle tabIndex={0} className="font-bold">
      PM2.5 · {demoThresholdLabels[demo.level]}
    </div>
    <div>{demo.value.toLocaleString('es-CL', { maximumFractionDigits: 1 })} µg/m³ · Partículas calculadas a partir del MQ-2</div>
  </div>;
}

export function GatewayUsbPanel({ criticalPending, criticalDetails, canResolve, setCriticalPending, onLevel, onReading, onLiveReadings }: {
  criticalPending: boolean;
  criticalDetails: readonly string[];
  canResolve: boolean;
  setCriticalPending: (pending: boolean) => void;
  onLevel: (level: UsbLevel | null) => void;
  onLiveReadings: (readings: LiveUsbReadings | null) => void;
  onReading: (sample: LabSample, level: UsbLevel, details: string[]) => void;
}) {
  const serial = (navigator as Navigator & { serial?: Serial }).serial;
  const [expanded, setExpanded] = useState(true);
  const [state, setState] = useState<'idle'|'opening'|'connected'>('idle');
  const [message, setMessage] = useState('');
  const [sample, setSample] = useState<{ data: UsbReadings; time: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [thresholds,setThresholds] = useState(initial);
  const [diagnostic, setDiagnostic] = useState<DiagnosticFrame | null>(null);
  const [thresholdMessage, setThresholdMessage] = useState('');
  const [applying, setApplying] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [physicalMessage, setPhysicalMessage] = useState('');
  const physicalPending = useRef(false);
  const ackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function clearAck() { if (ackTimer.current) clearTimeout(ackTimer.current); ackTimer.current = null; physicalPending.current = false; }
  const audioRef = useRef<AudioContext | null>(null);
  const previousAudibleLevel = useRef<'advertencia' | 'critico' | null>(null);
  const activeTone = useRef<OscillatorNode | null>(null);
  function stopTone() { try { activeTone.current?.stop(); } catch {} activeTone.current = null; }
  function beep() {
    const ctx = audioRef.current;
    if (!ctx || ctx.state !== 'running') return;
    stopTone();
    const oscillator = ctx.createOscillator(), gain = ctx.createGain(), now = ctx.currentTime;
    oscillator.type = 'sine'; oscillator.frequency.value = 660;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.04);
    gain.gain.linearRampToValueAtTime(0, now + 0.45);
    oscillator.connect(gain); gain.connect(ctx.destination);
    activeTone.current = oscillator;
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); if (activeTone.current === oscillator) activeTone.current = null; };
    oscillator.start(now); oscillator.stop(now + 0.46);
  }
  async function toggleSound() {
    if (soundEnabled) { stopTone(); setSoundEnabled(false); return; }
    try { audioRef.current ??= new AudioContext(); await audioRef.current.resume(); previousAudibleLevel.current = null; setSoundEnabled(true); }
    catch { setMessage('No se pudo habilitar el sonido del navegador.'); }
  }
  useEffect(() => () => { stopTone(); void audioRef.current?.close().catch(() => {}); }, []);
  const session = useRef<UsbSession | null>(null);
  function clearThresholdRequest(s: UsbSession) {
    if (s.pending) clearTimeout(s.pending.timer);
    delete s.pending;
    setApplying(false);
  }

  async function applyThresholds(key: DiagnosticChannel) {
    const s = session.current;
    if (!s?.diagnostic?.channels[key] || s.canceled || s.pending || !s.port?.writable) return;
    const selected = thresholds[key];
    const command = diagnosticSetCommand(key, selected);
    if (!command) return;
    const timer = setTimeout(() => {
      clearThresholdRequest(s);
      setThresholdMessage('El ESP32 no confirmó el cambio. Revisa los umbrales que reporta el nodo.');
    }, 3500);
    const request = { key, thresholds: selected, timer };
    s.pending = request;
    setApplying(true);
    setThresholdMessage('Enviando umbrales al ESP32…');
    try {
      await sendSerialLine(s, command);
    } catch {
      if (s.pending !== request) return;
      clearThresholdRequest(s);
      setThresholdMessage('No se pudieron enviar los umbrales por USB.');
    }
  }

  function receiveDiagnostic(s: UsbSession, frame: DiagnosticFrame) {
    s.gatewayMode = false;
    const { mq2, temperature, humidity, pm25 } = frame.channels;
    if (!s.diagnostic) {
      setThresholds(previous => ({
        ...previous, mq2: mq2.thresholds, temperature: temperature.thresholds, humidity: humidity.thresholds,
        pm25: pm25?.thresholds ?? previous.pm25,
      }));
    }
    s.diagnostic = frame;
    setDiagnostic(frame);
    const request = s.pending;
    const applied = request && frame.channels[request.key]?.thresholds;
    if (request && applied && frame.event === 'OK' && (request.key !== 'pm25' || frame.demoPm25Enabled) && thresholdFields.every(field => {
      const expected = request.thresholds[field];
      return Math.abs(applied[field] - expected) <= Math.abs(expected) * 0.000005;
    })) {
      clearThresholdRequest(s);
      setThresholds(previous => ({ ...previous, [request.key]: applied }));
      setThresholdMessage(`El ESP32 confirmó los umbrales. Nivel del nodo al aplicar: ${demoThresholdLabels[frame.level]}.`);
    }
    const time = Date.now();
    setSample({ data: { mq2: mq2.value, temperature: temperature.value, humidity: humidity.value, pm25: null }, time });
    setNow(time);
  }
  function disconnect() { const s = session.current; if (s) { s.canceled = true; void s.reader?.cancel().catch(() => {}); } clearAck(); setSample(null); }
  async function physicalTest() {
    const s = session.current;
    if (!s || s.canceled || s.pending || !s.port?.writable || physicalPending.current) return;
    physicalPending.current = true;
    setPhysicalMessage('Esperando confirmación USB del nodo…');
    ackTimer.current = setTimeout(() => { clearAck(); setPhysicalMessage('Sin confirmación del nodo. Comprueba el firmware actualizado.'); }, 6000);
    try { await sendSerialLine(s, 'MINESAFE_USB_TEST'); }
    catch { clearAck(); setPhysicalMessage('No se pudo enviar la prueba USB.'); }
  }
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => { clearInterval(timer); const s = session.current; if (s) { s.canceled=true; void s.reader?.cancel().catch(() => {}); } }; }, []);
  async function connect() {
    if (!serial || session.current) return;
    const s: UsbSession = { canceled:false, commandQueue: Promise.resolve() }; session.current=s;
    setState('opening'); setMessage(''); setSample(null); setThresholdMessage('');
    try {
      s.port = await serial.requestPort(); if (s.canceled) return;
      await s.port.open({ baudRate:115200 }); if (s.canceled) return;
      if (!s.port.readable) throw new Error('Puerto sin flujo de lectura.');
      s.reader = s.port.readable.getReader(); setState('connected');
      const decoder = new TextDecoder(); let pending = '';
      const parseDiagnostic = createDiagnosticParser();
      while (!s.canceled) {
        const { value, done } = await s.reader.read(); if (done || s.canceled) break;
        pending += decoder.decode(value, { stream:true });
        const lines = pending.split(/\r?\n/); pending = lines.pop() || ''; if (pending.length > 4096) pending = '';
        for (const line of lines) {
          const diagnosticFrame = parseDiagnostic(line);
          if (diagnosticFrame) { receiveDiagnostic(s, diagnosticFrame); continue; }
          const pageLevelReply = /^\[USB NIVEL\] (NORMAL|PREVENTIVO|ADVERTENCIA|CRITICO)$/.exec(line.trim());
          if (pageLevelReply) {
            setPhysicalMessage(`Nivel de página recibido por el ESP32: ${demoThresholdLabels[pageLevelReply[1].toLowerCase() as keyof typeof demoThresholdLabels]}.`);
            continue;
          }
          if (s.pending && line.startsWith('ERROR ')) {
            clearThresholdRequest(s);
            setThresholdMessage(line);
          }
          const testReply = /^\[USB TEST\] (INICIO|OCUPADO|SIN_ALERTA)$/.exec(line.trim());
          if (testReply) {
            if (physicalPending.current) {
              clearAck();
              setPhysicalMessage(testReply[1] === 'INICIO' ? 'El ESP32 confirmó el inicio de la señal.'
                : testReply[1] === 'SIN_ALERTA' ? 'El nodo está en nivel normal.'
                  : 'El nodo está ocupado o en pausa entre pruebas.');
            }
            continue;
          }
          const data = parseUsbTelemetry(line);
          if (data) {
            s.gatewayMode = data.source === 'gateway';
            const time = Date.now();
            setSample({ data, time });
            setNow(time);
          }
        }
      }
    } catch { if (!s.canceled) setMessage('No se pudo leer el puerto. Comprueba el cable y cierra el monitor serie de PlatformIO.'); }
    finally { try { s.reader?.releaseLock(); } catch {} try { await s.port?.close(); } catch {} clearAck();clearThresholdRequest(s);session.current=null;setState('idle');setSample(null);setDiagnostic(null);setThresholdMessage(''); }
  }
  const fresh = state === 'connected' && sample && now-sample.time < 15000;
  const currentData = fresh ? sample.data : null;
  function selectPreset(key: DiagnosticChannel, preset: UsbThresholds) {
    setThresholds(previous => ({ ...previous, [key]: preset }));
    setThresholdMessage('');
  }
  const demoPm25Card = <UsbDemoPm25Card mq2={currentData?.mq2 ?? null} thresholds={thresholds.pm25}
    onPreset={preset => selectPreset('pm25', preset)}
    disabledReason={fresh ? 'Carga la versión nueva de ESP32_Diagnostico_USB para aplicar estos límites al nodo.' : 'Esperando lecturas del dispositivo.'}
    onChange={(field, value) => setThresholds(previous => ({
      ...previous, pm25: { ...previous.pm25, [field]: value },
    }))} />;
  const gatewayPm25Demo = usbDemoPm25(currentData?.source === 'gateway' ? currentData.mq2 : null);
  const gatewayPm25DemoLevel = usbLevel(gatewayPm25Demo, thresholds.pm25);
  const gatewayPm25Card = currentData?.source === 'gateway' ? <div className="rounded-xl border border-cyan-500/70 p-3">
    <div className="font-bold">PM2.5 — Partículas</div>
    <div className="text-xl font-bold">{gatewayPm25Demo?.toLocaleString('es-CL', { maximumFractionDigits: 1 }) ?? '—'} µg/m³</div>
    <div className="rounded px-2 py-1 text-xs font-bold mt-2" style={demoStatusColors[gatewayPm25DemoLevel]}>
      {demoThresholdLabels[gatewayPm25DemoLevel]} · Simulado
    </div>
    <QuickUsbThresholds value={gatewayPm25Demo} min={0} max={4095} onSelect={preset => selectPreset('pm25', preset)} />
    {thresholdFields.map((field, index) => <label key={field} className="block mt-2 text-xs">
      {['Preventivo','Advertencia','Crítico'][index]}
      <input type="number" min={0} max={4095} step="any" className="block w-full bg-slate-800 border rounded p-1"
        value={Number.isFinite(thresholds.pm25[field]) ? thresholds.pm25[field] : ''}
        onChange={event => setThresholds(previous => ({ ...previous, pm25: { ...previous.pm25, [field]: event.currentTarget.valueAsNumber } }))} />
    </label>)}
    <p className="mt-2 text-xs text-slate-300">Simulación calculada a partir del MQ-2 recibido por el gateway.</p>
  </div> : demoPm25Card;
  const summary = useMemo(() => ({
    ...usbSummary(currentData, diagnostic ? {
    ...thresholds,
    mq2: diagnostic.channels.mq2.thresholds,
    temperature: diagnostic.channels.temperature.thresholds,
    humidity: diagnostic.channels.humidity.thresholds,
    } : thresholds, currentData?.source === 'gateway'),
    ...(currentData && diagnostic?.demoPm25Enabled ? { level: diagnostic.level } : {}),
    ...(currentData && diagnostic?.demoPm25Enabled && diagnostic.channels.pm25?.value != null
      ? { pm25Demo: { value: diagnostic.channels.pm25.value,
        level: usbLevel(diagnostic.channels.pm25.value, diagnostic.channels.pm25.thresholds) } } : {}),
    ...(currentData?.source === 'gateway' ? {
      source: currentData.source, nodeId: currentData.nodeId, msgId: currentData.msgId, alarmActive: currentData.alarmActive,
    } : {}),
    simulatedChannels: diagnostic
      ? (Object.keys(diagnostic.channels) as DiagnosticChannel[]).filter(key => diagnostic.channels[key]?.simulated)
      : [],
  }), [currentData, diagnostic, thresholds]);
  const usbLevelNow = fresh ? diagnostic?.level ?? summary.level : null;
  useEffect(() => { onLevel(usbLevelNow); }, [onLevel, usbLevelNow]);
  useEffect(() => {
    onLiveReadings(fresh && sample ? {
      ...summary, receivedAt: sample.time,
      gatewayPm25Demo: gatewayPm25Demo === null ? undefined : { value: gatewayPm25Demo, level: gatewayPm25DemoLevel },
    } : null);
  }, [fresh, onLiveReadings, sample, summary, gatewayPm25Demo, gatewayPm25DemoLevel]);
  useEffect(() => () => onLiveReadings(null), [onLiveReadings]);
  useEffect(() => {
    if (!sample || !fresh || !usbLevelNow || diagnostic?.demoPm25Enabled || summary.simulatedChannels.length) return;
    onReading(sample, usbLevelNow, usbLevelDetails(summary, usbLevelNow));
  }, [sample, fresh, usbLevelNow, diagnostic, summary, onReading]);
  useEffect(() => () => onLevel(null), [onLevel]);
  const audibleLevel = usbLevelNow === 'advertencia' || usbLevelNow === 'critico' ? usbLevelNow : null;
  const localPhysicalLevel = !diagnostic && fresh ? summary.level : null;
  const localPhysicalCommand = localPhysicalLevel === 'preventivo' ? 'PREVENTIVO'
    : localPhysicalLevel === 'advertencia' ? 'ADVERTENCIA'
      : localPhysicalLevel === 'critico' ? 'CRITICO'
        : localPhysicalLevel === 'normal' ? 'NORMAL' : null;
  useEffect(() => {
    const s = session.current;
    if (state !== 'connected' || !fresh || !localPhysicalCommand || !s || s.canceled || s.diagnostic || s.gatewayMode) return;
    const sentAt = Date.now();
    if (s.lastPageLevel === localPhysicalCommand && sentAt - (s.lastPageLevelSentAt ?? 0) < 900) return;
    s.lastPageLevel = localPhysicalCommand;
    s.lastPageLevelSentAt = sentAt;
    void sendSerialLine(s, `MINESAFE_USB_LEVEL ${localPhysicalCommand}`).catch(() => {
      if (!s.canceled) setPhysicalMessage('No se pudo enviar el nivel local al ESP32.');
    });
  }, [state, fresh, localPhysicalCommand, now, diagnostic]);
  useEffect(() => () => { clearAck(); }, []);
  useEffect(() => {
    if (!soundEnabled || !audibleLevel) { previousAudibleLevel.current = null; stopTone(); return; }
    if (previousAudibleLevel.current !== audibleLevel) {
      previousAudibleLevel.current = audibleLevel;
      beep();
    }
  }, [soundEnabled, audibleLevel]);
  useEffect(() => {
    if (usbLevelNow === 'critico') setCriticalPending(true);
  }, [usbLevelNow, setCriticalPending]);
  return <section className="mb-5 rounded-2xl border border-cyan-500 bg-slate-900 p-4 text-slate-100">
    <div className="flex flex-wrap items-center justify-between gap-3"><div>
      <h2 className="font-bold text-cyan-300">Laboratorio local</h2>
      <p className="text-xs text-slate-300" role="status">
        {state === 'connected'
          ? !fresh ? 'Dispositivo conectado · esperando lecturas USB'
          : diagnostic ? `Diagnóstico del nodo · Nivel: ${demoThresholdLabels[diagnostic.level]}`
            : currentData?.source === 'gateway' ? `Gateway USB · Nodo ${currentData.nodeId || 'conectado'} · Msg ${currentData.msgId ?? '—'}`
              : 'Firmware original · Umbrales de visualización'
          : state === 'opening' ? 'Abriendo puerto serie…' : 'Dispositivo desconectado'}
      </p>
    </div><button type="button" className="border rounded-lg px-3 py-2" onClick={() => setExpanded(v=>!v)} aria-expanded={expanded}>{expanded?'Ocultar':'Abrir'}</button></div>
    {usbLevelNow && usbLevelNow !== 'sin_datos' && (
      <div role="status" className="mt-3 rounded-lg px-3 py-2" style={demoStatusColors[usbLevelNow]}>
        <div className="font-bold">Nivel actual · {demoThresholdLabels[usbLevelNow]}</div>
        <div className="text-sm">{usbLevelDetails(summary, usbLevelNow).join(' · ')}</div>
      </div>
    )}
    {gatewayPm25Demo !== null && gatewayPm25DemoLevel !== 'normal' && gatewayPm25DemoLevel !== 'sin_datos' && (
      <div className="mt-3">
        <GatewayPm25Notice demo={{ value: gatewayPm25Demo, level: gatewayPm25DemoLevel }} />
      </div>
    )}
    {criticalPending && <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-700 px-3 py-2 text-white">
      <div>
        <div>Alerta crítica pendiente de resolución</div>
        <div className="mt-1 text-sm font-semibold">
          {criticalDetails.length ? criticalDetails.join(' · ') : 'Lectura de origen no registrada'}
        </div>
      </div>
      <button type="button" className="rounded border border-white px-2 py-1 disabled:opacity-50"
        disabled={!canResolve} onClick={() => setCriticalPending(false)}>Resolver alerta</button>
    </div>}
    {expanded && <div className="mt-4 space-y-3"><div className="flex flex-wrap gap-2 items-center"><button type="button" className="rounded-lg border border-cyan-400 px-3 py-2" disabled={!serial || state !== 'idle'} onClick={()=>void connect()}>Conectar gateway o dispositivo</button><button type="button" disabled={state==='idle'} onClick={disconnect} className="rounded-lg border px-3 py-2">Desconectar</button><span role="status">{state==='connected'?'Dispositivo conectado':state==='opening'?'Conectando…':'Desconectado'} · 115200 baudios</span></div>
    {!serial && <p className="text-sm">Abre MineSafe en Chrome o Edge de escritorio mediante localhost o HTTPS.</p>}{message && <p role="alert">{message}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" aria-pressed={soundEnabled} onClick={() => void toggleSound()} className="rounded-lg border border-cyan-400 px-3 py-2 text-sm">
        {soundEnabled ? 'Silenciar aviso de la página' : 'Habilitar sonido de la página'}
      </button>
      {soundEnabled && <button type="button" onClick={beep} className="rounded-lg border px-3 py-2 text-sm">Probar sonido de la página</button>}
      <span className="text-xs text-slate-300">Tono breve al entrar en advertencia o crítico por USB.</span>
    </div>
    {diagnostic ? <>
      <p className="text-sm">Pulsa <strong>Aplicar al ESP32</strong> para guardar los límites en el nodo. El ESP32 controla el sonido y la matriz según el nivel. Solo para pruebas de banco.</p>
      {fresh && diagnostic.audioError && <p role="alert" className="text-sm text-amber-300">El ESP32 reporta un error de audio I²S.</p>}
      {fresh && <p className="text-xs text-slate-300">
        Matriz ordenada por el nodo: {diagnostic.matrixOutput ? `${diagnostic.matrixOutput.count} ${diagnostic.matrixOutput.unit}` : 'sin reporte'}.
        {' '}Audio reportado: {diagnostic.audioError ? 'error I²S' : diagnostic.audioOutput === 'SILENCIO'
          ? 'en pausa o secuencia terminada' : diagnostic.audioOutput ? 'señal programada' : 'sin reporte'}.
      </p>}
      <button type="button" disabled={!fresh || applying || diagnostic.level === 'normal'}
        onClick={() => void physicalTest()} className="rounded-lg border border-violet-400 px-3 py-2 text-sm disabled:opacity-50">
        Repetir señal en el ESP32
      </button>
      <p role="status" className="text-xs">{physicalMessage}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {([...summary.readings, ...(diagnostic.channels.pm25 ? [{
          key: 'pm25' as const, label: 'PM2.5 — Partículas', unit: 'µg/m³',
          value: fresh ? diagnostic.channels.pm25.value : null,
          level: usbLevel(fresh ? diagnostic.channels.pm25.value : null, diagnostic.channels.pm25.thresholds),
        }] : [])]).map(({ key, label, unit, value, level }) => {
          const channel = diagnostic.channels[key];
          if (!channel) return null;
          const draft = thresholds[key];
          const valid = Boolean(diagnosticSetCommand(key, draft));
          const changed = (key === 'pm25' && !diagnostic.demoPm25Enabled) ||
            thresholdFields.some(field => draft[field] !== channel.thresholds[field]);
          return <div key={key} className="rounded-xl border p-3">
            <div className="font-bold">{label}</div>
            <div className="text-xl font-bold">{value ?? '—'} {unit}</div>
            <div className="rounded px-2 py-1 text-xs font-bold mt-2" style={demoStatusColors[level]}>
              {demoThresholdLabels[level]} · {channel.simulated ? 'Simulado' : 'Real'}
            </div>
            <QuickUsbThresholds value={value} min={0}
              max={key === 'mq2' ? 4095 : key === 'temperature' ? 50 : key === 'pm25' ? 1000 : 100}
              integer={key === 'mq2'} disabled={applying} onSelect={preset => selectPreset(key, preset)} />
            {thresholdFields.map((field, index) => <label key={field} className="block mt-2 text-xs">
              {['Preventivo (amarillo)', 'Advertencia (naranja)', 'Crítico (rojo)'][index]}
              <input type="number" min={0} max={key === 'mq2' ? 4095 : key === 'temperature' ? 50 : key === 'pm25' ? 1000 : 100}
                step={key === 'mq2' ? 1 : 'any'} disabled={applying}
                className="block w-full bg-slate-800 border rounded p-1"
                value={Number.isFinite(draft[field]) ? draft[field] : ''}
                onChange={e => {
                  const value = e.currentTarget.valueAsNumber;
                  setThresholds(previous => ({ ...previous, [key]: { ...previous[key], [field]: value } }));
                  setThresholdMessage('');
                }} />
            </label>)}
            <p className="mt-2 text-xs">En el nodo {thresholdFields.map(field => channel.thresholds[field]).join(' / ')}</p>
            {key === 'pm25' && <p className="text-xs">Señal de prueba {diagnostic.demoPm25Enabled ? 'activa' : 'desactivada'}</p>}
            {!valid && <p className="text-xs text-amber-300">Ingresa tres límites válidos en orden ascendente.</p>}
            <button type="button" disabled={!fresh || !valid || !changed || applying}
              onClick={() => void applyThresholds(key)} className="mt-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50">
              Aplicar al ESP32
            </button>
          </div>;
        })}
        {!diagnostic.channels.pm25 && demoPm25Card}
      </div>
      <p role="status" className="text-xs">{thresholdMessage || (fresh ? 'Lecturas recientes del ESP32.' : 'Esperando una lectura reciente del ESP32.')}</p>
    </> : <>
    {fresh && <p role="status" className="rounded-lg border border-amber-500/70 p-3 text-sm">
      Firmware original detectado. Mientras siga conectada esta página, sus límites controlan la matriz y el parlante para pruebas de laboratorio. Esto no modifica las alarmas reales, los umbrales guardados ni la telemetría del nodo.
    </p>}
    <div className="rounded-lg border border-violet-400 p-3"><div className="font-bold text-sm">Prueba física del nodo · laboratorio</div><p className="text-xs mt-1">Con USB conectado, la matriz y el parlante siguen los niveles locales preventivo, advertencia y crítico; al volver a normal se silencian. No cambia alarmas reales ni telemetría. Mantén el nodo en una mesa de pruebas.</p><div className="flex flex-wrap gap-2 mt-2"><button type="button" disabled={state!=='connected'} onClick={()=>void physicalTest()} className="rounded-lg border px-3 py-2 text-sm">Probar nodo ahora</button></div><p className="text-xs mt-2" role="status">{physicalMessage}</p></div>
    <p className="text-xs text-slate-300">Umbrales de visualización local para MQ-2, temperatura y humedad.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">{metrics.map(([key,label,unit,min,max])=>{const reading=summary.readings.find(item=>item.key===key);const value=reading?.value??null;const level=reading?.level??'sin_datos';const t=thresholds[key];const valid=Object.values(t).every(v=>Number.isFinite(v)&&v>=min&&v<=max);return <div key={key} className="rounded-xl border p-3"><div className="font-bold">{label}</div><div className="text-xl font-bold">{value===null?'—':value} {unit}</div><div className="rounded px-2 py-1 text-xs font-bold mt-2" style={demoStatusColors[level]}>{demoThresholdLabels[level]} · USB local</div><QuickUsbThresholds value={value} min={min} max={max} integer={key === 'mq2'} onSelect={preset => selectPreset(key, preset)} />{(['preventive','warning','critical'] as const).map((field,i)=><label key={field} className="block mt-2 text-xs">{['Preventivo','Advertencia','Crítico'][i]}<input type="number" min={min} max={max} step="any" className="block w-full bg-slate-800 border rounded p-1" value={Number.isFinite(t[field])?t[field]:''} onChange={e=>setThresholds(prev=>({...prev,[key]:{...prev[key],[field]:e.target.value===''?NaN:Number(e.target.value)}}))}/></label>)}{(!valid||!(t.preventive<t.warning&&t.warning<t.critical))&&<p className="text-xs text-amber-300">Revisa el rango y el orden de los límites.</p>}</div>})}{gatewayPm25Card}</div>
    {!fresh && <p className="text-xs text-slate-300">Esperando lecturas del dispositivo.</p>}
    </>}</div>}
  </section>;
}
