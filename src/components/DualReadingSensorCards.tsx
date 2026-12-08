import { deviceReadings, aggregateStates, demoThresholdLevel, demoThresholdLabels, type ReadingState } from '../services/readingState';
import { usbDemoPm25, type LiveUsbReadings } from '../services/gatewayUsb';
import { alertEngine } from '../services/alertEngine';
import React from 'react';
import { 
  Flame, 
  Wind, 
  Thermometer, 
  Droplets, 
  AlertTriangle, 
  CheckCircle2, 
  ShieldAlert, 
  Activity,
  Gauge,
  Battery,
  Sun,
  CloudRain,
  TrendingUp,
  Minus,
  Volume2,
  HeartPulse
} from 'lucide-react';
import { SensorDevice, TelemetryVariable } from '../types';

const localMetricKeys = { temp: 'temperature', hum: 'humidity', co: 'mq2' } as const;

interface DualReadingSensorCardsProps {
  liveUsbReadings?: LiveUsbReadings | null;
  device: SensorDevice;
  isSuperAdmin?: boolean;
  quickVariables?: TelemetryVariable[];
  showDiagnosticRow?: boolean;
  showQuickCore?: boolean;
  showBatteryAndAirflow?: boolean;
  showO2AndNoise?: boolean;
}

export const DualReadingSensorCards: React.FC<DualReadingSensorCardsProps> = ({
  device,
  liveUsbReadings,
  isSuperAdmin = false,
  quickVariables = [],
  showDiagnosticRow = true,
  showQuickCore = true,
  showBatteryAndAirflow,
  showO2AndNoise,
}) => {
  const effectiveShowBatteryAirflow = showBatteryAndAirflow ?? isSuperAdmin;
  const effectiveShowO2Noise = showO2AndNoise ?? isSuperAdmin;
  const faultSet = new Set(device?.faultFields || []);
  const coFault = faultSet.has('CO');
  const pmFault = faultSet.has('PM2_5');
  const tempFault = faultSet.has('temperatura');
  const humFault = faultSet.has('humedad');

  const coVal = !coFault
    ? (typeof device?.rawCO === 'number' ? device.rawCO : device.metrics.co)
    : undefined;
  const pmVal = !pmFault
    ? (typeof device?.rawPM25 === 'number' ? device.rawPM25 : device.metrics.polvoPM)
    : undefined;
  const pmFormatted =
    pmVal !== undefined && Number.isFinite(pmVal)
      ? Number.isInteger(pmVal)
        ? pmVal
        : Number(pmVal.toFixed(1))
      : undefined;
  const tempVal = !tempFault
    ? (typeof device?.rawTemp === 'number' ? device.rawTemp : device.metrics.temperatura)
    : undefined;
  const humVal = !humFault
    ? (typeof device?.rawHum === 'number' ? device.rawHum : device.metrics.humedad)
    : undefined;

  const isOnline = Boolean(device?.gatewayOnline);
  const demoPM25 = isOnline && typeof device.demoPM25 === 'number' && Number.isFinite(device.demoPM25)
    ? device.demoPM25 : undefined;

  // Último reporte positivo, únicamente como referencia visual histórica.
  const pmReportTime = device.lastUpdateServer ?? 0;
  const pmValid = isOnline && !pmFault && typeof pmVal === 'number' && Number.isFinite(pmVal) && pmVal >= 0 && pmVal < 4095;
  const [pmLastPositive, setPmLastPositive] = React.useState<{ id: string; time: number; value: number } | null>(null);
  React.useEffect(() => {
    setPmLastPositive(previous => {
      if (pmValid && pmVal! > 0 && pmReportTime > 0 && (!previous || previous.id !== device.id || pmReportTime > previous.time)) {
        return { id: device.id, time: pmReportTime, value: pmVal! };
      }
      return previous?.id === device.id ? previous : null;
    });
  }, [device.id, pmReportTime, pmValid, pmVal]);
  const pmCurrentPositive = pmValid && pmVal! > 0 && pmReportTime > 0;
  const pmDisplay = pmCurrentPositive && (!pmLastPositive || pmLastPositive.id !== device.id || pmReportTime >= pmLastPositive.time)
    ? { id: device.id, time: pmReportTime, value: pmVal! }
    : pmLastPositive?.id === device.id ? pmLastPositive : null;

  const diagnostics = alertEngine.getConfigDiagnostics(device.id);
  const { config } = diagnostics;
  const pmThresholds = config.pm25;
  const demoLevel = demoThresholdLevel(demoPM25, pmThresholds, isOnline);
  const demoStatus = demoThresholdLabels[demoLevel];
  const pmRangeReady = pmCurrentPositive && pmThresholds?.activo &&
    [pmThresholds.preventivo, pmThresholds.advertencia, pmThresholds.critico].every(Number.isFinite) &&
    pmThresholds.preventivo < pmThresholds.advertencia && pmThresholds.advertencia < pmThresholds.critico;
  const pmRange = !pmRangeReady ? null : pmVal! >= pmThresholds.critico ? 'critico' :
    pmVal! >= pmThresholds.advertencia ? 'advertencia' : pmVal! >= pmThresholds.preventivo ? 'preventivo' : 'bajo';
  const pmRangeLabel = pmRange === 'critico' ? 'Crítico (ref.)' : pmRange === 'advertencia' ? 'Advertencia (ref.)' :
    pmRange === 'preventivo' ? 'Preventivo (ref.)' : pmRange === 'bajo' ? 'Bajo umbral (ref.)' : pmCurrentPositive ? 'Sin rango' : 'En espera';
  const readings = deviceReadings(device, config);
  const [gas, dust, temp, hum] = readings;
  const label = (state: ReadingState) => ({normal:'Dentro del rango experimental', critico:'Nivel preventivo / advertencia (prototipo)', peligroso:'Nivel peligroso (prototipo)', sin_datos:'Sin datos válidos o alerta deshabilitada'}[state]);
  const color = (state: ReadingState): 'verde' | 'amarillo' | 'rojo' => state === 'normal' ? 'verde' : state === 'peligroso' ? 'rojo' : 'amarillo';
  const thermalState = aggregateStates([temp.state, hum.state]);
  const coStatusColor = color(gas.state), pmStatusColor = color(dust.state), thermalStatusColor = color(thermalState);
  const compactLabel = (state: ReadingState) => state === 'sin_datos' ? 'Estado no evaluable' : label(state);
  const coFriendlyLabel = compactLabel(gas.state), pmFriendlyLabel = compactLabel(dust.state), thermalFriendlyLabel = compactLabel(thermalState);

  const batteryDisplay = device.batteryReported
    ? `Batería: ${device.batteryPct}%`
    : 'Batería: Sin reporte';

  return (
    <div className="space-y-3 mb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Gauge className="w-4 h-4 text-cyan-400" />
            <span>Monitoreo Atmosférico: Lectura Rápida &amp; Datos Técnicos</span>
          </h3>
          <p className="text-xs text-slate-400">
            Lecturas del prototipo; las demostraciones se identifican como simuladas y no son mediciones de seguridad.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {showQuickCore && <span className="rounded-lg border border-cyan-800 px-2.5 py-1 text-[11px] text-cyan-300">
            Lectura rápida · {liveUsbReadings ? 'Laboratorio local' : 'Firebase'}
          </span>}
          <span className="text-[11px] font-semibold text-cyan-300 bg-cyan-950 px-2.5 py-1 rounded-lg border border-cyan-800">
            {[device.siteName, device.sectorName || 'Sector sin asignar',
              isSuperAdmin ? `${device.name} (${device.id})` : device.name].filter(Boolean).join(' · ')}
          </span>
          {device.isBenchTelemetry && (
            <span className="text-[11px] font-mono text-amber-200 bg-amber-950/70 px-2.5 py-1 rounded-lg border border-amber-700/60">
              Fuente: {device.sourcePath || '/diagnostico/esp32_p087'}
              {device.telemetryOrigin ? ` · ${device.telemetryOrigin}` : ''}
            </span>
          )}
          {effectiveShowBatteryAirflow && (
            <span className="text-[11px] font-mono text-slate-300 bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-700">
              {batteryDisplay}
            </span>
          )}
        </div>
      </div>

      {showDiagnosticRow && (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        
        {/* ==============================================================
            CARD 1: MONÓXIDO DE CARBONO / GASES (MQ-2)
           ============================================================== */}
        <div className={`p-5 rounded-2xl border transition-all duration-300 relative overflow-hidden flex flex-col justify-between ${
          coStatusColor === 'verde'
            ? 'bg-gradient-to-br from-emerald-950/40 to-slate-900 border-emerald-500/40 shadow-lg shadow-emerald-950/20'
            : coStatusColor === 'amarillo'
            ? 'bg-gradient-to-br from-amber-950/40 to-slate-900 border-amber-500/50 shadow-lg shadow-amber-950/20'
            : 'bg-gradient-to-br from-rose-950/70 to-slate-900 border-rose-500/80 shadow-xl shadow-rose-950/40 ring-1 ring-rose-50 animate-pulse'
        }`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                coStatusColor === 'verde' ? 'bg-emerald-900/60 text-emerald-300' :
                coStatusColor === 'amarillo' ? 'bg-amber-900/60 text-amber-300' :
                'bg-rose-900/80 text-rose-200'
              }`}>
                <Flame className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Monóxido / Gases (MQ-2)
              </span>
            </div>

          </div>

          <div className="my-2">
            <div title={label(gas.state)} className={`text-sm font-semibold leading-snug ${
              coStatusColor === 'verde' ? 'text-emerald-300' :
              coStatusColor === 'amarillo' ? 'text-amber-300' :
              'text-rose-200'
            }`}>
              {coFriendlyLabel}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
            <span className="text-[11px]">Dato Técnico:</span>
            <div className="text-right">
              <span className="font-mono font-bold text-white text-sm">
                {coFault || coVal === undefined ? 'Sin lectura válida (null/NaN)' : `Valor ADC: ${coVal}`}
              </span>
              <span className="text-[10px] text-slate-400 block font-mono">
                {coFault || coVal === undefined
                  ? 'Revisar cableado/ADC de MQ-2'
                  : 'Señal bruta 12-bit (0–4095) sin curva ppm'}
              </span>
            </div>
          </div>
        </div>

        {/* ==============================================================
            CARD 2: CALIDAD DE AIRE / POLVO EN SUSPENSIÓN (PM2.5)
           ============================================================== */}
        <div className={`p-5 rounded-2xl border transition-all duration-300 relative overflow-hidden flex flex-col justify-between ${
          pmStatusColor === 'verde'
            ? 'bg-gradient-to-br from-emerald-950/40 to-slate-900 border-emerald-500/40 shadow-lg shadow-emerald-950/20'
            : pmStatusColor === 'amarillo'
            ? 'bg-gradient-to-br from-amber-950/40 to-slate-900 border-amber-500/50 shadow-lg shadow-amber-950/20'
            : 'bg-gradient-to-br from-rose-950/70 to-slate-900 border-rose-500/80 shadow-xl shadow-rose-950/40 ring-1 ring-rose-500 animate-pulse'
        }`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                pmStatusColor === 'verde' ? 'bg-emerald-900/60 text-emerald-300' :
                pmStatusColor === 'amarillo' ? 'bg-amber-900/60 text-amber-300' :
                'bg-rose-900/80 text-rose-200'
              }`}>
                <Wind className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Polvo PM2.5 / Suspensión
              </span>
            </div>

          </div>

          <div className="my-2">
            <div title={label(dust.state)} className={`text-sm font-semibold leading-snug ${
              pmStatusColor === 'verde' ? 'text-emerald-300' :
              pmStatusColor === 'amarillo' ? 'text-amber-300' :
              'text-rose-200'
            }`}>
              {pmFriendlyLabel}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
            <span className="text-[11px]">Dato Técnico:</span>
            <div className="text-right">
              <span className="font-mono font-bold text-white text-sm">
                {pmFault || pmFormatted === undefined ? 'Sin lectura válida (null/NaN)' : `Densidad PM2.5: ${pmFormatted} µg/m³`}
              </span>
              <span className="text-[10px] text-slate-400 block font-mono">
                {pmFault || pmFormatted === undefined
                  ? 'Revisar sensor óptico de polvo OPEN-SMART'
                  : 'Sensor óptico OPEN-SMART (estimación sin calibración oficial)'}
              </span>
            </div>
          </div>
        </div>

        {/* ==============================================================
            CARD 3: CONFORT TÉRMICO (DHT11)
           ============================================================== */}
        <div className={`p-5 rounded-2xl border transition-all duration-300 relative overflow-hidden flex flex-col justify-between ${
          thermalStatusColor === 'verde'
            ? 'bg-gradient-to-br from-emerald-950/40 to-slate-900 border-emerald-500/40 shadow-lg shadow-emerald-950/20'
            : thermalStatusColor === 'amarillo'
            ? 'bg-gradient-to-br from-amber-950/40 to-slate-900 border-amber-500/50 shadow-lg shadow-amber-950/20'
            : 'bg-gradient-to-br from-rose-950/70 to-slate-900 border-rose-500/80 shadow-xl shadow-rose-950/40 ring-1 ring-rose-500'
        }`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                thermalStatusColor === 'verde' ? 'bg-emerald-900/60 text-emerald-300' :
                thermalStatusColor === 'amarillo' ? 'bg-amber-900/60 text-amber-300' :
                'bg-rose-900/80 text-rose-200'
              }`}>
                <Thermometer className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Confort Térmico (DHT11)
              </span>
            </div>

          </div>

          <div className="my-2">
            <div title={label(thermalState)} className={`text-sm font-semibold leading-snug ${
              thermalStatusColor === 'verde' ? 'text-emerald-300' :
              thermalStatusColor === 'amarillo' ? 'text-amber-300' :
              'text-rose-200'
            }`}>
              {!isOnline ? 'Gateway Desconectado (Sin Transmisión)' : thermalFriendlyLabel}
            </div>
            <details className="mt-2 text-xs text-slate-400">
              <summary className="cursor-pointer">Detalles del diagnóstico</summary>
              <div>Umbrales preventivos utilizados: {config.temperatura.preventivo} °C · {config.humedad.preventivo} %</div>
              <div>Origen en memoria: {diagnostics.source}</div>
              <div>Nodo {device.id}: {diagnostics.individualStatus} · Global: {diagnostics.globalStatus}</div>
              <div>Temperatura: {label(temp.state)} · Humedad: {label(hum.state)}</div>
              <div>La lectura de Firebase no confirma por sí sola la aplicación en el ESP32.</div>
            </details>
          </div>

          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
            <span className="text-[11px]">Dato Técnico:</span>
            <div className="text-right">
              <span className="font-mono font-bold text-white text-sm">
                {!isOnline || tempFault ? '--' : tempVal} °C y {!isOnline || humFault ? '--' : humVal} % Humedad
              </span>
              <span className="text-[10px] text-slate-400 block font-mono">
                Sensor Digital DHT11
              </span>
            </div>
          </div>
        </div>

      </div>
      )}

      {/* ==============================================================
          FILA INFERIOR DE TARJETAS DE LECTURA RÁPIDA (Configurable por rol/usuario)
         ============================================================== */}
      {(showQuickCore || effectiveShowBatteryAirflow || effectiveShowO2Noise) && (() => {
        const findVar = (id: string) => quickVariables.find((v) => v.id === id);
        const tempVar = findVar('temp');
        const humVar = findVar('hum');
        const gasVar = findVar('co2');
        const pmVar = findVar('lux');
        const batVar = findVar('kwh');
        const airVar = findVar('air_flow');

        const hasAirFlowSensor =
          isOnline &&
          typeof device.metrics?.flujoAire === 'number' &&
          Number.isFinite(device.metrics.flujoAire) &&
          device.metrics.flujoAire > 0;

        const quickCards = [
          ...(showQuickCore
            ? [
                {
                  id: 'temp',
                  title: 'DHT11 — Temperatura',
                  value: !isOnline || tempFault ? '--' : (tempVar?.value ?? tempVal ?? '--'),
                  unit: '°C',
                  trendLabel: !isOnline ? 'Sin señal' : tempVar?.trend === 'alza critica' ? 'Alza Crítica' : 'Estable',
                  isAlertTrend: isOnline && tempVar?.trend === 'alza critica',
                  statusLabel: !isOnline ? 'Offline' : (tempVar?.statusLabel || 'Estable'),
                  statusTone: !isOnline ? 'desconectado' : (tempVar?.status || 'normal'),
                  icon: <Thermometer className="w-4 h-4 text-cyan-400" />,
                },
                {
                  id: 'hum',
                  title: 'DHT11 — Humedad',
                  value: !isOnline || humFault ? '--' : (humVar?.value ?? humVal ?? '--'),
                  unit: '%',
                  trendLabel: !isOnline ? 'Sin señal' : 'Estable',
                  isAlertTrend: false,
                  statusLabel: !isOnline ? 'Offline' : (humVar?.statusLabel || 'Normal'),
                  statusTone: !isOnline ? 'desconectado' : (humVar?.status || 'normal'),
                  icon: <Droplets className="w-4 h-4 text-cyan-400" />,
                },
                {
                  id: 'co',
                  title: 'MQ-2 — Gas (ADC)',
                  value: !isOnline || coFault ? '--' : (coVal ?? gasVar?.value ?? '--'),
                  unit: 'ADC',
                  trendLabel: !isOnline
                    ? 'Sin señal'
                    : coVal === 4095
                    ? 'Saturación ADC'
                    : device.isBenchTelemetry
                    ? 'Banco (raw)'
                    : (coVal ?? 0) >= 350 || gasVar?.trend === 'alza critica'
                    ? 'Alza Crítica'
                    : 'Estable',
                  isAlertTrend:
                    isOnline &&
                    coVal !== 4095 &&
                    !device.isBenchTelemetry &&
                    ((coVal ?? 0) >= 350 || gasVar?.trend === 'alza critica'),
                  statusLabel: !isOnline
                    ? 'Offline'
                    : coVal === 4095
                    ? 'No válida (SAT)'
                    : device.isBenchTelemetry
                    ? 'Banco (raw)'
                    : gasVar?.statusLabel ||
                      (coStatusColor === 'verde' ? 'Seguro' : coStatusColor === 'amarillo' ? 'Preventivo' : 'Crítico'),
                  statusTone: !isOnline
                    ? 'desconectado'
                    : coVal === 4095
                    ? 'advertencia'
                    : device.isBenchTelemetry
                    ? 'normal'
                    : gasVar?.status ||
                      (coStatusColor === 'rojo' ? 'critico' : coStatusColor === 'amarillo' ? 'advertencia' : 'normal'),
                  icon: <CloudRain className="w-4 h-4 text-cyan-400" />,
                },
                {
                  id: 'pm25',
                  title: demoPM25 !== undefined ? 'PM2.5 · DEMO' : 'PM2.5 — Partículas (estimación)',
                  value: demoPM25 !== undefined ? demoPM25.toFixed(1) : pmDisplay ? pmDisplay.value : '--',
                  unit: demoPM25 !== undefined || pmDisplay ? 'µg/m³' : '',
                  trendLabel: !isOnline
                    ? 'Sin señal'
                    : pmVal === 4095
                    ? 'Saturación ADC'
                    : !pmCurrentPositive
                    ? 'Referencia histórica'
                    : device.isBenchTelemetry
                    ? 'Banco OPEN-SMART'
                    : (pmVal ?? 0) >= 55 || pmVar?.trend === 'alza critica'
                    ? 'Alza Crítica'
                    : 'Estable',
                  isAlertTrend:
                    isOnline &&
                    pmVal !== 4095 &&
                    !device.isBenchTelemetry &&
                    ((pmVal ?? 0) >= 55 || pmVar?.trend === 'alza critica'),
                  statusLabel: demoPM25 !== undefined ? `${demoStatus} (demo)` : !isOnline
                    ? 'Offline'
                    : pmVal === 4095
                    ? 'No válida (SAT)'
                    : device.isBenchTelemetry
                    ? 'Banco (sin cal.)'
                    : pmRangeLabel,
                  statusTone: demoPM25 !== undefined ? (demoLevel === 'sin_datos' ? 'desconectado' : demoLevel) : !isOnline
                    ? 'desconectado'
                    : pmVal === 4095
                    ? 'advertencia'
                    : device.isBenchTelemetry
                    ? 'normal'
                    : pmRange === 'critico' ? 'critico' : 'advertencia',
                  icon: <Sun className="w-4 h-4 text-cyan-400" />,
                },
              ]
            : []),
          ...(effectiveShowBatteryAirflow
            ? [
                {
                  id: 'bat',
                  title: 'BATERÍA DISPOSITIVO IoT',
                  value: isOnline && device.batteryReported ? (batVar?.value ?? device.batteryPct) : '--',
                  unit: isOnline && device.batteryReported ? '%' : '',
                  trendLabel: !isOnline ? 'Sin señal' : !device.batteryReported ? 'Sin sensor' : (device.batteryPct >= 30 ? 'Óptima' : 'Baja'),
                  isAlertTrend: isOnline && Boolean(device.batteryReported) && device.batteryPct < 30,
                  statusLabel: !isOnline ? 'Offline' : !device.batteryReported ? 'Sin reporte' : (batVar?.statusLabel || 'Eficiente'),
                  statusTone: !isOnline || !device.batteryReported ? 'desconectado' : (device.batteryPct < 25 ? 'advertencia' : 'normal'),
                  icon: <Battery className="w-4 h-4 text-cyan-400" />,
                },
                {
                  id: 'air',
                  title: 'FLUJO DE VENTILACIÓN',
                  value: hasAirFlowSensor ? (airVar?.value ?? device.metrics.flujoAire) : '--',
                  unit: hasAirFlowSensor ? 'm/s' : '',
                  trendLabel: !isOnline ? 'Sin señal' : hasAirFlowSensor ? 'Estable' : 'Sin sensor',
                  isAlertTrend: false,
                  statusLabel: !isOnline ? 'Offline' : hasAirFlowSensor ? (airVar?.statusLabel || 'Circulación OK') : 'Sin sensor flujo',
                  statusTone: hasAirFlowSensor ? (airVar?.status || 'normal') : 'desconectado',
                  icon: <Wind className="w-4 h-4 text-cyan-400" />,
                },
              ]
            : []),
        ];

        const visibleCards = quickCards.map(card => {
          if (!liveUsbReadings) return { ...card, local: false };
          if (card.id === 'pm25') {
            const gas = liveUsbReadings.readings.find(reading => reading.key === 'mq2');
            const value = usbDemoPm25(gas?.value ?? null);
            return {
              ...card, local: true, title: 'PM2.5 · Simulado', value: value?.toFixed(1) ?? '--', unit: 'µg/m³',
              trendLabel: value === null ? 'Sin lectura de MQ-2' : 'Calculado a partir del MQ-2',
              isAlertTrend: false, statusLabel: value === null ? 'Sin datos' : 'Simulado',
              statusTone: value === null ? 'desconectado' : 'normal',
            };
          }
          const key = localMetricKeys[card.id as keyof typeof localMetricKeys];
          if (!key) return { ...card, local: false };
          const reading = liveUsbReadings.readings.find(item => item.key === key);
          const level = reading?.level ?? 'sin_datos';
          return {
            ...card, local: true, value: reading?.value ?? '--', isAlertTrend: false,
            trendLabel: reading?.value == null ? 'Sin datos del dispositivo' :
              liveUsbReadings.simulatedChannels?.includes(key) ? 'Simulado · Laboratorio local' : 'Laboratorio local',
            statusLabel: demoThresholdLabels[level], statusTone: level === 'sin_datos' ? 'desconectado' : level,
          };
        });

        const o2Val = isOnline && typeof device.metrics?.o2 === 'number' && device.metrics.o2 > 0 ? device.metrics.o2 : null;
        const noiseVal = isOnline && typeof device.metrics?.ruido === 'number' && device.metrics.ruido > 0 ? device.metrics.ruido : null;

        return (
          <div className="space-y-3 pt-1">
            {quickCards.length > 0 && (
            <div
              className={`grid grid-cols-2 gap-3 ${
                quickCards.length >= 6
                  ? 'sm:grid-cols-3 xl:grid-cols-6'
                  : quickCards.length >= 4
                  ? 'lg:grid-cols-4'
                  : 'sm:grid-cols-2'
              }`}
            >
              {visibleCards.map((card) => (
                <div
                  key={card.id}
                  className="rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-cyan-500/50 transition-all p-4 flex flex-col justify-between shadow-md"
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 leading-tight line-clamp-2">
                      {card.title}
                    </span>
                    <div className="w-7 h-7 rounded-lg bg-cyan-950/70 border border-cyan-800/60 flex items-center justify-center shrink-0">
                      {card.icon}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-black text-white font-mono tabular-nums">
                        {card.value}
                      </span>
                      <span className="text-xs font-semibold text-cyan-300">{card.unit}</span>
                    </div>
                    {!card.local && card.id === 'pm25' && demoPM25 !== undefined ? null : !card.local && card.id === 'pm25' ? (
                      <div className="mt-1 text-[11px] font-semibold text-amber-400" title={pmValid && pmVal === 0 ? 'El reporte actual del firmware es cero; se conserva el último valor positivo.' : 'Estimación experimental del sensor'}>
                        {pmCurrentPositive ? 'Reporte actual' : 'Último positivo · en espera de otro'}
                      </div>
                    ) : (
                    <div
                      className={`mt-1 flex items-center gap-1 text-[11px] font-semibold ${
                        card.isAlertTrend ? 'text-amber-400' : 'text-slate-400'
                      }`}
                    >
                      {card.isAlertTrend ? (
                        <TrendingUp className="w-3 h-3" />
                      ) : (
                        <Minus className="w-3 h-3" />
                      )}
                      <span>{card.trendLabel}</span>
                    </div>
                    )}
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px]">
                    <span className="text-slate-500">{card.local && liveUsbReadings ? `Actualizado: ${new Date(liveUsbReadings.receivedAt).toLocaleTimeString('es-CL')}` : card.id === 'pm25' ? (demoPM25 !== undefined ? 'Escenario de prueba' : pmDisplay ? `Medición: ${new Date(pmDisplay.time).toLocaleString('es-CL')}` : 'Sin valor previo') : `Última act.: ${device.lastPing || 'en vivo'}`}</span>
                    <span
                      className={`font-bold ${
                        card.statusTone === 'critico'
                          ? 'text-rose-400'
                          : card.statusTone === 'advertencia' || card.statusTone === 'preventivo'
                          ? 'text-amber-400'
                          : card.statusTone === 'desconectado'
                          ? 'text-slate-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {card.statusLabel}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            )}

            {/* Extra Environmental Strip: Oxígeno (O2) & Ruido Acústico (dB) */}
            {effectiveShowO2Noise && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-purple-950/20 border border-purple-800/40 px-4 py-2.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <HeartPulse className="w-4 h-4 text-emerald-400" />
                    <span className="font-bold text-slate-200">Oxígeno en Galería (O₂)</span>
                    <span className="text-[10px] font-mono text-purple-300 bg-purple-950/70 px-1.5 py-0.5 rounded border border-purple-800/50">
                      SuperAdmin
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono">
                    <span
                      className={`font-black text-sm ${
                        o2Val === null
                          ? 'text-slate-400'
                          : o2Val < 19.5
                          ? 'text-rose-400'
                          : 'text-emerald-300'
                      }`}
                    >
                      {o2Val === null ? 'N/D' : `${o2Val}%`}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {o2Val === null ? '(Sin sensor instalado)' : '(DS 132 ≥ 19.5%)'}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-purple-950/20 border border-purple-800/40 px-4 py-2.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-amber-400" />
                    <span className="font-bold text-slate-200">Nivel de Ruido Acústico</span>
                    <span className="text-[10px] font-mono text-purple-300 bg-purple-950/70 px-1.5 py-0.5 rounded border border-purple-800/50">
                      SuperAdmin
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono">
                    <span
                      className={`font-black text-sm ${
                        noiseVal === null
                          ? 'text-slate-400'
                          : noiseVal >= 85
                          ? 'text-rose-400'
                          : 'text-amber-300'
                      }`}
                    >
                      {noiseVal === null ? 'N/D' : `${noiseVal} dB`}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {noiseVal === null ? '(Sin sensor instalado)' : '(Límite 8h < 85 dB)'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
