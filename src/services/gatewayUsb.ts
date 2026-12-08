export type UsbReadings = {
  mq2: number;
  pm25: number | null;
  temperature: number | null;
  humidity: number | null;
  source?: 'gateway' | 'node';
  nodeId?: string;
  msgId?: number;
  alarmActive?: boolean;
};
export type UsbThresholds = { preventive: number; warning: number; critical: number };
export type UsbLevel = 'normal' | 'preventivo' | 'advertencia' | 'critico' | 'sin_datos';
export const usbMetrics = [['mq2','MQ-2 — Gas (ADC)','ADC',0,4094],['pm25','PM2.5 · DEMO','µg/m³',0,4095],['temperature','DHT11 — Temperatura','°C',-40,100],['humidity','DHT11 — Humedad','%',0,100]] as const;
export type UsbMetricKey = 'mq2' | 'pm25' | 'temperature' | 'humidity';
export type UsbThresholdMap = Record<UsbMetricKey, UsbThresholds>;
export function usbSummary(data: UsbReadings | null, thresholds: UsbThresholdMap, includePm25 = true) {
  const readings = usbMetrics.filter(([key]) => includePm25 || key !== 'pm25').map(([key,label,unit,min,legacyMax]) => {
    const max = !includePm25 && key === 'mq2' ? 4095 : legacyMax;
    const raw = data?.[key] ?? null;
    const value = raw !== null && Number.isFinite(raw) && raw >= min && raw <= max ? raw : null;
    const t = thresholds[key];
    const valid = Object.values(t).every(v => Number.isFinite(v) && v>=min && v<=max);
    const displayLabel = data?.source === 'gateway' && key === 'pm25' ? 'PM2.5 estimado' : label;
    return { key,label:displayLabel,unit,value,level:usbLevel(valid ? value : null,t) };
  });
  const order: UsbLevel[] = ['critico','advertencia','preventivo','sin_datos','normal'];
  return {readings,level: order.find(l=>readings.some(r=>r.level===l)) ?? 'sin_datos'};
}
export type UsbSummary = ReturnType<typeof usbSummary> & {
  pm25Demo?: { value: number; level: UsbLevel };
  simulatedChannels?: readonly DiagnosticChannel[];
  source?: UsbReadings['source'];
  nodeId?: string;
  msgId?: number;
  alarmActive?: boolean;
};

export type LiveUsbReadings = UsbSummary & {
  receivedAt: number;
  gatewayPm25Demo?: { value: number; level: UsbLevel };
};

export function usbLevelDetails(summary: UsbSummary | null, level: UsbLevel | null): string[] {
  if (!summary || !level || level === 'sin_datos') return [];
  const details = summary.readings
    .filter(reading => reading.level === level && reading.value !== null)
    .map(reading => {
      const label = summary.simulatedChannels?.includes(reading.key) ? `${reading.label} (simulado)` : reading.label;
      return `${label}: ${reading.value} ${reading.unit}`;
    });
  if (summary.pm25Demo?.level === level) {
    details.push(`PM2.5 — Partículas (simulado): ${summary.pm25Demo.value} µg/m³`);
  }
  return details;
}


export function usbDemoPm25(mq2: number | null): number | null {
  // Relación visual del demo original. El MQ-2 no mide partículas.
  return mq2 === null ? null : Math.min(1000, 5 + 0.5 * mq2);
}

export const diagnosticChannels = { mq2: 'MQ2', temperature: 'TEMP', humidity: 'HUM', pm25: 'PM25' } as const;
export type DiagnosticChannel = keyof typeof diagnosticChannels;
type DiagnosticReading = { value: number | null; simulated: boolean; thresholds: UsbThresholds };
const diagnosticLevels = {
  NORMAL: 'normal', AMARILLA: 'preventivo', NARANJA: 'advertencia', ROJA: 'critico',
} as const;
export type DiagnosticFrame = {
  event: 'LECTURA' | 'OK' | 'CAMBIO_ALERTA';
  level: UsbLevel;
  audioError: boolean;
  demoPm25Enabled: boolean;
  matrixOutput: { unit: 'barras' | 'columnas'; count: number } | null;
  audioOutput: 'PATRON' | 'INTERMITENTE' | 'TONO_PRUEBA' | 'SILENCIO' | null;
  channels: Record<Exclude<DiagnosticChannel, 'pm25'>, DiagnosticReading>
    & { mq2: DiagnosticReading & { value: number }; pm25?: DiagnosticReading };
};

export function diagnosticSetCommand(key: DiagnosticChannel, thresholds: UsbThresholds) {
  const { preventive, warning, critical } = thresholds;
  const max = key === 'mq2' ? 4095 : key === 'temperature' ? 50 : key === 'pm25' ? 1000 : 100;
  if (![preventive, warning, critical].every(value =>
    Number.isFinite(value) && value >= 0 && value <= max && (key !== 'mq2' || Number.isInteger(value))
  ) || !(preventive < warning && warning < critical)) return null;
  return `SET ${diagnosticChannels[key]} ${preventive} ${warning} ${critical}`;
}

export function createDiagnosticParser() {
  let pending: Omit<DiagnosticFrame, 'channels'> & {
    channels: Partial<Record<DiagnosticChannel, DiagnosticReading>>;
  } | null = null;
  return (line: string): DiagnosticFrame | null => {
    const header = /^\[(LECTURA|OK|CAMBIO_ALERTA)\] modo=(?:REAL|MIXTO|SIMULADO) alerta=(NORMAL|AMARILLA|NARANJA|ROJA)(?=\s|$)/.exec(line);
    if (header) {
      const matrix = /\b(barras|columnas)=(\d+)\b/.exec(line);
      const audio = /\baudio=(PATRON|INTERMITENTE|TONO_PRUEBA|SILENCIO)\b/.exec(line);
      pending = {
        event: header[1] as DiagnosticFrame['event'],
        level: diagnosticLevels[header[2] as keyof typeof diagnosticLevels],
        audioError: /\baudio=ERROR_I2S\b/.test(line),
        demoPm25Enabled: /\bpm25=ON\b/.test(line),
        matrixOutput: matrix ? { unit: matrix[1] as 'barras' | 'columnas', count: Number(matrix[2]) } : null,
        audioOutput: audio ? audio[1] as DiagnosticFrame['audioOutput'] : null,
        channels: {},
      };
      return null;
    }
    if (!pending) return null;
    const match = /^(MQ2|TEMP|HUM|PM25) \[(REAL|SIMULADO)\] (?:SIN_DATOS|([^ ]+) (?:ADC|C|%|ug\/m3)) nivel=\w+ umbrales=([^/]+)\/([^/]+)\/(\S+)$/.exec(line.trim());
    if (!match) { pending = null; return null; }
    const [, name, source, raw, yellow, orange, red] = match;
    const key = name === 'MQ2' ? 'mq2' : name === 'TEMP' ? 'temperature' : name === 'PM25' ? 'pm25' : 'humidity';
    const value = raw === undefined ? null : Number(raw);
    const thresholds = { preventive: Number(yellow), warning: Number(orange), critical: Number(red) };
    if ((value !== null && !Number.isFinite(value)) || !diagnosticSetCommand(key, thresholds)) {
      pending = null;
      return null;
    }
    pending.channels[key] = { value, simulated: source === 'SIMULADO', thresholds };
    const { mq2, temperature, humidity, pm25 } = pending.channels;
    if (!mq2 || mq2.value === null || !temperature || !humidity) return null;
    const frame = { ...pending, channels: { mq2: { ...mq2, value: mq2.value }, temperature, humidity, pm25 } };
    pending = null;
    return frame;
  };
}

export function parseUsbDemoPM25(line: string): { mq2: number; value: number } | null {
  const m = /^\[DEMO PM2\.5 - SIMULADO\] MQ2_ADC=(\d+) PM25_sim=(\d+(?:\.\d+)?) \(no es una medicion\)$/.exec(line.trim());
  if (!m) return null;
  const mq2 = Number(m[1]), value = Number(m[2]);
  return Number.isFinite(value) && value >= 0 && value <= 1000 && mq2 >= 0 && mq2 <= 4095 ? {mq2,value} : null;
}

export function parseGatewayFrame(line: string) {
  try {
    const packet = JSON.parse(line.trim()) as Record<string, unknown>;
    if (packet.type === 'MINESAFE_GATEWAY' && packet.version === 1) {
      const bounded = (value: unknown, lo: number, hi: number): number | null => {
        const n = typeof value === 'number' ? value : NaN;
        return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
      };
      const mq2 = bounded(packet.co, 0, 4095);
      const pm25 = bounded(packet.pm25, 0, 4095);
      const temperature = bounded(packet.temperatura, -40, 100);
      const humidity = bounded(packet.humedad, 0, 100);
      const msgId = bounded(packet.msgId, 0, Number.MAX_SAFE_INTEGER);
      if (mq2 === null || pm25 === null || temperature === null || humidity === null || msgId === null || !Number.isSafeInteger(msgId) || typeof packet.nodeId !== 'string' || !packet.nodeId) return null;
      return { mq2, pm25, temperature, humidity, source: 'gateway', nodeId: packet.nodeId, msgId, alarmActive: packet.alarma_activa === true };
    }
  } catch {
    // Las líneas de diagnóstico del gateway no son paquetes de telemetría.
  }
  return null;
}

export function parseUsbTelemetry(line: string): UsbReadings | null {
  const gateway = parseGatewayFrame(line);
  if (gateway) return { ...gateway, source: 'gateway' as const };

  const match = /^\[LECTURAS\] MQ2 raw=(\d+) filtrado=\d+; PM2\.5 raw=([\d.]+) filtrado=[\d.]+; DHT vigente=(SI|NO) fallos=\d+(?:; temp=([-\d.]+) hum=([\d.]+))?$/.exec(line.trim());
  if (!match) return null;

  const bounded = (value: string | undefined, min: number, max: number) => {
    const n = value === undefined ? NaN : Number(value);
    return Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const [, gas, particles, dhtStatus, temperature, humidity] = match;
  const mq2 = bounded(gas, 0, 4095);
  const pm25 = bounded(particles, 0, 4095);
  if (mq2 === null || pm25 === null) return null;

  return {
    source: 'node' as const,
    mq2,
    pm25,
    temperature: dhtStatus === 'SI' ? bounded(temperature, -40, 100) : null,
    humidity: dhtStatus === 'SI' ? bounded(humidity, 0, 100) : null,
  };
}

export function usbLevel(value: number | null, t: UsbThresholds): UsbLevel {
  if (value === null || !Number.isFinite(value) || ![t.preventive,t.warning,t.critical].every(Number.isFinite) || !(t.preventive < t.warning && t.warning < t.critical)) return 'sin_datos';
  return value >= t.critical ? 'critico' : value >= t.warning ? 'advertencia' : value >= t.preventive ? 'preventivo' : 'normal';
}
