import {
  SensorDevice,
  DeviceThresholdsConfig,
  AlertEventRecord,
  AlertThresholdLevel,
  SafetyAlert
} from '../types';
import {
  saveAlertThresholdEvent,
  updateAlertThresholdEvent,
  closeAlertLifecycleInRTDB,
  DEFAULT_GLOBAL_THRESHOLDS
} from './firebase';
import { DEFAULT_ORGANIZATION_ID, isSimulatedOrBenchDevice } from '../utils/accessControl';
import { soundAlert } from './audioAlert';

interface ActiveIncident {
  id: string;
  deviceId: string;
  variable: 'pm25' | 'mq2' | 'temperatura' | 'humedad';
  severity: 'preventivo' | 'advertencia' | 'critico';
  thresholdExceeded: number;
  initialTimestamp: number;
  lastValue: number;
}

export interface AlertEnginePersistenceHandlers {
  saveEvent?: (event: AlertEventRecord) => Promise<void>;
  updateEvent?: (eventId: string, updates: Partial<AlertEventRecord>) => Promise<void>;
  closeAlert?: (alertId: string, reason: string, options?: { clearEmergencyIfNone?: boolean }) => Promise<void>;
  playSound?: (level: 'advertencia' | 'critico') => void;
}

class AlertEngine {
  private activeIncidents: Map<string, ActiveIncident> = new Map();
  private resolvedSuppressions: Map<
    string,
    { severity: 'preventivo' | 'advertencia' | 'critico'; resolvedAt: number }
  > = new Map();
  private deviceConfigs: Map<string, DeviceThresholdsConfig> = new Map();
  private globalConfig: DeviceThresholdsConfig = DEFAULT_GLOBAL_THRESHOLDS;

  private persistenceHandlers: Required<AlertEnginePersistenceHandlers> = {
    saveEvent: saveAlertThresholdEvent,
    updateEvent: updateAlertThresholdEvent,
    closeAlert: closeAlertLifecycleInRTDB,
    playSound: (level) => soundAlert.playAlert(level),
  };

  public setPersistenceHandlers(handlers: AlertEnginePersistenceHandlers): void {
    this.persistenceHandlers = {
      saveEvent: handlers.saveEvent || saveAlertThresholdEvent,
      updateEvent: handlers.updateEvent || updateAlertThresholdEvent,
      closeAlert: handlers.closeAlert || closeAlertLifecycleInRTDB,
      playSound: handlers.playSound || ((level) => soundAlert.playAlert(level)),
    };
  }

  public resetPersistenceHandlers(): void {
    this.persistenceHandlers = {
      saveEvent: saveAlertThresholdEvent,
      updateEvent: updateAlertThresholdEvent,
      closeAlert: closeAlertLifecycleInRTDB,
      playSound: (level) => soundAlert.playAlert(level),
    };
  }

  public setGlobalConfig(config: DeviceThresholdsConfig) {
    this.globalConfig = config;
  }

  public setDeviceConfig(deviceId: string, config: DeviceThresholdsConfig) {
    this.deviceConfigs.set(deviceId, config);
  }

  public removeDeviceConfig(deviceId: string) {
    this.deviceConfigs.delete(deviceId);
  }

  public getConfigForDevice(deviceId: string): DeviceThresholdsConfig {
    return this.deviceConfigs.get(deviceId) || this.globalConfig;
  }

  // Diagnóstico de procedencia; no modifica la evaluación ni las alarmas.
  private thresholdReadStatuses: import('./firebase').ThresholdReadStatuses = { '*': 'pendiente' };

  public setThresholdReadStatuses(statuses: import('./firebase').ThresholdReadStatuses) {
    this.thresholdReadStatuses = statuses;
  }

  public getConfigDiagnostics(deviceId: string) {
    const individual = this.deviceConfigs.has(deviceId);
    const config = this.getConfigForDevice(deviceId);
    const statusFor = (id: string) => this.thresholdReadStatuses[id] || this.thresholdReadStatuses['*'] || 'pendiente';
    const source = individual ? 'Individual en memoria' : config.actualizado_por === DEFAULT_GLOBAL_THRESHOLDS.actualizado_por ? 'Predeterminado / respaldo' : 'Global en memoria';
    const statusLabels = { pendiente: 'Sin confirmar', leido: 'Registro leído', ausente: 'Sin registro', error: 'Error de lectura' } as const;
    return { config, source, individualStatus: statusLabels[statusFor(deviceId)], globalStatus: statusLabels[statusFor('global')] };
  }

  public processDeviceTelemetry(
    device: SensorDevice,
    customConfig?: DeviceThresholdsConfig
  ): {
    highestSeverity: AlertThresholdLevel;
    newEvents: AlertEventRecord[];
    recoveredEvents: AlertEventRecord[];
  } {
    const config = customConfig || this.getConfigForDevice(device.id);
    const newEvents: AlertEventRecord[] = [];
    const recoveredEvents: AlertEventRecord[] = [];

    if (
      isSimulatedOrBenchDevice(device) ||
      device.status === 'desconectado' ||
      device.signalStrength === 'sin_conexion'
    ) {
      return {
        highestSeverity: 'normal',
        newEvents: [],
        recoveredEvents: []
      };
    }

    const faultSet = new Set(device.faultFields || []);

    const variablesToCheck: Array<{
      key: 'pm25' | 'mq2' | 'temperatura' | 'humedad';
      rawField: 'CO' | 'PM2_5' | 'temperatura' | 'humedad';
      val: number | undefined;
    }> = [
      { key: 'mq2', rawField: 'CO', val: faultSet.has('CO') ? undefined : device.rawCO },
      { key: 'pm25', rawField: 'PM2_5', val: faultSet.has('PM2_5') ? undefined : device.rawPM25 },
      {
        key: 'temperatura',
        rawField: 'temperatura',
        val: faultSet.has('temperatura') ? undefined : device.rawTemp,
      },
      {
        key: 'humedad',
        rawField: 'humedad',
        val: faultSet.has('humedad') ? undefined : device.rawHum,
      },
    ];

    let highestSeverity: AlertThresholdLevel = 'normal';

    const nowEvalMs = Date.now();

    for (const item of variablesToCheck) {
      const { key, val } = item;
      const varConfig = config[key];

      const silenceExpired =
        typeof varConfig?.silencedUntilMs === 'number' &&
        varConfig.silencedUntilMs > 0 &&
        nowEvalMs >= varConfig.silencedUntilMs;
      const effectiveActivo = varConfig ? (varConfig.activo || silenceExpired) : false;

      if (!varConfig || !effectiveActivo || typeof val !== 'number' || Number.isNaN(val)) {
        continue;
      }

      // Evitar falsas alarmas ante saturación del ADC de 12 bits (4095 = medición no válida, sin asumir desconexión física)
      if ((key === 'mq2' || key === 'pm25') && val === 4095) {
        continue;
      }

      let currentLevel: AlertThresholdLevel = 'normal';
      let exceededThreshold = 0;

      if (val >= varConfig.critico) {
        currentLevel = 'critico';
        exceededThreshold = varConfig.critico;
      } else if (val >= varConfig.advertencia) {
        currentLevel = 'advertencia';
        exceededThreshold = varConfig.advertencia;
      } else if (val >= varConfig.preventivo) {
        currentLevel = 'preventivo';
        exceededThreshold = varConfig.preventivo;
      }

      if (currentLevel === 'critico') {
        highestSeverity = 'critico';
      } else if (currentLevel === 'advertencia' && highestSeverity !== 'critico') {
        highestSeverity = 'advertencia';
      } else if (currentLevel === 'preventivo' && highestSeverity === 'normal') {
        highestSeverity = 'preventivo';
      }

      const incidentKey = `${device.id}:${key}`;
      const existingIncident = this.activeIncidents.get(incidentKey);

      // El cierre de un incidente crítico requiere resolución manual.
      if (existingIncident?.severity === 'critico' && currentLevel !== 'critico') {
        continue;
      }

      if (currentLevel !== 'normal') {
        const suppressed = this.resolvedSuppressions.get(incidentKey);
        if (suppressed && this.getSeverityRank(currentLevel) <= this.getSeverityRank(suppressed.severity)) {
          continue;
        }
        if (suppressed && this.getSeverityRank(currentLevel) > this.getSeverityRank(suppressed.severity)) {
          this.resolvedSuppressions.delete(incidentKey);
        }

        const isNewIncident = !existingIncident;
        const hasEscalated =
          Boolean(existingIncident) &&
          this.getSeverityRank(currentLevel) > this.getSeverityRank(existingIncident!.severity);

        if (isNewIncident || hasEscalated) {
          const now = Date.now();
          const eventId = `evt_${device.id}_${key}_${now}`;

          // Si hubo escalamiento de severidad, cerrar el incidente previo en RTDB para evitar alertas huérfanas
          if (hasEscalated && existingIncident) {
            this.persistenceHandlers
              .updateEvent(existingIncident.id, {
                estado: 'recuperada',
                recuperada_en: now,
              })
              .catch(() => {});
            this.persistenceHandlers
              .closeAlert(
                existingIncident.id,
                `Escalamiento automático a nivel ${currentLevel.toUpperCase()} (${eventId}).`,
                { clearEmergencyIfNone: false }
              )
              .catch(() => {});
          }

          const eventRecord: AlertEventRecord = {
            id: eventId,
            organizationId: device.organizationId || DEFAULT_ORGANIZATION_ID,
            dispositivo_id: device.id,
            dispositivo_nombre: device.name,
            sector_nombre: device.sectorName || 'Faena Central',
            variable: key,
            variable_label: varConfig.label,
            valor_detectado: Number(val.toFixed(1)),
            umbral_superado: exceededThreshold,
            nivel: currentLevel,
            unidad: varConfig.unidad,
            timestamp: now,
            fecha_hora: new Date(now).toLocaleTimeString('es-CL', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              day: '2-digit',
              month: '2-digit'
            }),
            estado: 'activa',
            origen: 'motor_umbrales'
          };

          this.activeIncidents.set(incidentKey, {
            id: eventId,
            deviceId: device.id,
            variable: key,
            severity: currentLevel,
            thresholdExceeded: exceededThreshold,
            initialTimestamp: now,
            lastValue: val
          });

          newEvents.push(eventRecord);

          const effectiveNotifications = varConfig.notificaciones || silenceExpired;
          if (effectiveNotifications) {
            this.persistenceHandlers.playSound(currentLevel === 'critico' ? 'critico' : 'advertencia');
          }

          this.persistenceHandlers.saveEvent(eventRecord).catch((err) => {
            console.warn('Error saving threshold event:', err);
          });
        } else if (existingIncident) {
          existingIncident.lastValue = val;
        }
      } else {
        if (this.resolvedSuppressions.has(incidentKey)) {
          this.resolvedSuppressions.delete(incidentKey);
        }
        if (existingIncident) {
          const now = Date.now();
          const recoveredRecord: AlertEventRecord = {
            id: existingIncident.id,
            organizationId: device.organizationId || DEFAULT_ORGANIZATION_ID,
            dispositivo_id: device.id,
            dispositivo_nombre: device.name,
            sector_nombre: device.sectorName || 'Faena Central',
            variable: key,
            variable_label: varConfig.label,
            valor_detectado: Number(val.toFixed(1)),
            umbral_superado: existingIncident.thresholdExceeded,
            nivel: existingIncident.severity,
            unidad: varConfig.unidad,
            timestamp: existingIncident.initialTimestamp,
            fecha_hora: new Date(existingIncident.initialTimestamp).toLocaleTimeString('es-CL'),
            estado: 'recuperada',
            recuperada_en: now,
            origen: 'motor_umbrales'
          };

          recoveredEvents.push(recoveredRecord);
          this.activeIncidents.delete(incidentKey);

          this.persistenceHandlers
            .updateEvent(existingIncident.id, {
              estado: 'recuperada',
              recuperada_en: now
            })
            .catch((err) => {
              console.warn('Error updating recovery state:', err);
            });

          const hasOtherCritical = Array.from(this.activeIncidents.values()).some(
            (inc) => inc.severity === 'critico'
          );

          this.persistenceHandlers
            .closeAlert(
              existingIncident.id,
              `Auto-recuperación de ${varConfig.label}: valor volvió a ${Number(val.toFixed(1))} ${varConfig.unidad} (< ${varConfig.preventivo} ${varConfig.unidad}).`,
              { clearEmergencyIfNone: !hasOtherCritical }
            )
            .catch((err) => {
              console.warn('Error closing recovered alert:', err);
            });
        }
      }
    }

    return {
      highestSeverity,
      newEvents,
      recoveredEvents
    };
  }

  public processAllDevices(devices: SensorDevice[]): {
    newEvents: AlertEventRecord[];
    recoveredEvents: AlertEventRecord[];
  } {
    const allNew: AlertEventRecord[] = [];
    const allRecovered: AlertEventRecord[] = [];

    devices.forEach((dev) => {
      const res = this.processDeviceTelemetry(dev);
      allNew.push(...res.newEvents);
      allRecovered.push(...res.recoveredEvents);
    });

    return {
      newEvents: allNew,
      recoveredEvents: allRecovered
    };
  }

  public clearActiveIncidents(): void {
    this.activeIncidents.clear();
    this.resolvedSuppressions.clear();
  }

  public markIncidentManuallyResolved(
    alertOrId: SafetyAlert | string,
    fallbackDeviceId?: string,
    fallbackVariable?: string
  ): void {
    const validVars = new Set(['pm25', 'mq2', 'temperatura', 'humedad']);
    const id = typeof alertOrId === 'string' ? alertOrId : alertOrId.id;
    let deviceId = fallbackDeviceId || (typeof alertOrId === 'object' ? alertOrId.sensorId : '');
    let varKey = fallbackVariable || '';
    let severity: 'preventivo' | 'advertencia' | 'critico' = 'critico';

    if (typeof alertOrId === 'object') {
      severity =
        alertOrId.severity === 'critico'
          ? 'critico'
          : alertOrId.severity === 'preventivo'
          ? 'preventivo'
          : 'advertencia';
      const vLower = (alertOrId.variableName || '').toLowerCase();
      if (!varKey) {
        if (vLower.includes('pm2') || vLower.includes('polvo')) varKey = 'pm25';
        else if (vLower.includes('co') || vLower.includes('mq')) varKey = 'mq2';
        else if (vLower.includes('temp')) varKey = 'temperatura';
        else if (vLower.includes('hum')) varKey = 'humedad';
      }
    }

    if (id.startsWith('evt_')) {
      const parts = id.split('_');
      if (parts.length >= 4) {
        const parsedVar = parts[parts.length - 2];
        if (validVars.has(parsedVar)) {
          varKey = parsedVar;
          deviceId = parts.slice(1, parts.length - 2).join('_');
        }
      }
    }

    if (deviceId && validVars.has(varKey)) {
      const incidentKey = `${deviceId}:${varKey}`;
      const existing = this.activeIncidents.get(incidentKey);
      if (existing) {
        severity = existing.severity;
        this.activeIncidents.delete(incidentKey);
      }
      this.resolvedSuppressions.set(incidentKey, {
        severity,
        resolvedAt: Date.now(),
      });
    }
  }

  public syncExistingActiveAlerts(existingAlerts: SafetyAlert[]): void {
    const validVars = new Set(['pm25', 'mq2', 'temperatura', 'humedad']);
    existingAlerts.forEach((a) => {
      if (!a.id.startsWith('evt_')) return;
      const parts = a.id.split('_');
      if (parts.length < 4) return;
      const tsStr = parts[parts.length - 1];
      const varKey = parts[parts.length - 2] as 'pm25' | 'mq2' | 'temperatura' | 'humedad';
      if (!validVars.has(varKey)) return;
      const deviceId = parts.slice(1, parts.length - 2).join('_');
      const incidentKey = `${deviceId}:${varKey}`;
      if (a.resolved) {
        const current = this.activeIncidents.get(incidentKey);
        if (current && current.id === a.id) {
          this.activeIncidents.delete(incidentKey);
        }
        return;
      }
      if (!this.activeIncidents.has(incidentKey)) {
        const mappedSeverity: 'preventivo' | 'advertencia' | 'critico' =
          a.severity === 'critico'
            ? 'critico'
            : a.severity === 'preventivo'
            ? 'preventivo'
            : 'advertencia';
        this.activeIncidents.set(incidentKey, {
          id: a.id,
          deviceId,
          variable: varKey,
          severity: mappedSeverity,
          thresholdExceeded: 0,
          initialTimestamp: Number(tsStr) || a.timestampMs || Date.now(),
          lastValue: 0,
        });
      }
    });
  }

  public getActiveIncidentsCount(): number {
    return this.activeIncidents.size;
  }

  public getActiveIncidentsSnapshot(): ActiveIncident[] {
    return Array.from(this.activeIncidents.values());
  }

  private getSeverityRank(sev: 'normal' | 'preventivo' | 'advertencia' | 'critico'): number {
    switch (sev) {
      case 'critico': return 3;
      case 'advertencia': return 2;
      case 'preventivo': return 1;
      default: return 0;
    }
  }
}

export const alertEngine = new AlertEngine();
