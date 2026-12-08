import React, { useEffect, useMemo, useState } from 'react';
import {
  Wifi,
  WifiOff,
  Server,
  Radio,
  BellRing,
  BellOff,
  CheckCircle2,
  MapPin,
  Users,
  Lock,
  Clock,
  Lightbulb,
  RotateCcw,
  RefreshCw,
  Cpu,
  Terminal,
} from 'lucide-react';
import { SensorDevice, UserProfile } from '../types';
import {
  shutdownAlarmCompletelyInRTDB,
  toggleGatewayAlarmInRTDB,
  resetGatewayDataInRTDB,
  toggleGatewayLightInRTDB,
  evaluateDeviceConnectivity,
  classifyCommunicationLink,
} from '../services/firebase';
import { soundAlert } from '../services/audioAlert';
import { canControlMineAlarm } from '../utils/accessControl';

interface ESP32GatewaySectionProps {
  devices: SensorDevice[];
  activeDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  onResetPageLevels?: () => void;
  isAlarmActive?: boolean;
  onToggleAlarm?: () => Promise<void> | void;
  onShutdownAlarmCompletely?: () => Promise<void> | void;
  onToggleGatewayAlarm?: (
    gatewayId: string,
    active: boolean,
    targetDeviceIds: string[]
  ) => Promise<void> | void;
  isLightActive?: boolean;
  onToggleLight?: () => void;
  isSuperAdmin?: boolean;
  showHardwareControls?: boolean;
  currentUser?: UserProfile | null;
  timeoutSeconds?: number;
}

interface SectorGatewayGroup {
  gateway: SensorDevice;
  linkedNodes: SensorDevice[];
  targetDeviceIds: string[];
  sectorLabel: string;
  siteLabel: string;
  crewLabel: string;
  isOnline: boolean;
  lastUpdateServer: number;
  isAlarmActive: boolean;
}

export const ESP32GatewaySection: React.FC<ESP32GatewaySectionProps> = ({
  devices,
  activeDeviceId,
  onSelectDevice,
  onResetPageLevels,
  isAlarmActive = false,
  onToggleGatewayAlarm,
  isLightActive = false,
  onToggleLight,
  isSuperAdmin: isSuperAdminProp,
  showHardwareControls,
  currentUser = null,
  timeoutSeconds = 20,
}) => {
  const [nowTimestamp, setNowTimestamp] = useState(Date.now());
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [busyGatewayId, setBusyGatewayId] = useState<string | null>(null);
  const [busyMaintenance, setBusyMaintenance] = useState<string | null>(null);

  const isSuperAdmin = Boolean(isSuperAdminProp || currentUser?.role === 'superadmin');
  const canShowHwControls = showHardwareControls ?? isSuperAdmin;

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTimestamp(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const effectiveTimeout = Math.max(5, Number(timeoutSeconds) || 20);
  const alarmPermission = canControlMineAlarm(currentUser);
  const canControlAlarm = alarmPermission.allowed;

  const showNotification = (msg: string) => {
    setActionFeedback(msg);
    setTimeout(() => {
      setActionFeedback(null);
    }, 4000);
  };

  const isDeviceOnline = (dev: SensorDevice): boolean => {
    const serverTime = dev.lastUpdateServer || 0;
    if (serverTime <= 0) return false;
    return evaluateDeviceConnectivity(serverTime, effectiveTimeout, nowTimestamp).isOnline;
  };

  const formatRelativeSync = (timestamp: number): string => {
    if (!timestamp || timestamp <= 0) return 'Sin transmisión reciente';
    const diffSeconds = Math.floor(Math.abs(nowTimestamp - timestamp) / 1000);
    if (diffSeconds < 60) return `Hace ${diffSeconds}s`;
    if (diffSeconds < 3600) return `Hace ${Math.floor(diffSeconds / 60)} min`;
    return new Date(timestamp).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
  };

  // Build Gateway-by-Sector list (hiding internal ESP32 IDs & technical paths for non-SuperAdmin)
  const gatewayGroups = useMemo<SectorGatewayGroup[]>(() => {
    const isNodeCategory = (d: SensorDevice) =>
      d.deviceCategory === 'sensor' || d.deviceCategory === 'nodo';
    const gateways = devices.filter((d) => !isNodeCategory(d));
    const nodes = devices.filter((d) => isNodeCategory(d));

    const groups: SectorGatewayGroup[] = [];
    const assignedNodeIds = new Set<string>();

    for (const gw of gateways) {
      const linked = nodes.filter((node) => {
        if (assignedNodeIds.has(node.id)) return false;
        if (node.parentGatewayId && node.parentGatewayId === gw.id) return true;
        if (
          !node.parentGatewayId &&
          gw.sectorName &&
          node.sectorName &&
          node.sectorName.trim().toLowerCase() === gw.sectorName.trim().toLowerCase() &&
          (!gw.organizationId || !node.organizationId || gw.organizationId === node.organizationId)
        ) {
          return true;
        }
        return false;
      });
      linked.forEach((n) => assignedNodeIds.add(n.id));

      const targetDeviceIds = Array.from(new Set([gw.id, ...linked.map((n) => n.id)]));
      const anyAlarm = Boolean(gw.alarmaActiva) || linked.some((n) => Boolean(n.alarmaActiva)) || (gateways.length === 1 && isAlarmActive);
      const latestTs = Math.max(gw.lastUpdateServer || 0, ...linked.map((n) => n.lastUpdateServer || 0));

      groups.push({
        gateway: gw,
        linkedNodes: linked,
        targetDeviceIds,
        sectorLabel: gw.sectorName || 'Sector sin asignar',
        siteLabel: gw.siteName || 'Faena Operativa',
        crewLabel: gw.crewName || 'Cuadrilla Asignada',
        isOnline: isDeviceOnline(gw),
        lastUpdateServer: latestTs,
        isAlarmActive: anyAlarm,
      });
    }

    // Group remaining standalone sensor nodes by sector so every sector with nodes appears cleanly
    const orphanNodes = nodes.filter((n) => !assignedNodeIds.has(n.id));
    if (orphanNodes.length > 0) {
      const bySector = new Map<string, SensorDevice[]>();
      for (const n of orphanNodes) {
        const key = (n.sectorName || 'Sector General').trim();
        const list = bySector.get(key) || [];
        list.push(n);
        bySector.set(key, list);
      }

      for (const [sectorLabel, sectorNodes] of bySector.entries()) {
        const primary = sectorNodes[0];
        const targetDeviceIds = sectorNodes.map((n) => n.id);
        const anyAlarm = sectorNodes.some((n) => Boolean(n.alarmaActiva));
        const latestTs = Math.max(...sectorNodes.map((n) => n.lastUpdateServer || 0));

        groups.push({
          gateway: primary,
          linkedNodes: sectorNodes.slice(1),
          targetDeviceIds,
          sectorLabel,
          siteLabel: primary.siteName || 'Faena Operativa',
          crewLabel: primary.crewName || 'Cuadrilla Asignada',
          isOnline: sectorNodes.some((n) => isDeviceOnline(n)),
          lastUpdateServer: latestTs,
          isAlarmActive: anyAlarm,
        });
      }
    }

    return groups;
  }, [devices, isAlarmActive, nowTimestamp, effectiveTimeout]);

  const handleToggleSectorAlarm = async (group: SectorGatewayGroup) => {
    if (!canControlAlarm) {
      showNotification(
        alarmPermission.reason ||
          'Acceso denegado: Solo la Administración de Empresa o MineSafe puede activar o apagar la alarma.'
      );
      return;
    }

    const nextActive = !group.isAlarmActive;
    setBusyGatewayId(group.gateway.id);
    try {
      if (onToggleGatewayAlarm) {
        await onToggleGatewayAlarm(group.gateway.id, nextActive, group.targetDeviceIds);
      } else if (nextActive) {
        await toggleGatewayAlarmInRTDB(group.gateway.id, true, currentUser, {
          targetDeviceIds: group.targetDeviceIds,
        });
        soundAlert.setMuted(false);
        soundAlert.startContinuousAlarm();
      } else {
        await shutdownAlarmCompletelyInRTDB(group.gateway.id, currentUser, {
          targetDeviceIds: group.targetDeviceIds,
        });
        soundAlert.stopContinuousAlarm();
      }

      const nodesLabel =
        group.targetDeviceIds.length > 1
          ? `${group.targetDeviceIds.length} equipos (Gateway y nodos vinculados)`
          : 'el Gateway del sector';

      showNotification(
        nextActive
          ? `Alarma y señalización de simulación (Audio I2S / Matriz LED) activadas en ${nodesLabel} (${group.sectorLabel}).`
          : `Alarma y señalización detenidas en ${nodesLabel} (${group.sectorLabel}).`
      );
    } catch (err: any) {
      showNotification(err?.message || 'No se pudo enviar la instrucción de alarma al Gateway.');
    } finally {
      setBusyGatewayId(null);
    }
  };

  const handleResetGatewayHardware = async (targetGatewayId?: string) => {
    if (!isSuperAdmin) return;
    const gwId = targetGatewayId || activeDeviceId || gatewayGroups[0]?.gateway.id;
    if (!gwId) {
      showNotification('No hay un Gateway activo para resetear.');
      return;
    }
    setBusyMaintenance(`reset_gw_${gwId}`);
    try {
      await resetGatewayDataInRTDB(gwId, currentUser);
      soundAlert.stopContinuousAlarm();
      soundAlert.playFeedbackBeep();
      showNotification(`Gateway ${gwId} reseteado en RTDB a valores nominales y comando APAGAR enviado.`);
    } catch (err: any) {
      showNotification(err?.message || 'Error al resetear Gateway en Firebase RTDB.');
    } finally {
      setBusyMaintenance(null);
    }
  };

  const handleToggleLightManual = async (targetGatewayId?: string) => {
    if (!isSuperAdmin) return;
    const gwId = targetGatewayId || activeDeviceId || gatewayGroups[0]?.gateway.id;
    setBusyMaintenance(`light_${gwId || 'global'}`);
    try {
      if (!targetGatewayId && onToggleLight) {
        await onToggleLight();
        showNotification(
          !isLightActive
            ? 'Señalización LED de simulación encendida desde control SuperAdmin.'
            : 'Señalización LED de simulación apagada desde control SuperAdmin.'
        );
      } else if (gwId) {
        const nextLight = !isLightActive;
        await toggleGatewayLightInRTDB(gwId, nextLight, currentUser);
        showNotification(
          nextLight
            ? `Luz manual encendida en ${gwId}.`
            : `Luz manual apagada en ${gwId}.`
        );
      }
      soundAlert.playFeedbackBeep();
    } catch (err: any) {
      showNotification(err?.message || 'No se pudo cambiar el estado de la luz manual.');
    } finally {
      setBusyMaintenance(null);
    }
  };

  const handleResetPageAction = async () => {
    if (!isSuperAdmin || !onResetPageLevels) return;
    setBusyMaintenance('reset_page');
    try {
      await onResetPageLevels();
      soundAlert.playFeedbackBeep();
      showNotification('Página y niveles locales restablecidos a estado nominal.');
    } catch (err: any) {
      showNotification(err?.message || 'No se pudo resetear la página.');
    } finally {
      setBusyMaintenance(null);
    }
  };

  const onlineGatewaysCount = gatewayGroups.filter((g) => g.isOnline).length;
  const activeAlarmsCount = gatewayGroups.filter((g) => g.isAlarmActive).length;

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 mb-8 shadow-xl backdrop-blur-md relative overflow-hidden">
      {/* Subtle status glow */}
      <div
        className={`absolute top-0 right-0 w-72 h-72 rounded-full blur-3xl pointer-events-none transition-colors duration-500 ${
          activeAlarmsCount > 0 ? 'bg-rose-500/15' : 'bg-cyan-500/5'
        }`}
      />

      {/* Action feedback toast */}
      {actionFeedback && (
        <div className="mb-4 p-3 bg-cyan-950/90 border border-cyan-500/60 text-cyan-200 rounded-xl text-xs font-semibold flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-cyan-400 hover:text-white text-[10px] font-bold"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80 relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-950 border border-cyan-800 text-cyan-400 flex items-center justify-center shadow-md shadow-cyan-950/50 shrink-0">
            <Server className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-white tracking-tight">
                Gateways por Sector y Control de Alarma
              </h2>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-950/60 text-emerald-300 border border-emerald-800/60">
                {onlineGatewaysCount} / {gatewayGroups.length} en línea
              </span>
              {activeAlarmsCount > 0 && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-600 text-white animate-pulse flex items-center gap-1">
                  <BellRing className="w-3 h-3" /> {activeAlarmsCount} Alarma Activa
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Vista consolidada de enlaces por sector. Señalización física del prototipo: Matriz LED MAX7219, Audio I2S y TFT ST7789 (controles remotos aplican solo a simulaciones).
            </p>
          </div>
        </div>

        {!canControlAlarm && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] text-slate-400 shrink-0">
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            <span>Control de alarma reservado a Administración</span>
          </div>
        )}
      </div>

      {/* Hardware Diagnostic & Maintenance Bar */}
      {canShowHwControls && (
        <div className="mt-4 p-3.5 rounded-xl bg-purple-950/25 border border-purple-700/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-2 text-xs">
            <Terminal className="w-4 h-4 text-purple-400 shrink-0" />
            <span className="font-bold text-purple-200 uppercase tracking-wider text-[11px]">
              Controles Técnicos ESP32 (Solo SuperAdmin)
            </span>
            {activeDeviceId && (
              <span className="px-2 py-0.5 rounded bg-slate-950 border border-purple-800/60 font-mono text-[10px] text-cyan-300">
                ID Activo: {activeDeviceId}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyMaintenance !== null}
              onClick={() => handleToggleLightManual()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                isLightActive
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-300 shadow-md shadow-amber-950/40'
                  : 'bg-slate-900 hover:bg-amber-950/70 text-amber-300 border-amber-700/60'
              } ${busyMaintenance !== null ? 'opacity-60 cursor-wait' : ''}`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>{isLightActive ? 'Apagar Luz Manual' : 'Encender Luz'}</span>
            </button>

            <button
              type="button"
              disabled={busyMaintenance !== null}
              onClick={() => handleResetGatewayHardware()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-cyan-950/80 hover:bg-cyan-900 text-cyan-200 border border-cyan-700/70 transition-all cursor-pointer disabled:opacity-60"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${busyMaintenance?.startsWith('reset_gw') ? 'animate-spin' : ''}`} />
              <span>Resetear Gateway</span>
            </button>

            {onResetPageLevels && (
              <button
                type="button"
                disabled={busyMaintenance !== null}
                onClick={handleResetPageAction}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 transition-all cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busyMaintenance === 'reset_page' ? 'animate-spin' : ''}`} />
                <span>Resetear Página</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Simplified Gateway Cards List */}
      {gatewayGroups.length === 0 ? (
        <div className="mt-5 p-6 rounded-xl bg-slate-950/70 border border-slate-800 text-center text-xs text-slate-400">
          No hay Gateways ni nodos asignados a los sectores visibles para tu perfil.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-5 relative z-10">
          {gatewayGroups.map((group) => {
            const isSelected = activeDeviceId === group.gateway.id;
            const onlineNodesCount = group.linkedNodes.filter((n) => isDeviceOnline(n)).length;
            const isBusy = busyGatewayId === group.gateway.id;

            return (
              <div
                key={group.gateway.id}
                onClick={() => onSelectDevice(group.gateway.id)}
                className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                  group.isAlarmActive
                    ? 'bg-rose-950/35 border-rose-500/70 shadow-lg shadow-rose-950/30'
                    : isSelected
                    ? 'bg-slate-950/90 border-cyan-500/70 shadow-md shadow-cyan-950/30'
                    : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                {/* Top Row: Name + Connection Status */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Radio
                        className={`w-4 h-4 shrink-0 ${
                          group.isAlarmActive
                            ? 'text-rose-400 animate-pulse'
                            : group.isOnline
                            ? 'text-cyan-400'
                            : 'text-slate-500'
                        }`}
                      />
                      <h3 className="text-sm font-bold text-white truncate">
                        {group.gateway.name}
                      </h3>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1 text-cyan-300 font-medium">
                        <MapPin className="w-3 h-3" />
                        {group.sectorLabel}
                      </span>
                      <span>•</span>
                      <span>{group.siteLabel}</span>
                      {group.crewLabel && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3 text-slate-500" />
                            {group.crewLabel}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Technical Hardware Identifiers (ESP32 ID, Link Mode, Bench/Simulated) */}
                    {canShowHwControls && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-950/60 border border-purple-800/60 text-purple-200">
                          <Cpu className="w-2.5 h-2.5 text-purple-400" />
                          {group.gateway.id}
                        </span>
                        {group.gateway.localIp && (
                          <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                            IP: {group.gateway.localIp}
                          </span>
                        )}
                        {(() => {
                          const mode = classifyCommunicationLink(group.gateway, group.isOnline);
                          const modeLabel =
                            mode === 'wifi_directo'
                              ? 'Wi-Fi directo'
                              : mode === 'espnow_gateway'
                              ? 'ESP-NOW vía gateway'
                              : mode === 'desconectado'
                              ? 'Desconectado'
                              : 'Origen desconocido';
                          return (
                            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300">
                              {modeLabel}
                            </span>
                          );
                        })()}
                        {group.gateway.isSimulated ? (
                          <span className="px-2 py-0.5 rounded bg-purple-950/60 border border-purple-700/60 text-purple-200">
                            Simulado
                          </span>
                        ) : group.gateway.isBenchTelemetry ? (
                          <span className="px-2 py-0.5 rounded bg-amber-950/60 border border-amber-700/60 text-amber-200">
                            Banco físico
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>

                  {/* Connection Pill */}
                  {group.isOnline ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-[11px] font-bold shrink-0">
                      <Wifi className="w-3 h-3" />
                      En línea
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-950/70 border border-rose-500/50 text-rose-300 text-[11px] font-bold shrink-0">
                      <WifiOff className="w-3 h-3" />
                      Desconectado
                    </span>
                  )}
                </div>

                {/* Middle Info: Subordinate Nodes + Sync + Auto Beacon Status */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-3 border-t border-slate-800/80 text-[11px]">
                  <div className="bg-slate-900/70 rounded-lg px-2.5 py-2 border border-slate-800/70">
                    <span className="text-slate-400 block text-[10px]">Nodos vinculados</span>
                    <span className="font-bold text-white">
                      {group.linkedNodes.length === 0
                        ? 'Gateway directo'
                        : `${onlineNodesCount} / ${group.linkedNodes.length} activos`}
                    </span>
                  </div>
                  <div className="bg-slate-900/70 rounded-lg px-2.5 py-2 border border-slate-800/70">
                    <span className="text-slate-400 block text-[10px]">Última señal</span>
                    <span className="font-semibold text-slate-200 inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      {formatRelativeSync(group.lastUpdateServer)}
                    </span>
                  </div>
                  <div className="col-span-2 sm:col-span-1 bg-slate-900/70 rounded-lg px-2.5 py-2 border border-slate-800/70">
                    <span className="text-slate-400 block text-[10px]">Audio I2S / Matriz LED</span>
                    <span
                      className={`font-bold inline-flex items-center gap-1 ${
                        group.isAlarmActive ? 'text-rose-300' : 'text-emerald-300'
                      }`}
                    >
                      <Lightbulb className="w-3 h-3" />
                      {group.isAlarmActive ? 'Simulación activa' : 'En reposo'}
                    </span>
                  </div>
                </div>

                {/* Action Footer: Alarm toggle strictly for authorized mining company Admin / Global Admin */}
                {canControlAlarm && (
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-slate-400">
                      Propagación simultánea a{' '}
                      <strong className="text-slate-200">{group.targetDeviceIds.length}</strong>{' '}
                      {group.targetDeviceIds.length === 1 ? 'equipo' : 'equipos'}
                    </span>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canShowHwControls && (
                        <button
                          type="button"
                          disabled={busyMaintenance !== null}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleResetGatewayHardware(group.gateway.id);
                          }}
                          title={`Resetear hardware ${group.gateway.id} en RTDB`}
                          className="px-2.5 py-2 rounded-xl text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-800/60 flex items-center gap-1.5 transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset GW</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleSectorAlarm(group);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-sm shrink-0 ${
                          group.isAlarmActive
                            ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-950/60'
                            : 'bg-slate-800 hover:bg-rose-600/90 text-slate-100 border border-slate-700 hover:border-rose-500'
                        } ${isBusy ? 'opacity-60 cursor-wait' : ''}`}
                      >
                        {group.isAlarmActive ? (
                          <>
                            <BellRing className="w-3.5 h-3.5 animate-bounce" />
                            <span>{isBusy ? 'Enviando...' : 'Detener Alarma'}</span>
                          </>
                        ) : (
                          <>
                            <BellOff className="w-3.5 h-3.5" />
                            <span>{isBusy ? 'Enviando...' : 'Simular Alarma'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
