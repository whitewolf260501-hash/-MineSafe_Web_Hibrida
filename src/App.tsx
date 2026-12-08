import { resolveCordonNorteDeviceLocation } from './utils/dashboardDeviceLocation';
import { usbLevelDetails } from './services/gatewayUsb';
import { emptyLabLog, readLabLog, recordLabReading, resolveLabIncident, type LabLog, type LabSample } from './services/labLog';
import type { LiveUsbReadings, UsbLevel } from './services/gatewayUsb';
import { demoStatusColors } from './services/localThresholdDemo';
import { LocalThresholdDemoPanel } from './components/LocalThresholdDemoPanel';
import { GatewayPm25Notice, GatewayUsbPanel } from './components/GatewayUsbPanel';
import { deviceReadings, aggregateStates, demoThresholdLevel, demoThresholdLabels } from './services/readingState';
import React, { useState, useEffect, useCallback, useMemo, Suspense, lazy } from 'react';
import { Navbar } from './components/Navbar';
import { DraggableStatusPanel } from './components/DraggableStatusPanel';
import { DashboardView } from './components/DashboardView';
import { MonitoringView } from './components/MonitoringView';
import { AlertsView } from './components/AlertsView';
import { DevicesAndRentalsView } from './components/DevicesAndRentalsView';
import { HistoricalReportsView } from './components/HistoricalReportsView';
import { MiningSectorsView } from './components/MiningSectorsView';
import { UsersManagementView } from './components/UsersManagementView';
import { AlertConfigurationView } from './components/AlertConfigurationView';
import { SuperAdminControlView } from './components/SuperAdminControlView';
import { SuperAdminViewsCustomizerView } from './components/SuperAdminViewsCustomizerView';
import { LoginModal } from './components/LoginModal';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { TypographyControlModal } from './components/TypographyControlModal';
import { EmergencyModal, DrillType } from './components/EmergencyModal';
import { alertEngine } from './services/alertEngine';

const Node3DInspectorView = lazy(() => import('./components/Node3DInspectorView'));
const Gateway3DInspectorView = lazy(() => import('./components/Gateway3DInspectorView'));
const SuperAdminDocsView = lazy(() => import('./components/SuperAdminDocsView'));
import { CompanyBulkManagementView } from './components/CompanyBulkManagementView';
import { SecurityAuditView } from './components/SecurityAuditView';
import {
  InactivityWarningModal,
  LegalComplianceModal,
  LegalConsentGateModal,
  LegalDocumentTab,
} from './components/LegalComplianceModal';


import { 
  NavigationTab, 
  ControllableTab,
  TelemetryVariable, 
  SensorDevice, 
  SafetyAlert, 
  DeviceRental, 
  WorkerAssignment, 
  MiningSite, 
  UserProfile,
  UserRole,
  AlertResolutionDetails,
  DrillDebriefRecord,
  PlatformConfig,
  RegisteredDeviceConfig,
  Organization,
  TelemetryHistoryPoint,
  AlertEventRecord,
  MiningCrew,
  TypographySettings,
  SecurityAuditEvent,
  CybersecurityIncident
} from './types';
import {
  TelemetryRangeWindow,
  computeTelemetryWindow,
} from './components/HistoricalReportsView';

import { 
  INITIAL_VARIABLES, 
  MINING_SITES, 
  INITIAL_ALERTS, 
  INITIAL_RENTALS, 
  INITIAL_ASSIGNMENTS
} from './data/mockData';

import {
  canBlockOrDeleteSite,
  canControlMineAlarm,
  canModifyTargetUser,
  canProvisionUserInOrganization,
  canManageContractsAndPayments,
  canManageCrews,
  createEmptyTelemetryVariables,
  filterScopedUsers,
  getAuthorizedOrganizationIds,
  isAnyAdminRole,
  isDeviceBlocked,
  isDeviceVisibleToUser,
  isGlobalMineSafeAdmin,
  isOrgAuthorizedForUser,
  isUnassignedDeviceOrg,
  resolveEffectiveOrgId,
  resolveScopedCurrentSite,
  DEFAULT_ORGANIZATION_ID,
  UNASSIGNED_DEVICE_ORG_ID,
} from './utils/accessControl';
import {
  CURRENT_LEGAL_CONSENT_VERSION,
  INACTIVITY_TIMEOUT_MS,
  INACTIVITY_WARNING_MS,
  buildUserPersonalDataExportJson,
  canViewSecurityAuditTab,
} from './utils/securityCompliance';

export { createEmptyTelemetryVariables, resolveScopedCurrentSite };

import { onAuthStateChanged } from 'firebase/auth';
import { 
  APP_BUILD_VERSION,
  auth,
  getEstimatedServerNowMs,
  startServerTimeOffsetSync,
  syncAuthStateIntoBenchDiagnostics,
  testConnection, 
  subscribeToRTDBConnectionState,
  subscribeToRTDBDevicesRaw,
  subscribeToDeviceCatalog,
  forceRefreshDevicesFromRTDB,
  mapRTDBDeviceToSensorDevice,
  subscribeToRTDBUsers, 
  subscribeToRTDBRentals,
  subscribeToRTDBOrganizations,
  subscribeToRTDBAssignments,
  saveAssignmentToRTDB,
  subscribeToAllThresholdConfigs,
  subscribeToAlertEvents,
  recordTelemetryHistoryPoint,
  subscribeToTelemetryHistory,
  fetchPaginatedTelemetryHistory,
  DEFAULT_ORGANIZATION,
  addUserToRTDB,
  updateUserInRTDB,
  updateUserAssignedDeviceInRTDB,
  addRentalContractToRTDB,
  updateRentalContractInRTDB,
  recordPaymentInRTDB,
  toggleGatewayAlarmInRTDB,
  shutdownAlarmCompletelyInRTDB,
  toggleGatewayLightInRTDB,
  resetGatewayDataInRTDB,
  broadcastDrillToRTDB,
  broadcastAlertToRTDB,
  acknowledgeAlertInRTDB,
  subscribeToRTDBAlerts,
  subscribeToRTDBDrill,
  subscribeToManualAlarm,
  startManualAlarmInRTDB,
  resolveAlertInRTDB,
  resolveActiveAlertsInRTDB,
  saveDrillDebriefInRTDB,
  DEFAULT_PLATFORM_CONFIG,
  clampTextScalePct,
  clampTitleScalePct,
  clampSubtitleScalePct,
  clampSmallTextScalePct,
  savePlatformConfig,
  subscribeToPlatformConfig,
  isTabVisibleForUser,
  isSectionVisibleForUser,
  verifySuperAdminPrivileges,
  loadCachedSites,
  mergeMiningSites,
  saveSiteToRTDB,
  deleteSiteFromRTDB,
  subscribeToRTDBSites,
  loadCachedCrews,
  mergeMiningCrews,
  saveCrewToRTDB,
  deleteCrewFromRTDB,
  subscribeToRTDBCrews,
  RTDBSubscriptionScope,
  BulkImportExecutionResult,
  logSecurityAuditEventInRTDB,
  subscribeToSecurityAuditEvents,
  subscribeToCybersecurityIncidents,
  recordUserLegalConsentInRTDB,
  PHYSICAL_NODE_DEVICE_ID,
  ExperimentalBenchV2State,
  canAccessExperimentalBenchDevice,
  createInitialExperimentalBenchV2State,
  filterOutExperimentalBenchDeviceIds,
  isExperimentalBenchDevice,
  isSimulatedDevice,
  subscribeToExperimentalBenchV2,
  watchDeviceShutdownAck,
} from './services/firebase';

import { soundAlert } from './services/audioAlert';
import { ShieldAlert, AlertTriangle, X, Megaphone, Lock, CheckCircle2, GripVertical } from 'lucide-react';

const INITIAL_SINGLE_DEVICE: SensorDevice = {
  id: 'device_38A839E81F84',
  code: 'device_38A839E81F84',
  organizationId: DEFAULT_ORGANIZATION.id,
  name: 'Gateway Principal Sector Rampa',
  type: 'estacion_fija',
  sectorId: 'sec-device_38A839E81F84',
  sectorName: 'Mina Chuquicamata - Rampa Principal',
  batteryPct: 0,
  batteryReported: false,
  signalStrength: 'debil',
  lastPing: 'Conectando...',
  status: 'desconectado',
  assignedTo: '',
  deviceCategory: 'gateway_sensor',
  localIp: '192.168.4.1',
  gatewayOnline: false,
  metrics: {
    temperatura: 0,
    humedad: 0,
    co2: 0,
    co: 0,
    ch4: 0,
    o2: 0,
    flujoAire: 0,
    ruido: 0,
    polvoPM: 0,
  },
};

export interface MineSafePanelProps {
  authenticatedUser: UserProfile;
  onSessionUserUpdated?: (user: UserProfile) => void;
  onLogoutRequest: () => Promise<void>;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export default function App({
  authenticatedUser,
  onSessionUserUpdated,
  onLogoutRequest,
  theme,
  onToggleTheme,
}: MineSafePanelProps) {
  const initialUserOrgId =
    isGlobalMineSafeAdmin(authenticatedUser.role)
      ? 'all'
      : authenticatedUser.organizationId || DEFAULT_ORGANIZATION_ID;
  const allowInitialPrincipalDefaults =
    isGlobalMineSafeAdmin(authenticatedUser.role) ||
    initialUserOrgId === DEFAULT_ORGANIZATION.id;

  const [currentTab, setCurrentTab] = useState<NavigationTab>(() =>
    authenticatedUser.role === 'operador' ? 'alertas' : 'dashboard'
  );
  const [variables, setVariables] = useState<TelemetryVariable[]>(() => createEmptyTelemetryVariables());
  const [devices, setDevices] = useState<SensorDevice[]>([]);
  const [alerts, setAlerts] = useState<SafetyAlert[]>([]);
  const alertsRef = React.useRef<SafetyAlert[]>([]);
  alertsRef.current = alerts;
  const processedDismissedAlertIdsRef = React.useRef<Set<string>>(new Set());
  const rawDevicesRef = React.useRef<Record<string, any>>({});
  const timeoutSecondsRef = React.useRef<number>(DEFAULT_PLATFORM_CONFIG.metrics.gatewayTimeoutSeconds || 20);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrganizationId, setActiveOrganizationId] = useState<string>(initialUserOrgId);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryHistoryPoint[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState<boolean>(false);
  const [historyTruncated, setHistoryTruncated] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [alertEvents, setAlertEvents] = useState<AlertEventRecord[]>([]);
  const [rentals, setRentals] = useState<DeviceRental[]>([]);
  const [assignments, setAssignments] = useState<WorkerAssignment[]>([]);
  const [sites, setSites] = useState<MiningSite[]>(() => {
    const cachedScoped = loadCachedSites().filter((s) =>
      allowInitialPrincipalDefaults
        ? true
        : (s.organizationId || DEFAULT_ORGANIZATION.id) === initialUserOrgId
    );
    return allowInitialPrincipalDefaults
      ? mergeMiningSites(MINING_SITES, cachedScoped)
      : cachedScoped;
  });
  const [currentSite, setCurrentSite] = useState<MiningSite>(() =>
    resolveScopedCurrentSite(
      sites,
      undefined,
      initialUserOrgId === 'all' ? DEFAULT_ORGANIZATION.id : initialUserOrgId
    )
  );
  const [crews, setCrews] = useState<MiningCrew[]>(() =>
    loadCachedCrews().filter((c) =>
      allowInitialPrincipalDefaults
        ? true
        : (c.organizationId || DEFAULT_ORGANIZATION.id) === initialUserOrgId
    )
  );
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [currentUser, setCurrentUser] = useState<UserProfile>(authenticatedUser);

  const [selectedSensorId, setSelectedSensorId] = useState<string | null>(null);
  const [activeTelemetryDeviceId, setActiveTelemetryDeviceId] = useState<string>(
    allowInitialPrincipalDefaults ? 'device_38A839E81F84' : ''
  );
  const [telemetryWindow, setTelemetryWindow] = useState<TelemetryRangeWindow>(() =>
    computeTelemetryWindow('all')
  );
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [showLoginModal, setShowLoginModal] = useState<boolean>(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState<boolean>(false);
  const [showTypographyModal, setShowTypographyModal] = useState<boolean>(false);
  const [showEmergencyModal, setShowEmergencyModal] = useState<boolean>(false);
  const [evacuationActive, setEvacuationActive] = useState<boolean>(false);
  const [isFirebaseConnected, setIsFirebaseConnected] = useState<boolean>(false);
  const [isAlarmActive, setIsAlarmActive] = useState<boolean>(false);
  const [isLightActive, setIsLightActive] = useState<boolean>(false);
  const [, setDismissEmergencyBanner] = useState<boolean>(false);
  const [thresholdRevision, setThresholdRevision] = useState(0);
  const [showMeasurementDetails, setShowMeasurementDetails] = useState(false);
  const [liveUsbReadings, setLiveUsbReadings] = useState<LiveUsbReadings | null>(null);
  const [usbLevel, setUsbLevel] = useState<UsbLevel | null>(null);
  const [usbCriticalPending, setUsbCriticalPending] = useState(
    () => sessionStorage.getItem('minesafe-usb-critical-pending') === 'true'
  );
  useEffect(() => {
    sessionStorage.setItem('minesafe-usb-critical-pending', String(usbCriticalPending));
  }, [usbCriticalPending]);
  useEffect(() => {
    const unlockAudio = () => soundAlert.unlockAudio();
    window.addEventListener('click', unlockAudio, { once: true });
    return () => window.removeEventListener('click', unlockAudio);
  }, []);
  const [isDrillActive, setIsDrillActive] = useState<boolean>(false);
  const [drillType, setDrillType] = useState<DrillType | null>(null);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [catalogDevices, setCatalogDevices] = useState<RegisteredDeviceConfig[]>([]);
  const [previewTextScalePct, setPreviewTextScalePct] = useState<number | null>(null);
  const [previewTypography, setPreviewTypography] = useState<TypographySettings | null>(null);
  const [localTypographyOverride, setLocalTypographyOverride] = useState<TypographySettings | null>(() => {
    try {
      const raw = localStorage.getItem('minesafe_user_typography_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return {
        textScalePct: clampTextScalePct(parsed?.textScalePct),
        titleScalePct: clampTitleScalePct(parsed?.titleScalePct),
        subtitleScalePct: clampSubtitleScalePct(parsed?.subtitleScalePct),
        smallTextScalePct: clampSmallTextScalePct(parsed?.smallTextScalePct),
      };
    } catch {
      return null;
    }
  });
  const [alarmFeedback, setAlarmFeedback] = useState<{ message: string; tone: 'error' | 'success' } | null>(null);
  const [securityAuditEvents, setSecurityAuditEvents] = useState<SecurityAuditEvent[]>([]);
  const [cybersecurityIncidents, setCybersecurityIncidents] = useState<CybersecurityIncident[]>([]);
  const [legalModalTab, setLegalModalTab] = useState<LegalDocumentTab | null>(null);
  const [consentSubmitting, setConsentSubmitting] = useState<boolean>(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [inactivityWarningOpen, setInactivityWarningOpen] = useState<boolean>(false);
  const [inactivitySecondsLeft, setInactivitySecondsLeft] = useState<number>(
    Math.floor(INACTIVITY_WARNING_MS / 1000)
  );
  const lastActivityRef = React.useRef<number>(Date.now());
  const inactivityLoggedOutRef = React.useRef<boolean>(false);

  const [authSessionUid, setAuthSessionUid] = useState<string>(() => auth.currentUser?.uid || '');
  const [authSessionReady, setAuthSessionReady] = useState<boolean>(() => Boolean(auth.currentUser));
  const [telemetryReconnectNonce, setTelemetryReconnectNonce] = useState<number>(0);
  const [experimentalBenchV2, setExperimentalBenchV2] = useState<ExperimentalBenchV2State>(() =>
    createInitialExperimentalBenchV2State(canAccessExperimentalBenchDevice(authenticatedUser))
  );

  useEffect(() => {
    setCurrentUser(authenticatedUser);
  }, [authenticatedUser]);

  // Asegurar que todas las suscripciones RTDB inicien después de confirmar la sesión Firebase Auth
  useEffect(() => {
    startServerTimeOffsetSync();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      syncAuthStateIntoBenchDiagnostics(fbUser);
      setAuthSessionUid(fbUser?.uid || '');
      setAuthSessionReady(true);
    });
    return () => unsub();
  }, []);

  const handleReconnectTelemetry = useCallback(() => {
    setTelemetryReconnectNonce((prev) => prev + 1);
  }, []);

  const handleToggleTheme = onToggleTheme;

  const [alarmShutdownState, setAlarmShutdownState] = useState<
    'idle' | 'sending' | 'waiting_ack' | 'confirmed' | 'no_ack'
  >('idle');
  const shutdownAckUnsubRef = React.useRef<(() => void) | null>(null);
  const shutdownAckTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearShutdownAckWatchers = useCallback(() => {
    if (shutdownAckUnsubRef.current) {
      shutdownAckUnsubRef.current();
      shutdownAckUnsubRef.current = null;
    }
    if (shutdownAckTimerRef.current) {
      clearTimeout(shutdownAckTimerRef.current);
      shutdownAckTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearShutdownAckWatchers();
  }, [clearShutdownAckWatchers]);

  useEffect(() => {
    if (isAlarmActive || isDrillActive) {
      setAlarmShutdownState('idle');
    }
  }, [isAlarmActive, isDrillActive]);

  const showAlarmFeedback = useCallback((message: string, tone: 'error' | 'success') => {
    setAlarmFeedback({ message, tone });
    setTimeout(() => {
      setAlarmFeedback((prev) => (prev?.message === message ? null : prev));
    }, tone === 'error' ? 12000 : 8000);
  }, []);

  // Keep timeout ref synchronized with SuperAdmin platform metrics
  timeoutSecondsRef.current = platformConfig.metrics.gatewayTimeoutSeconds || 20;

  // Escala tipográfica granular (Títulos, Subtítulos, Textos en general y Etiquetas)
  const globalTypography = useMemo<TypographySettings>(
    () => ({
      textScalePct: clampTextScalePct(platformConfig.appearance?.textScalePct),
      titleScalePct: clampTitleScalePct(platformConfig.appearance?.titleScalePct),
      subtitleScalePct: clampSubtitleScalePct(platformConfig.appearance?.subtitleScalePct),
      smallTextScalePct: clampSmallTextScalePct(platformConfig.appearance?.smallTextScalePct),
    }),
    [platformConfig.appearance]
  );

  const effectiveTypography = useMemo<TypographySettings>(() => {
    if (previewTypography) {
      return {
        textScalePct: clampTextScalePct(previewTypography.textScalePct),
        titleScalePct: clampTitleScalePct(previewTypography.titleScalePct),
        subtitleScalePct: clampSubtitleScalePct(previewTypography.subtitleScalePct),
        smallTextScalePct: clampSmallTextScalePct(previewTypography.smallTextScalePct),
      };
    }
    if (previewTextScalePct !== null) {
      return {
        ...globalTypography,
        textScalePct: clampTextScalePct(previewTextScalePct),
      };
    }
    if (localTypographyOverride) {
      return localTypographyOverride;
    }
    return globalTypography;
  }, [previewTypography, previewTextScalePct, localTypographyOverride, globalTypography]);

  const effectiveTextScalePct = effectiveTypography.textScalePct;
  const isCustomTypographyActive =
    effectiveTypography.textScalePct !== 100 ||
    effectiveTypography.titleScalePct !== 100 ||
    effectiveTypography.subtitleScalePct !== 100 ||
    effectiveTypography.smallTextScalePct !== 100;

  const handleLocalTypographyChange = useCallback((next: TypographySettings) => {
    const normalized: TypographySettings = {
      textScalePct: clampTextScalePct(next.textScalePct),
      titleScalePct: clampTitleScalePct(next.titleScalePct),
      subtitleScalePct: clampSubtitleScalePct(next.subtitleScalePct),
      smallTextScalePct: clampSmallTextScalePct(next.smallTextScalePct),
    };
    setLocalTypographyOverride(normalized);
    try {
      localStorage.setItem('minesafe_user_typography_v1', JSON.stringify(normalized));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const handleResetTypographyToGlobal = useCallback(() => {
    setLocalTypographyOverride(null);
    setPreviewTypography(null);
    setPreviewTextScalePct(null);
    try {
      localStorage.removeItem('minesafe_user_typography_v1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleSaveGlobalTypography = useCallback(
    async (next: TypographySettings) => {
      if (currentUser.role !== 'superadmin') return;
      const updatedConfig: PlatformConfig = {
        ...platformConfig,
        appearance: {
          ...platformConfig.appearance,
          textScalePct: clampTextScalePct(next.textScalePct),
          titleScalePct: clampTitleScalePct(next.titleScalePct),
          subtitleScalePct: clampSubtitleScalePct(next.subtitleScalePct),
          smallTextScalePct: clampSmallTextScalePct(next.smallTextScalePct),
        },
      };
      await savePlatformConfig(updatedConfig, currentUser);
      setPlatformConfig(updatedConfig);
      // Clear local override so global config stays the single source of truth
      setLocalTypographyOverride(null);
      setPreviewTypography(null);
      setPreviewTextScalePct(null);
      try {
        localStorage.removeItem('minesafe_user_typography_v1');
      } catch {
        // ignore
      }
    },
    [currentUser, platformConfig]
  );

  useEffect(() => {
    const root = document.documentElement;
    const anyScaled =
      effectiveTypography.textScalePct !== 100 ||
      effectiveTypography.titleScalePct !== 100 ||
      effectiveTypography.subtitleScalePct !== 100 ||
      effectiveTypography.smallTextScalePct !== 100;

    if (!anyScaled) {
      root.style.fontSize = '';
      root.style.removeProperty('--ms-text-scale');
      root.style.removeProperty('--ms-title-scale');
      root.style.removeProperty('--ms-subtitle-scale');
      root.style.removeProperty('--ms-small-scale');
      root.removeAttribute('data-text-scaled');
    } else {
      root.style.fontSize = '';
      root.style.setProperty('--ms-text-scale', (effectiveTypography.textScalePct / 100).toFixed(3));
      root.style.setProperty('--ms-title-scale', (effectiveTypography.titleScalePct / 100).toFixed(3));
      root.style.setProperty('--ms-subtitle-scale', (effectiveTypography.subtitleScalePct / 100).toFixed(3));
      root.style.setProperty('--ms-small-scale', (effectiveTypography.smallTextScalePct / 100).toFixed(3));
      root.setAttribute('data-text-scaled', 'true');
    }
    return () => {
      root.style.fontSize = '';
      root.style.removeProperty('--ms-text-scale');
      root.style.removeProperty('--ms-title-scale');
      root.style.removeProperty('--ms-subtitle-scale');
      root.style.removeProperty('--ms-small-scale');
      root.removeAttribute('data-text-scaled');
    };
  }, [effectiveTypography, effectiveTextScalePct]);

  // Multi-organization scoping: SuperAdmin can switch any org or inspect all ('all');
  // Admins can switch between their primary org and organizations they created/own.
  const effectiveOrgId = resolveEffectiveOrgId(currentUser, activeOrganizationId, organizations);
  const labKey = `minesafe-lab-log:${authSessionUid || currentUser.id}:${effectiveOrgId}`;
  const [labState, setLabState] = useState<{ key: string; log: LabLog }>(() => ({ key: labKey, log: readLabLog(labKey) }));
  const labLog = labState.key === labKey ? labState.log : emptyLabLog;
  const [labStorageError, setLabStorageError] = useState(false);
  useEffect(() => {
    setLabState(previous => previous.key === labKey ? previous : { key: labKey, log: readLabLog(labKey) });
    setLabStorageError(false);
  }, [labKey]);
  useEffect(() => {
    if (labState.key !== labKey) return;
    try { localStorage.setItem(labKey, JSON.stringify(labState.log)); setLabStorageError(false); }
    catch { setLabStorageError(true); }
  }, [labKey, labState]);
  const handleLabReading = useCallback((sample: LabSample, level: UsbLevel, details: string[]) => {
    setLabState(previous => {
      const log = previous.key === labKey ? previous.log : readLabLog(labKey);
      const next = recordLabReading(log, sample, level, details);
      return next === log && previous.key === labKey ? previous : { key: labKey, log: next };
    });
  }, [labKey]);
  const documentLabAlert = useCallback((id: string, description: string) => {
    if (currentUser.role === 'operador' || !description.trim()) return;
    setLabState(previous => previous.key !== labKey ? previous : { ...previous, log: {
      ...previous.log,
      alerts: previous.log.alerts.map(alert => alert.id === id
        ? { ...alert, documentation: { text: description.trim(), by: currentUser.name, time: Date.now() } } : alert),
    } });
  }, [currentUser.name, currentUser.role, labKey]);
  const pendingLabAlert = labLog.alerts.find(alert => !alert.closed);
  const labCriticalPending = pendingLabAlert?.level === 'critico' || (usbCriticalPending && !labLog.criticalEpisodeResolved);
  const criticalLabDetails = pendingLabAlert?.level === 'critico' ? pendingLabAlert.details : [];
  const canResolveLab = currentUser.role !== 'operador';
  const resolveLabAlert = useCallback((id: string | undefined, note: string) => {
    if (!canResolveLab) return;
    const closed = { time: Date.now(), by: currentUser.name, note };
    setLabState(previous => {
      if (previous.key !== labKey) return previous;
      const log = resolveLabIncident(previous.log, id, closed, usbLevel);
      return log === previous.log ? previous : { ...previous, log };
    });
    setUsbCriticalPending(false);
  }, [canResolveLab, currentUser.name, labKey, usbLevel]);
  const handleLabLevel = useCallback((level: UsbLevel | null) => {
    setUsbLevel(level);
    if (level && level !== 'critico' && level !== 'sin_datos') {
      setLabState(previous => previous.key === labKey && previous.log.criticalEpisodeResolved
        ? { ...previous, log: { ...previous.log, criticalEpisodeResolved: false } } : previous);
    }
  }, [labKey]);
  const setLabCriticalPending = useCallback((pending: boolean) => {
    if (pending) {
      if (!labLog.criticalEpisodeResolved) setUsbCriticalPending(true);
    } else {
      resolveLabAlert(pendingLabAlert?.id, 'Resolución manual desde el laboratorio local.');
    }
  }, [labLog.criticalEpisodeResolved, pendingLabAlert?.id, resolveLabAlert]);

  const matchesOrg = useCallback(
    (orgId?: string) => {
      if (orgId === UNASSIGNED_DEVICE_ORG_ID) return false;
      return effectiveOrgId === 'all' || (orgId || DEFAULT_ORGANIZATION.id) === effectiveOrgId;
    },
    [effectiveOrgId]
  );

  const mergedRegisteredDevices = useMemo<RegisteredDeviceConfig[]>(() => {
    const byId = new Map<string, RegisteredDeviceConfig>();
    (platformConfig.registeredDevices || DEFAULT_PLATFORM_CONFIG.registeredDevices).forEach((d) =>
      byId.set(d.id, d)
    );
    catalogDevices.forEach((d) => byId.set(d.id, d));
    return Array.from(byId.values());
  }, [platformConfig.registeredDevices, catalogDevices]);

  const scopedDeviceIdsKey = useMemo(() => {
    const regList = mergedRegisteredDevices;
    const ids = regList
      .filter((r) => isDeviceVisibleToUser(r, currentUser, effectiveOrgId))
      .map((r) => r.id);
    if (currentUser?.assignedDeviceCode) {
      const assignedReg = regList.find((r) => r.id === currentUser.assignedDeviceCode);
      if (!assignedReg || !isDeviceBlocked(assignedReg)) {
        ids.push(currentUser.assignedDeviceCode);
      }
    }
    if (ids.length === 0 && (effectiveOrgId === 'all' || effectiveOrgId === DEFAULT_ORGANIZATION.id)) {
      const defaultReg = regList.find((r) => r.id === 'device_38A839E81F84');
      if (!defaultReg || !isDeviceBlocked(defaultReg)) {
        ids.push('device_38A839E81F84');
      }
    }
    return Array.from(new Set(ids)).sort().join(',');
  }, [mergedRegisteredDevices, currentUser, effectiveOrgId]);

  const subscriptionScope = useMemo<RTDBSubscriptionScope>(
    () => ({
      role: currentUser?.role,
      uid: currentUser?.id,
      authUid: authSessionUid || undefined,
      organizationId: effectiveOrgId,
      deviceIds: scopedDeviceIdsKey ? scopedDeviceIdsKey.split(',').filter(Boolean) : [],
    }),
    [currentUser?.role, currentUser?.id, authSessionUid, effectiveOrgId, scopedDeviceIdsKey]
  );

  const recomputeDevicesFromRaw = useCallback(() => {
    const raw = rawDevicesRef.current || {};
    const keys = Object.keys(raw);
    if (keys.length === 0) {
      setDevices([]);
      return;
    }
    const timeout = timeoutSecondsRef.current || 20;
    const serverNowMs = getEstimatedServerNowMs();
    const mapped = keys.map((key) => mapRTDBDeviceToSensorDevice(key, raw[key], timeout, serverNowMs));
    setDevices(mapped);
    mapped.forEach((dev) => {
      recordTelemetryHistoryPoint(dev).catch(() => {});
    });
  }, []);

  // Suscripción global de plataforma + chequeo periódico de latencia de dispositivos
  useEffect(() => {
    let unsubPlatform: (() => void) | null = null;

    const staleCheckInterval = setInterval(recomputeDevicesFromRaw, 2000);

    unsubPlatform = subscribeToPlatformConfig((cfg) => {
      setPlatformConfig(cfg);
      timeoutSecondsRef.current = cfg.metrics.gatewayTimeoutSeconds || 20;
      recomputeDevicesFromRaw();
    });

    return () => {
      clearInterval(staleCheckInterval);
      if (unsubPlatform) unsubPlatform();
      soundAlert.stopContinuousAlarm();
      rawDevicesRef.current = {};
      alertsRef.current = [];
      alertEngine.clearActiveIncidents();
    };
  }, [recomputeDevicesFromRaw]);

  // Suscripción a umbrales acotada por rol y dispositivos de la organización activa
  useEffect(() => {
    const unsubThresholds = subscribeToAllThresholdConfigs((configs) => {
      if (configs.global) {
        alertEngine.setGlobalConfig(configs.global);
      }
      Object.entries(configs).forEach(([id, cfg]) => {
        if (id !== 'global') {
          alertEngine.setDeviceConfig(id, cfg);
        }
      });
      setThresholdRevision(v => v + 1);
    }, subscriptionScope, (statuses) => {
      alertEngine.setThresholdReadStatuses(statuses);
      setThresholdRevision(v => v + 1);
    });

    return () => {
      unsubThresholds();
    };
  }, [subscriptionScope]);

  // Verificación acotada de conexión (.info/connected + testConnection) y suscripción aislada por organización a simulacros
  useEffect(() => {
    let cancelled = false;
    const unsubConn = subscribeToRTDBConnectionState((connected) => {
      if (!cancelled) {
        setIsFirebaseConnected(connected);
      }
    });

    testConnection(subscriptionScope)
      .then((connected) => {
        if (!cancelled && connected) setIsFirebaseConnected(true);
      })
      .catch(() => {});

    const drillOrgId = effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId;
    let hadManualControl = false;
    const unsubManual = subscribeToManualAlarm(drillOrgId, control => {
      if (control?.active) {
        hadManualControl = true;
        setIsAlarmActive(true); // orden persistente; el reporte del nodo confirma su estado físico
        setEvacuationActive(control.kind === 'real' && control.confirmed === true);
        setDismissEmergencyBanner(false);
      } else if (hadManualControl) {
        hadManualControl = false;
        setEvacuationActive(false);
        setIsAlarmActive(false);
        setIsLightActive(false);
      }
    });
    const unsubDrill = subscribeToRTDBDrill((drillState) => {
      if (drillState.active) {
        setIsDrillActive(true);
        setDrillType((drillState.type as DrillType) || 'gas_critico');
        setIsAlarmActive(true);
        setIsLightActive(true);
        setDismissEmergencyBanner(false);
      } else {
        setIsDrillActive(false);
        setDrillType(null);
      }
    }, drillOrgId);

    return () => {
      cancelled = true;
      unsubConn();
      unsubDrill();
      unsubManual();
    };
  }, [subscriptionScope, effectiveOrgId]);

  // Suscripción a bitácora de auditoría ISO 27001 e incidentes Ley 21.663 (SuperAdmin / Admin MineSafe)
  useEffect(() => {
    if (!canViewSecurityAuditTab(currentUser)) {
      setSecurityAuditEvents([]);
      setCybersecurityIncidents([]);
      return;
    }
    const unsubAudit = subscribeToSecurityAuditEvents(setSecurityAuditEvents, currentUser);
    const unsubIncidents = subscribeToCybersecurityIncidents(setCybersecurityIncidents, currentUser);
    return () => {
      unsubAudit();
      unsubIncidents();
    };
  }, [currentUser?.id, currentUser?.role, currentUser?.status]);

  // Suscripciones operativas en RTDB estrictamente acotadas por rol, organización y sesión Auth lista
  useEffect(() => {
    if (!authSessionReady) {
      return;
    }
    const unsubDevices = subscribeToRTDBDevicesRaw((incoming) => {
      rawDevicesRef.current = incoming || {};
      setIsFirebaseConnected(true);
      recomputeDevicesFromRaw();
    }, subscriptionScope);

    const unsubAlertEvents = subscribeToAlertEvents((events) => {
      setAlertEvents(events);
    }, subscriptionScope);

    const unsubOrgs = subscribeToRTDBOrganizations((orgs) => {
      setOrganizations(orgs);
    }, subscriptionScope);

    const unsubAssignments = subscribeToRTDBAssignments((remoteAssigns) => {
      if (remoteAssigns && remoteAssigns.length > 0) {
        setAssignments(remoteAssigns);
      } else {
        setAssignments([]);
      }
    }, subscriptionScope);

    const unsubUsers = subscribeToRTDBUsers((remoteUsers) => {
      if (remoteUsers && remoteUsers.length > 0) {
        setUsersList(remoteUsers);
        setCurrentUser((prev) => {
          const updated = remoteUsers.find(
            (u) => u.id === prev.id || u.email.toLowerCase() === prev.email.toLowerCase()
          );
          if (!updated) return prev;
          if (updated.status === 'inactivo') {
            onLogoutRequest().catch(() => {});
            return prev;
          }
          return updated;
        });
      } else if (subscriptionScope.role === 'operador' || subscriptionScope.role === 'supervisor') {
        setUsersList([]);
      }
    }, subscriptionScope);

    const unsubRentals = subscribeToRTDBRentals((remoteRentals) => {
      if (remoteRentals && remoteRentals.length > 0) {
        setRentals(remoteRentals);
      } else {
        setRentals([]);
      }
    }, subscriptionScope);

    const unsubAlerts = subscribeToRTDBAlerts((remoteAlerts) => {
      // MS-09: Never overwrite real RTDB alerts with mock INITIAL_ALERTS data.
      alertEngine.syncExistingActiveAlerts(remoteAlerts);
      setAlerts(remoteAlerts);
    }, subscriptionScope, (dismissedAlerts) => {
      dismissedAlerts.forEach((dismissed) => {
        if (!processedDismissedAlertIdsRef.current.has(dismissed.id)) {
          processedDismissedAlertIdsRef.current.add(dismissed.id);
          alertEngine.markIncidentManuallyResolved(dismissed);
        }
      });
    });

    const unsubSites = subscribeToRTDBSites((remoteSites) => {
      const targetOrgId = subscriptionScope.organizationId || DEFAULT_ORGANIZATION.id;
      const allowPrincipalPresets =
        remoteSites.length === 0 &&
        (targetOrgId === 'all' || targetOrgId === DEFAULT_ORGANIZATION.id);
      setSites((prev) => {
        const otherOrgSites =
          targetOrgId === 'all'
            ? []
            : prev.filter((s) => (s.organizationId || DEFAULT_ORGANIZATION.id) !== targetOrgId);
        const baseCurrent = allowPrincipalPresets ? MINING_SITES : [];
        const currentOrgSites = mergeMiningSites(baseCurrent, remoteSites);
        const merged = [...otherOrgSites, ...currentOrgSites];
        const nextScoped =
          targetOrgId === 'all'
            ? merged
            : merged.filter((s) => (s.organizationId || DEFAULT_ORGANIZATION.id) === targetOrgId);
        setCurrentSite((curr) =>
          resolveScopedCurrentSite(nextScoped, curr.id, targetOrgId)
        );
        return merged;
      });
    }, subscriptionScope);

    const unsubCrews = subscribeToRTDBCrews((remoteCrews) => {
      const targetOrgId = subscriptionScope.organizationId || DEFAULT_ORGANIZATION.id;
      const cachedForScope = loadCachedCrews().filter((c) =>
        targetOrgId === 'all'
          ? true
          : (c.organizationId || DEFAULT_ORGANIZATION.id) === targetOrgId
      );
      setCrews((prev) => {
        const otherOrgCrews =
          targetOrgId === 'all'
            ? []
            : prev.filter((c) => (c.organizationId || DEFAULT_ORGANIZATION.id) !== targetOrgId);
        const mergedCurrent = mergeMiningCrews(cachedForScope, remoteCrews);
        return [...otherOrgCrews, ...mergedCurrent];
      });
    }, subscriptionScope);

    const unsubCatalog = subscribeToDeviceCatalog((remoteCatalog) => {
      setCatalogDevices(remoteCatalog);
    }, subscriptionScope);

    return () => {
      unsubDevices();
      unsubCatalog();
      unsubAlertEvents();
      unsubOrgs();
      unsubAssignments();
      unsubUsers();
      unsubRentals();
      unsubAlerts();
      unsubSites();
      unsubCrews();
    };
  }, [authSessionReady, subscriptionScope, recomputeDevicesFromRaw, onLogoutRequest, telemetryReconnectNonce]);

  // P094: Suscripción exclusiva y aislada para equipo experimental de banco (device_38A839E81F84_V2)
  // Solo inicia tras confirmar Firebase Auth y exclusivamente para roles autorizados (SuperAdmin / Admin MineSafe).
  useEffect(() => {
    if (!authSessionReady) return;
    if (!canAccessExperimentalBenchDevice(currentUser)) {
      setExperimentalBenchV2(createInitialExperimentalBenchV2State(false));
      return;
    }
    const unsubV2 = subscribeToExperimentalBenchV2(
      setExperimentalBenchV2,
      currentUser,
      timeoutSecondsRef.current
    );
    return () => unsubV2();
  }, [authSessionReady, currentUser?.role, currentUser?.status, telemetryReconnectNonce]);

  // Lista controlada de dispositivos visibles (filtrada además por organización activa y excluyendo inventario sin asignar)
  const visibleDevices = useMemo<SensorDevice[]>(() => {
    const rtdbMap = new Map<string, SensorDevice>(devices.map((d) => [d.id, d]));
    const regList = mergedRegisteredDevices;
    const siteById = new Map(sites.map((s) => [s.id, s]));
    const siteByNameNorm = new Map(sites.map((s) => [s.name.trim().toLowerCase(), s]));

    const resolveCanonicalSite = (rawSiteId?: string, rawSiteName?: string) => {
      const cleanId = rawSiteId?.trim();
      const cleanName = rawSiteName?.trim();
      if (cleanId) {
        const found = siteById.get(cleanId);
        return {
          siteId: found?.id || cleanId,
          siteName: cleanName || found?.name,
        };
      }
      if (cleanName) {
        const found = siteByNameNorm.get(cleanName.toLowerCase());
        return {
          siteId: found?.id,
          siteName: found?.name || cleanName,
        };
      }
      return { siteId: undefined, siteName: undefined };
    };

    const buildFromRegistry = (reg: typeof regList[number]): SensorDevice => {
      const existing = rtdbMap.get(reg.id);
      const resolvedOrg = isUnassignedDeviceOrg(reg.organizationId)
        ? UNASSIGNED_DEVICE_ORG_ID
        : reg.organizationId || existing?.organizationId || DEFAULT_ORGANIZATION.id;
      const explicitlyWithoutSite =
        !reg.siteId &&
        !reg.siteName &&
        (reg.assignmentStatus === 'en_inventario' || reg.assignmentStatus === 'asignado_empresa');
      const resolvedSite = explicitlyWithoutSite
        ? { siteId: undefined, siteName: undefined }
        : resolveCanonicalSite(reg.siteId || existing?.siteId, reg.siteName || existing?.siteName);

      const regIsSimulated = isSimulatedDevice(reg) || isSimulatedDevice(existing);
      const regModoBanco = Boolean(reg.modo_banco || existing?.modoBanco || regIsSimulated);

      if (existing) {
        return {
          ...existing,
          organizationId: resolvedOrg,
          organizationName: reg.organizationName || existing.organizationName,
          assignmentStatus: reg.assignmentStatus || existing.assignmentStatus,
          name: reg.name || existing.name,
          siteId: resolvedSite.siteId,
          siteName: resolvedSite.siteName,
          crewId: reg.crewId || existing.crewId,
          crewName: reg.crewName || existing.crewName,
          sectorId: reg.sectorId || existing.sectorId,
          sectorName: reg.sectorName || existing.sectorName,
          deviceCategory: reg.category,
          parentGatewayId: reg.parentGatewayId || existing.parentGatewayId,
          gatewayId: reg.gatewayId || existing.gatewayId || reg.parentGatewayId,
          localIp: reg.localIp || existing.localIp,
          blocked: isDeviceBlocked(reg),
          enabled: !isDeviceBlocked(reg),
          blockedAt: reg.blockedAt ?? existing.blockedAt,
          blockedBy: reg.blockedBy ?? existing.blockedBy,
          assignedUserIds: reg.assignedUserIds ?? existing.assignedUserIds,
          sharedOrganizationIds: reg.sharedOrganizationIds ?? existing.sharedOrganizationIds,
          sharedWithAllAssignedUsers: reg.sharedWithAllAssignedUsers ?? existing.sharedWithAllAssignedUsers,
          isSimulated: regIsSimulated,
          simulado: regIsSimulated,
          modoBanco: regModoBanco,
          sourcePath: existing.sourcePath || reg.sourcePath,
          telemetryOrigin: existing.telemetryOrigin || reg.telemetryOrigin,
          alarmaActiva: regIsSimulated || regModoBanco ? false : existing.alarmaActiva,
          type: reg.category === 'sensor' || reg.category === 'nodo' ? 'multigas_portatil' : 'estacion_fija',
        };
      }
      return {
        id: reg.id,
        code: reg.id,
        organizationId: resolvedOrg,
        organizationName: reg.organizationName,
        assignmentStatus: reg.assignmentStatus,
        name: reg.name,
        type: reg.category === 'sensor' || reg.category === 'nodo' ? 'multigas_portatil' : 'estacion_fija',
        siteId: resolvedSite.siteId,
        siteName: resolvedSite.siteName,
        crewId: reg.crewId,
        crewName: reg.crewName,
        sectorId: reg.sectorId || `sec-${reg.id}`,
        sectorName: reg.sectorName || 'Faena Minera',
        batteryPct: 0,
        batteryReported: false,
        signalStrength: 'sin_conexion',
        lastPing: 'En espera de telemetría',
        status: 'desconectado',
        assignedTo: '',
        lastUpdateServer: 0,
        gatewayOnline: false,
        alarmaActiva: false,
        deviceCategory: reg.category,
        parentGatewayId: reg.parentGatewayId,
        gatewayId: reg.gatewayId || reg.parentGatewayId,
        localIp: reg.localIp,
        isSimulated: regIsSimulated,
        simulado: regIsSimulated,
        modoBanco: regModoBanco,
        sourcePath: reg.sourcePath,
        telemetryOrigin: reg.telemetryOrigin,
        blocked: isDeviceBlocked(reg),
        enabled: !isDeviceBlocked(reg),
        blockedAt: reg.blockedAt,
        blockedBy: reg.blockedBy,
        assignedUserIds: reg.assignedUserIds,
        sharedOrganizationIds: reg.sharedOrganizationIds,
        sharedWithAllAssignedUsers: reg.sharedWithAllAssignedUsers,
        metrics: {
          temperatura: 0,
          humedad: 0,
          co2: 0,
          co: 0,
          ch4: 0,
          o2: 0,
          flujoAire: 0,
          ruido: 0,
          polvoPM: 0,
        },
      };
    };

    const primaryReg = regList.find((r) => r.id === INITIAL_SINGLE_DEVICE.id);
    const primaryBlocked = Boolean(primaryReg && isDeviceBlocked(primaryReg));
    const primaryLiveFallback =
      (!primaryBlocked ? rtdbMap.get(INITIAL_SINGLE_DEVICE.id) : undefined) ||
      devices.find((d) => isDeviceVisibleToUser(d, currentUser, effectiveOrgId)) ||
      (!primaryBlocked ? INITIAL_SINGLE_DEVICE : undefined);

    if (platformConfig.onlyShowRegisteredDevices) {
      const enabledRegs = regList.filter((r) =>
        isDeviceVisibleToUser(r, currentUser, effectiveOrgId)
      );
      const effectiveRegs =
        enabledRegs.length > 0
          ? enabledRegs
          : effectiveOrgId === 'all'
          ? regList.filter((r) => !isDeviceBlocked(r) && !isUnassignedDeviceOrg(r.organizationId)).slice(0, 1)
          : [];
      const mapped = effectiveRegs.map(buildFromRegistry);
      if (mapped.length > 0) return mapped;
      return primaryLiveFallback && (effectiveOrgId === 'all' || effectiveOrgId === DEFAULT_ORGANIZATION.id)
        ? [primaryLiveFallback]
        : [];
    }

    const regMap = new Map(regList.map((r) => [r.id, r]));
    const enrichedRTDB = devices.map((d) => {
      const reg = regMap.get(d.id);
      if (!reg) {
        const resolvedSite = resolveCanonicalSite(d.siteId, d.siteName);
        return {
          ...d,
          siteId: resolvedSite.siteId,
          siteName: resolvedSite.siteName,
        };
      }
      const resolvedOrg = isUnassignedDeviceOrg(reg.organizationId)
        ? UNASSIGNED_DEVICE_ORG_ID
        : reg.organizationId || d.organizationId || DEFAULT_ORGANIZATION.id;
      const explicitlyWithoutSite =
        !reg.siteId &&
        !reg.siteName &&
        (reg.assignmentStatus === 'en_inventario' || reg.assignmentStatus === 'asignado_empresa');
      const resolvedSite = explicitlyWithoutSite
        ? { siteId: undefined, siteName: undefined }
        : resolveCanonicalSite(reg.siteId || d.siteId, reg.siteName || d.siteName);
      const mergedIsSim = isSimulatedDevice(reg) || isSimulatedDevice(d);
      const mergedModoBanco = Boolean(reg.modo_banco || d.modoBanco || mergedIsSim);
      return {
        ...d,
        organizationId: resolvedOrg,
        organizationName: reg.organizationName || d.organizationName,
        assignmentStatus: reg.assignmentStatus || d.assignmentStatus,
        name: reg.name || d.name,
        siteId: resolvedSite.siteId,
        siteName: resolvedSite.siteName,
        crewId: reg.crewId || d.crewId,
        crewName: reg.crewName || d.crewName,
        sectorId: reg.sectorId || d.sectorId,
        sectorName: reg.sectorName || d.sectorName,
        deviceCategory: reg.category,
        parentGatewayId: reg.parentGatewayId || d.parentGatewayId,
        gatewayId: reg.gatewayId || d.gatewayId || reg.parentGatewayId,
        localIp: reg.localIp || d.localIp,
        isSimulated: mergedIsSim,
        simulado: mergedIsSim,
        modoBanco: mergedModoBanco,
        sourcePath: d.sourcePath || reg.sourcePath,
        telemetryOrigin: d.telemetryOrigin || reg.telemetryOrigin,
        alarmaActiva: mergedIsSim || mergedModoBanco ? false : d.alarmaActiva,
        blocked: isDeviceBlocked(reg),
        enabled: !isDeviceBlocked(reg),
        blockedAt: reg.blockedAt ?? d.blockedAt,
        blockedBy: reg.blockedBy ?? d.blockedBy,
        assignedUserIds: reg.assignedUserIds ?? d.assignedUserIds,
        sharedOrganizationIds: reg.sharedOrganizationIds ?? d.sharedOrganizationIds,
        sharedWithAllAssignedUsers: reg.sharedWithAllAssignedUsers ?? d.sharedWithAllAssignedUsers,
      };
    });
    const missingEnabled = regList
      .filter((r) => !isDeviceBlocked(r) && !rtdbMap.has(r.id) && isDeviceVisibleToUser(r, currentUser, effectiveOrgId))
      .map(buildFromRegistry);
    const combined = [...enrichedRTDB, ...missingEnabled].filter(
      (d) => !isExperimentalBenchDevice(d) && isDeviceVisibleToUser(d, currentUser, effectiveOrgId)
    );
    if (combined.length > 0) return combined;
    return primaryLiveFallback && (effectiveOrgId === 'all' || effectiveOrgId === DEFAULT_ORGANIZATION.id)
      ? [primaryLiveFallback]
      : [];
  }, [devices, mergedRegisteredDevices, sites, platformConfig.onlyShowRegisteredDevices, currentUser, effectiveOrgId]);

  const operationalVisibleDevices = useMemo<SensorDevice[]>(
    () => visibleDevices.filter((d) => !isExperimentalBenchDevice(d) && !isSimulatedDevice(d)),
    [visibleDevices]
  );

  // Mantener siempre un dispositivo activo válido dentro de los dispositivos visibles (priorizando operativos reales)
  useEffect(() => {
    if (visibleDevices.length === 0) {
      if (activeTelemetryDeviceId !== '') {
        setActiveTelemetryDeviceId('');
      }
      return;
    }
    if (!visibleDevices.some((d) => d.id === activeTelemetryDeviceId)) {
      const preferred = operationalVisibleDevices[0] || visibleDevices[0];
      setActiveTelemetryDeviceId(preferred.id);
    }
  }, [visibleDevices, operationalVisibleDevices, activeTelemetryDeviceId]);

  const handleReportRangeChange = useCallback((nextWindow: TelemetryRangeWindow) => {
    setTelemetryWindow((prev) =>
      prev.key === nextWindow.key &&
      Math.abs(prev.startMs - nextWindow.startMs) < 5000 &&
      Math.abs(prev.endMs - nextWindow.endMs) < 5000
        ? prev
        : nextWindow
    );
  }, []);

  // Paginación completa por cursor + cola viva en tiempo real para historial de telemetría
  useEffect(() => {
    if (!activeTelemetryDeviceId) {
      setTelemetryHistory([]);
      setIsHistoryLoading(false);
      setHistoryTruncated(false);
      setHistoryError(null);
      return;
    }

    let cancelled = false;
    setIsHistoryLoading(true);
    setHistoryError(null);
    setHistoryTruncated(false);

    fetchPaginatedTelemetryHistory(activeTelemetryDeviceId, {
      startMs: telemetryWindow.startMs,
      endMs: telemetryWindow.endMs,
    })
      .then((res) => {
        if (cancelled) return;
        setTelemetryHistory((prev) => {
          const merged = new Map<number, TelemetryHistoryPoint>();
          res.points.forEach((p) => merged.set(p.timestamp, p));
          prev
            .filter((p) => p.timestamp >= telemetryWindow.startMs && p.timestamp <= telemetryWindow.endMs)
            .forEach((p) => {
              if (!merged.has(p.timestamp)) merged.set(p.timestamp, p);
            });
          return Array.from(merged.values()).sort((a, b) => a.timestamp - b.timestamp);
        });
        setHistoryTruncated(res.truncated);
        setHistoryError(res.error);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setHistoryError(err?.message || 'Error cargando historial de telemetría.');
      })
      .finally(() => {
        if (!cancelled) setIsHistoryLoading(false);
      });

    const tailStart = Math.max(telemetryWindow.startMs, Date.now() - 2 * 3600 * 1000);
    const unsubHist = subscribeToTelemetryHistory(
      activeTelemetryDeviceId,
      {
        startMs: tailStart,
        endMs: telemetryWindow.endMs,
        limit: 300,
      },
      (tailPoints, meta) => {
        if (cancelled) return;
        if (meta?.error) {
          setHistoryError(meta.error);
          return;
        }
        setTelemetryHistory((prev) => {
          const map = new Map<number, TelemetryHistoryPoint>();
          prev.forEach((p) => map.set(p.timestamp, p));
          tailPoints.forEach((p) => map.set(p.timestamp, p));
          return Array.from(map.values())
            .filter((p) => p.timestamp >= telemetryWindow.startMs && p.timestamp <= telemetryWindow.endMs)
            .sort((a, b) => a.timestamp - b.timestamp);
        });
      }
    );

    return () => {
      cancelled = true;
      unsubHist();
    };
  }, [activeTelemetryDeviceId, telemetryWindow]);

  // Evaluar mediciones en tiempo real únicamente sobre los dispositivos operativos reales (aislando simulados y banco)
  useEffect(() => {
    if (operationalVisibleDevices.length > 0) {
      alertEngine.processAllDevices(operationalVisibleDevices);
    }
  }, [operationalVisibleDevices, thresholdRevision]);

  // Synchronize dashboard variables directly with the real active device from RTDB + real telemetry history
  useEffect(() => {
    const targetDev = visibleDevices.find(d => d.id === activeTelemetryDeviceId) || visibleDevices[0];
    const m = platformConfig.metrics;
    if (targetDev && targetDev.metrics) {
      const faultSet = new Set(targetDev.faultFields || []);
      const tempVal = faultSet.has('temperatura') ? 0 : targetDev.metrics.temperatura;
      const humVal = faultSet.has('humedad') ? 0 : targetDev.metrics.humedad;
      const coVal = faultSet.has('CO') ? 0 : targetDev.metrics.co;
      const pmVal = faultSet.has('PM2_5') ? 0 : targetDev.metrics.polvoPM;
      const airVal = targetDev.metrics.flujoAire;
      const batVal = targetDev.batteryPct;

      const recentHist = telemetryHistory.slice(-12);
      const formatTime = (ts: number) =>
        new Date(ts).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });

      const buildRealHistory = (
        extractor: (p: TelemetryHistoryPoint) => number | null,
        liveVal: number
      ) => {
        const valid = recentHist
          .map((p) => ({ ts: p.timestamp, v: extractor(p) }))
          .filter((item): item is { ts: number; v: number } => typeof item.v === 'number' && !Number.isNaN(item.v));
        if (valid.length > 0) {
          return valid.map((item) => ({ timestamp: formatTime(item.ts), value: Number(item.v.toFixed(1)) }));
        }
        return [{ timestamp: 'Actual', value: Number((liveVal || 0).toFixed(1)) }];
      };

      const isBench = targetDev.isBenchTelemetry === true;
      const coSaturated = coVal === 4095;
      const pmSaturated = pmVal === 4095;
      const pmDisplayVal =
        typeof targetDev.rawPM25 === 'number' && Number.isFinite(targetDev.rawPM25)
          ? Number(targetDev.rawPM25.toFixed(1))
          : pmVal;
      const initialAgeSeconds =
        targetDev.lastUpdateServer && targetDev.lastUpdateServer > 0
          ? Math.max(0, Math.floor((getEstimatedServerNowMs() - targetDev.lastUpdateServer) / 1000))
          : 0;

      setVariables([
        {
          id: 'temp',
          name: 'DHT11 — Temperatura',
          shortName: 'Temperatura',
          value: tempVal,
          unit: '°C',
          trend: !faultSet.has('temperatura') && tempVal >= m.tempPreventivo ? 'alza critica' : 'estable',
          status: faultSet.has('temperatura')
            ? 'desconectado'
            : tempVal >= m.tempCritico
            ? 'critico'
            : tempVal >= m.tempPreventivo
            ? 'advertencia'
            : 'normal',
          statusLabel: faultSet.has('temperatura')
            ? 'Sensor en Falla'
            : tempVal >= m.tempCritico
            ? 'Crítica'
            : tempVal >= m.tempPreventivo
            ? 'Alerta'
            : 'Estable',
          thresholdMin: m.tempMin,
          thresholdMax: m.tempPreventivo,
          lastUpdateSeconds: initialAgeSeconds,
          isSimulated: Boolean(targetDev.isSimulated),
          historical: buildRealHistory((p) => p.temperatura, tempVal),
        },
        {
          id: 'hum',
          name: 'DHT11 — Humedad',
          shortName: 'Humedad',
          value: humVal,
          unit: '%',
          trend: 'estable',
          status: faultSet.has('humedad')
            ? 'desconectado'
            : humVal >= m.humCritico
            ? 'critico'
            : humVal >= m.humPreventivo
            ? 'advertencia'
            : 'normal',
          statusLabel: faultSet.has('humedad')
            ? 'Sensor en Falla'
            : humVal >= m.humCritico
            ? 'Crítica'
            : humVal >= m.humPreventivo
            ? 'Elevada'
            : 'Normal',
          thresholdMin: m.humMin,
          thresholdMax: m.humCritico,
          lastUpdateSeconds: initialAgeSeconds,
          isSimulated: Boolean(targetDev.isSimulated),
          historical: buildRealHistory((p) => p.humedad, humVal),
        },
        {
          id: 'co2',
          name: 'MQ-2 — Gas (ADC)',
          shortName: 'Gas MQ-2',
          value: coVal,
          unit: 'ADC',
          trend:
            !faultSet.has('CO') && !coSaturated && !isBench && coVal >= m.coPreventivo
              ? 'alza critica'
              : 'estable',
          status: faultSet.has('CO')
            ? 'desconectado'
            : coSaturated
            ? 'advertencia'
            : isBench
            ? 'normal'
            : coVal >= m.coCritico
            ? 'critico'
            : coVal >= m.coAdvertencia
            ? 'advertencia'
            : coVal >= m.coPreventivo
            ? 'preventivo'
            : 'normal',
          statusLabel: faultSet.has('CO')
            ? 'Sensor en Falla'
            : coSaturated
            ? 'Saturación ADC'
            : isBench
            ? 'Banco (raw)'
            : coVal >= m.coCritico
            ? 'Crítico'
            : coVal >= m.coAdvertencia
            ? 'Advertencia'
            : coVal >= m.coPreventivo
            ? 'Preventivo'
            : 'Seguro',
          thresholdMin: 0,
          thresholdMax: m.coAdvertencia,
          lastUpdateSeconds: initialAgeSeconds,
          isSimulated: Boolean(targetDev.isSimulated),
          historical: buildRealHistory((p) => p.co, coVal),
        },
        {
          id: 'lux',
          name: 'PM2.5 — Partículas (estimación)',
          shortName: 'Polvo PM2.5',
          value: pmDisplayVal,
          unit: 'µg/m³',
          trend:
            !faultSet.has('PM2_5') && !pmSaturated && !isBench && pmDisplayVal >= m.pm25Preventivo
              ? 'alza critica'
              : 'estable',
          status: faultSet.has('PM2_5')
            ? 'desconectado'
            : pmSaturated
            ? 'advertencia'
            : isBench
            ? 'normal'
            : pmDisplayVal >= m.pm25Critico
            ? 'critico'
            : pmDisplayVal >= m.pm25Advertencia
            ? 'advertencia'
            : pmDisplayVal >= m.pm25Preventivo
            ? 'preventivo'
            : 'normal',
          statusLabel: faultSet.has('PM2_5')
            ? 'Sensor en Falla'
            : pmSaturated
            ? 'Saturación ADC'
            : isBench
            ? 'Banco OPEN-SMART'
            : pmDisplayVal >= m.pm25Critico
            ? 'Polvo Crítico'
            : pmDisplayVal >= m.pm25Preventivo
            ? 'Preventivo'
            : 'Norma OK',
          thresholdMin: 0,
          thresholdMax: m.pm25Advertencia,
          lastUpdateSeconds: initialAgeSeconds,
          isSimulated: Boolean(targetDev.isSimulated),
          historical: buildRealHistory((p) => p.pm25, pmDisplayVal),
        },
        {
          id: 'kwh',
          name: 'BATERÍA DISPOSITIVO IoT',
          shortName: 'Batería Sensor',
          value: batVal,
          unit: '%',
          trend: 'estable',
          status: batVal < m.batteryMin ? 'advertencia' : 'normal',
          statusLabel: batVal >= m.batteryMin ? 'Óptima' : 'Recargar',
          thresholdMin: m.batteryMin,
          thresholdMax: 100,
          lastUpdateSeconds: initialAgeSeconds,
          isSimulated: Boolean(targetDev.isSimulated),
          historical: [{ timestamp: 'Actual', value: batVal }],
        },
        {
          id: 'air_flow',
          name: 'FLUJO DE VENTILACIÓN',
          shortName: 'Ventilación',
          value: airVal,
          unit: 'm/s',
          trend: 'estable',
          status: airVal > 0 && airVal < m.airFlowMin ? 'critico' : 'normal',
          statusLabel: airVal === 0 ? 'Sin sensor flujo' : airVal < m.airFlowMin ? 'Flujo Insuficiente' : 'Circulación Activa',
          thresholdMin: m.airFlowMin,
          thresholdMax: m.airFlowMax,
          lastUpdateSeconds: initialAgeSeconds,
          isSimulated: Boolean(targetDev.isSimulated),
          historical: [{ timestamp: 'Actual', value: airVal }],
        },
      ]);
    } else {
      setVariables(createEmptyTelemetryVariables());
    }
  }, [visibleDevices, activeTelemetryDeviceId, platformConfig, telemetryHistory]);

  // Second counter for last updated
  useEffect(() => {
    const secTimer = setInterval(() => {
      setVariables((prev) =>
        prev.map((v) => ({
          ...v,
          lastUpdateSeconds: v.lastUpdateSeconds + 1,
        }))
      );
    }, 1000);

    return () => clearInterval(secTimer);
  }, []);

  // Handlers
  const handleRefreshData = useCallback(async () => {
    soundAlert.playFeedbackBeep();
    try {
      const res = await forceRefreshDevicesFromRTDB(timeoutSecondsRef.current || 20, subscriptionScope);
      rawDevicesRef.current = res.raw || {};
      setDevices(res.devices);
      setIsFirebaseConnected(true);
    } catch {
      // Fallback: zero jitter, keep real state and only reset timer indicator
    }
    setVariables((prev) =>
      prev.map((v) => ({
        ...v,
        lastUpdateSeconds: 0,
      }))
    );
  }, [subscriptionScope]);

  const getRelatedActiveAlertIds = useCallback((targetAlert?: SafetyAlert): string[] => {
    if (!targetAlert) return [];
    const sensorKey = (targetAlert.sensorId || '').trim().toLowerCase();
    const varKey = (targetAlert.variableName || '').trim().toLowerCase();
    return alertsRef.current
      .filter(
        (a) =>
          !a.resolved &&
          a.id !== targetAlert.id &&
          (a.sensorId || '').trim().toLowerCase() === sensorKey &&
          (a.variableName || '').trim().toLowerCase() === varKey
      )
      .map((a) => a.id);
  }, []);

  const handleAcknowledgeAlert = useCallback(async (alertId: string) => {
    if (currentUser?.role === 'operador') {
      showAlarmFeedback('Modo solo lectura: el usuario Operador solo puede ver datos y descripciones de alertas.', 'error');
      return;
    }
    soundAlert.playFeedbackBeep();
    const ackBy = currentUser?.name || 'Operador';
    const prevAlerts = alertsRef.current;
    const targetAlert = prevAlerts.find((a) => a.id === alertId);
    const relatedIds = getRelatedActiveAlertIds(targetAlert);
    const affectedIds = new Set([alertId, ...relatedIds]);

    affectedIds.forEach((id) => {
      processedDismissedAlertIdsRef.current.add(id);
      const alertObj = prevAlerts.find((a) => a.id === id);
      if (alertObj) {
        alertEngine.markIncidentManuallyResolved(alertObj);
      }
    });

    const targetOrgId = targetAlert?.organizationId || DEFAULT_ORGANIZATION.id;
    const hasOtherCriticalInOrg = prevAlerts.some(
      (a) =>
        !a.resolved &&
        !affectedIds.has(a.id) &&
        a.severity === 'critico' &&
        (a.organizationId || DEFAULT_ORGANIZATION.id) === targetOrgId
    );

    if (!hasOtherCriticalInOrg) {
      soundAlert.stopContinuousAlarm();
    }

    const nowMs = Date.now();
    setAlerts((prev) =>
      prev
        .filter((a) => !relatedIds.includes(a.id))
        .map((a) =>
          a.id === alertId
            ? {
                ...a,
                resolved: true,
                acknowledged: true,
                acknowledgedBy: ackBy,
                acknowledgedAt: nowMs,
                timestampMs: Math.max(a.timestampMs || 0, nowMs),
              }
            : a
        )
    );

    try {
      await acknowledgeAlertInRTDB(targetAlert || alertId, ackBy, relatedIds, {
        clearEmergencyIfNone: !hasOtherCriticalInOrg,
        organizationId: targetOrgId,
      });
      showAlarmFeedback(
        'Alarma reconocida y movida a Resueltas (sin descripción). Puedes agregar su bitácora después.',
        'success'
      );
    } catch (err: any) {
      setAlerts(prevAlerts);
      showAlarmFeedback(err?.message || 'Error al reconocer la alarma en Firebase RTDB.', 'error');
    }
  }, [currentUser, getRelatedActiveAlertIds, showAlarmFeedback]);

  const handleResolveAlert = useCallback(async (alertId: string) => {
    if (currentUser?.role === 'operador') {
      showAlarmFeedback('Modo solo lectura: el usuario Operador no puede resolver ni modificar alertas.', 'error');
      return;
    }
    soundAlert.playFeedbackBeep();
    const prevAlerts = alertsRef.current;
    const targetAlert = prevAlerts.find((a) => a.id === alertId);
    const relatedIds = getRelatedActiveAlertIds(targetAlert);
    const affectedIds = new Set([alertId, ...relatedIds]);

    const defaultDetails: AlertResolutionDetails = targetAlert?.resolutionDetails || {
      resolutionType: 'prueba_operativa',
      closingTitle: 'Cierre operativo de alerta',
      comment: 'Alerta verificada y marcada como resuelta desde la consola de seguridad.',
      correctiveActions: 'Verificación de condiciones ambientales en rango seguro.',
      resolvedBy: currentUser?.name || 'Supervisor de Turno',
      resolvedAt: new Date().toLocaleString('es-CL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    if (targetAlert) {
      alertEngine.markIncidentManuallyResolved(targetAlert);
    }

    setAlerts((prev) =>
      prev
        .filter((a) => !relatedIds.includes(a.id))
        .map((a) =>
          affectedIds.has(a.id)
            ? { ...a, resolved: true, acknowledged: true, resolutionDetails: defaultDetails }
            : a
        )
    );
    try {
      await resolveAlertInRTDB(targetAlert || alertId, defaultDetails, relatedIds);
    } catch (err: any) {
      setAlerts(prevAlerts);
      showAlarmFeedback(err?.message || 'Error al resolver alerta en Firebase RTDB.', 'error');
      throw err;
    }
  }, [currentUser, getRelatedActiveAlertIds, showAlarmFeedback]);

  const handleResolveAlertWithDetails = useCallback(async (alertId: string, details: AlertResolutionDetails) => {
    if (currentUser?.role === 'operador') {
      showAlarmFeedback('Modo solo lectura: el usuario Operador no puede editar ni cerrar bitácoras de alertas.', 'error');
      return;
    }
    soundAlert.playFeedbackBeep();
    const targetAlert = alertsRef.current.find((a) => a.id === alertId);
    const relatedIds = getRelatedActiveAlertIds(targetAlert);

    if (targetAlert) {
      alertEngine.markIncidentManuallyResolved(targetAlert);
    }

    await resolveAlertInRTDB(targetAlert || alertId, details, relatedIds);
    setAlerts((prev) =>
      prev
        .filter((a) => !relatedIds.includes(a.id))
        .map((a) =>
          a.id === alertId
            ? {
                ...a,
                resolved: true,
                acknowledged: true,
                resolutionDetails: details,
              }
            : a
        )
    );
    showAlarmFeedback('Alerta y bitácora de cierre guardadas sin duplicados.', 'success');
  }, [currentUser, getRelatedActiveAlertIds, showAlarmFeedback]);

  const handleSaveDrillDebrief = useCallback(async (record: DrillDebriefRecord) => {
    const orgId =
      record.organizationId ||
      (effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId);
    await saveDrillDebriefInRTDB({
      ...record,
      organizationId: orgId,
    });
  }, [effectiveOrgId]);


  const handleTriggerForcedVentilation = useCallback((sectorName: string) => {
    if (!currentUser || !isAnyAdminRole(currentUser.role)) {
      showAlarmFeedback('Acceso denegado: Solo Administrador o SuperAdmin puede activar ventilación forzada en sectores.', 'error');
      return;
    }
    const targetOrgId = currentSite.organizationId || (effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId);
    if (!isOrgAuthorizedForUser(currentUser, targetOrgId, organizations)) {
      showAlarmFeedback('Acceso denegado: No puedes modificar sectores de otra empresa.', 'error');
      return;
    }
    soundAlert.playFeedbackBeep();
    const updatedSite: MiningSite = {
      ...currentSite,
      activeSectors: currentSite.activeSectors.map((s) =>
        s.name.includes(sectorName) || sectorName.includes(s.name)
          ? { ...s, ventilationFanStatus: 'ventilacion_forzada' }
          : s
      ),
    };
    setCurrentSite(updatedSite);
    setSites((prev) => prev.map((site) => (site.id === updatedSite.id ? updatedSite : site)));
    saveSiteToRTDB(updatedSite).catch(() => {});
  }, [currentSite, currentUser, effectiveOrgId, organizations, showAlarmFeedback]);

  const handleSimulateGasSpike = useCallback(async (sensorId: string) => {
    if (!currentUser || !isAnyAdminRole(currentUser.role)) {
      showAlarmFeedback('Acceso denegado: Operadores y Supervisores no pueden simular alzas de gas.', 'error');
      return;
    }
    soundAlert.playCriticalAlert();
    const targetDev = visibleDevices.find(d => d.id === sensorId) || visibleDevices[0];
    if (!targetDev) return;

    const updatedDevice: SensorDevice = {
      ...targetDev,
      status: 'critico',
      rawCO: 1250,
      metrics: {
        ...targetDev.metrics,
        co: 52.8,
        temperatura: 31.4,
      },
    };

    setDevices((prev) =>
      prev.some(d => d.id === sensorId)
        ? prev.map(d => d.id === sensorId ? updatedDevice : d)
        : [...prev, updatedDevice]
    );

    const now = Date.now();
    // Create a new safety alert
    const newAlert: SafetyAlert = {
      id: `alt-${now}`,
      code: `ALT-SIM-${Math.floor(Math.random() * 900 + 100)}`,
      organizationId:
        targetDev.organizationId ||
        (effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId),
      title: 'Detección Crítica de Monóxido de Carbono (CO > 50 ppm)',
      severity: 'critico',
      variableName: 'Monóxido de Carbono (CO)',
      sensorId: sensorId,
      sensorCode: targetDev.code,
      sectorName: targetDev.sectorName,
      recordedValue: '52.8 ppm (1250 ADC)',
      safeLimit: '< 25.0 ppm',
      timestamp: new Date(now).toLocaleString('es-CL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      timestampMs: now,
      acknowledged: false,
      resolved: false,
      suggestedAction: 'Evacuar personal inmediatamente hacia zona segura y activar extractores al 100%.',
    };

    setAlerts((prev) => [newAlert, ...prev]);

    // Broadcast alert to Firebase RTDB so hardware ESP32 immediately reacts
    await broadcastAlertToRTDB(newAlert).catch((err: any) => {
      showAlarmFeedback(err?.message || 'Error al emitir alerta crítica hacia Firebase RTDB.', 'error');
    });
  }, [currentUser, visibleDevices, effectiveOrgId, showAlarmFeedback]);

  const handleResetSensor = useCallback(async (sensorId: string) => {
    if (!currentUser || !isAnyAdminRole(currentUser.role)) {
      showAlarmFeedback('Acceso denegado: Operadores y Supervisores no pueden restablecer nodos en RTDB.', 'error');
      return;
    }
    const targetDev = visibleDevices.find(d => d.id === sensorId);
    if (!targetDev) return;

    try {
      await resetGatewayDataInRTDB(sensorId, currentUser);
      soundAlert.playFeedbackBeep();
      const resetDevice: SensorDevice = {
        ...targetDev,
        status: 'normal',
        rawCO: 45,
        metrics: {
          ...targetDev.metrics,
          co: 8.5,
          temperatura: 22.4,
        },
      };

      setDevices((prev) =>
        prev.some(d => d.id === sensorId)
          ? prev.map(d => d.id === sensorId ? resetDevice : d)
          : [...prev, resetDevice]
      );
    } catch (err: any) {
      showAlarmFeedback(err?.message || 'Error al restablecer el nodo en Firebase RTDB.', 'error');
    }
  }, [currentUser, visibleDevices, showAlarmFeedback]);

  const collectPropagationDeviceIds = useCallback(
    (primaryGatewayId: string): string[] => {
      const gw = operationalVisibleDevices.find((d) => d.id === primaryGatewayId);
      const ids = new Set<string>([primaryGatewayId]);
      operationalVisibleDevices.forEach((d) => {
        if (d.parentGatewayId === primaryGatewayId) {
          ids.add(d.id);
        } else if (
          gw &&
          gw.sectorName &&
          d.sectorName &&
          d.sectorName.trim().toLowerCase() === gw.sectorName.trim().toLowerCase() &&
          (!gw.organizationId || !d.organizationId || gw.organizationId === d.organizationId)
        ) {
          ids.add(d.id);
        }
      });
      return filterOutExperimentalBenchDeviceIds(Array.from(ids));
    },
    [operationalVisibleDevices]
  );

  const handleToggleGatewayAlarm = useCallback(
    async (gatewayId: string, active: boolean, targetDeviceIds: string[]) => {
      const access = canControlMineAlarm(currentUser);
      if (!access.allowed) {
        showAlarmFeedback(
          access.reason ||
            'Acceso denegado: Solo la Administración de Empresa o MineSafe puede activar o apagar alarmas.',
          'error'
        );
        return;
      }

      const effectiveTargets = Array.from(
        new Set(targetDeviceIds.length > 0 ? targetDeviceIds : collectPropagationDeviceIds(gatewayId))
      );

      try {
        if (active) {
          await toggleGatewayAlarmInRTDB(gatewayId, true, currentUser, {
            targetDeviceIds: effectiveTargets,
          });
          soundAlert.setMuted(false);
          soundAlert.startContinuousAlarm();
          setIsAlarmActive(true);
          setIsLightActive(true);
          setDismissEmergencyBanner(false);
        } else {
          await shutdownAlarmCompletelyInRTDB(gatewayId, currentUser, {
            resetSensorBaselines: isDrillActive,
            organizationId: effectiveOrgId === 'all' ? currentUser.organizationId : effectiveOrgId,
            targetDeviceIds: effectiveTargets,
          });
          soundAlert.stopContinuousAlarm();
          soundAlert.playFeedbackBeep();
          setIsAlarmActive(false);
          setIsLightActive(false);
          setIsDrillActive(false);
          setDrillType(null);
          setEvacuationActive(false);
          setDismissEmergencyBanner(true);
        }

        const targetSet = new Set(effectiveTargets);
        setDevices((prev) =>
          prev.map((d) =>
            targetSet.has(d.id)
              ? { ...d, alarmaActiva: active }
              : d
          )
        );
      } catch (err: any) {
        showAlarmFeedback(err?.message || 'Error al propagar instrucción de alarma a los nodos.', 'error');
        throw err;
      }
    },
    [currentUser, collectPropagationDeviceIds, isDrillActive, effectiveOrgId, showAlarmFeedback]
  );

  const handleShutdownAlarmCompletely = useCallback(async (): Promise<boolean> => {
    const access = canControlMineAlarm(currentUser);
    if (!access.allowed) {
      showAlarmFeedback(
        access.reason ||
          'Acceso denegado: Solo la Administración de Empresa o MineSafe puede apagar la alarma.',
        'error'
      );
      return false;
    }

    const wasDrill = isDrillActive;
    const isGlobal = isGlobalMineSafeAdmin(currentUser.role);
    const activeOperational = operationalVisibleDevices.find((d) => d.id === activeTelemetryDeviceId);
    const targetId =
      activeOperational?.id ||
      operationalVisibleDevices[0]?.id ||
      (isGlobal ? PHYSICAL_NODE_DEVICE_ID : '') ||
      activeTelemetryDeviceId ||
      visibleDevices[0]?.id ||
      PHYSICAL_NODE_DEVICE_ID;

    const allTargetSet = new Set<string>(collectPropagationDeviceIds(targetId));
    operationalVisibleDevices.forEach((d) => {
      if (d.id) allTargetSet.add(d.id);
    });
    if (isGlobal) {
      allTargetSet.add(PHYSICAL_NODE_DEVICE_ID);
      devices.forEach((d) => {
        if (d.id && !isExperimentalBenchDevice(d) && !isSimulatedDevice(d)) {
          allTargetSet.add(d.id);
        }
      });
    }
    const propagationIds = filterOutExperimentalBenchDeviceIds(Array.from(allTargetSet));

    clearShutdownAckWatchers();
    setAlarmShutdownState('sending');

    try {
      await shutdownAlarmCompletelyInRTDB(targetId, currentUser, {
        resetSensorBaselines: false,
        organizationId: effectiveOrgId === 'all' ? currentUser.organizationId : effectiveOrgId,
        targetDeviceIds: propagationIds,
      });

      soundAlert.stopContinuousAlarm();
      soundAlert.playFeedbackBeep();
      setIsAlarmActive(false);
      setIsLightActive(false);
      setIsDrillActive(false);
      setDrillType(null);
      setEvacuationActive(false);
      setDismissEmergencyBanner(true);

      setAlerts(prev => prev.map(a => (!a.resolved ? { ...a, resolved: true, acknowledged: true } : a)));
      resolveActiveAlertsInRTDB(
        alertsRef.current.filter((a) => !a.resolved && a.id.startsWith('alt-')),
        'Alarma y señalización detenidas desde consola de administración.',
        currentUser.name || 'Administración'
      ).catch(() => {});

      const targetSummary = propagationIds.join(', ');
      setAlarmShutdownState('waiting_ack');
      showAlarmFeedback(
        `Comando APAGAR enviado a Firebase (${targetSummary}). Esperando confirmación PROCESADO_OFF del ESP32...`,
        'success'
      );

      shutdownAckUnsubRef.current = watchDeviceShutdownAck(propagationIds, (ackedId) => {
        if (shutdownAckTimerRef.current) {
          clearTimeout(shutdownAckTimerRef.current);
          shutdownAckTimerRef.current = null;
        }
        setAlarmShutdownState('confirmed');
        showAlarmFeedback(
          `Alarma apagada y confirmada por hardware (${ackedId}: PROCESADO_OFF).`,
          'success'
        );
      });

      shutdownAckTimerRef.current = setTimeout(() => {
        setAlarmShutdownState((prev) => {
          if (prev === 'waiting_ack') {
            showAlarmFeedback(
              `APAGAR guardado en Firebase (/dispositivos/${targetId}/comando_web), pero el ESP32 no respondió PROCESADO_OFF en 5s. Verifica Wi-Fi/Gateway, que el firmware escuche comando_web, o presiona BOOT en la placa.`,
              'error'
            );
            return 'no_ack';
          }
          return prev;
        });
      }, 5000);

      return true;
    } catch (err: any) {
      setAlarmShutdownState('idle');
      showAlarmFeedback(err?.message || 'Error al enviar comando de apagado de alarma.', 'error');
      return false;
    }
  }, [currentUser, isDrillActive, activeTelemetryDeviceId, operationalVisibleDevices, visibleDevices, devices, collectPropagationDeviceIds, effectiveOrgId, showAlarmFeedback, clearShutdownAckWatchers]);

  const handleResetPageLevels = useCallback(async () => {
    if (!currentUser || !isAnyAdminRole(currentUser.role)) {
      showAlarmFeedback('Acceso denegado: Operadores y Supervisores no pueden resetear niveles de página en RTDB.', 'error');
      return;
    }
    const dev = visibleDevices.find(d => d.id === activeTelemetryDeviceId) || visibleDevices[0];
    const hasActiveAlarm = Boolean(isAlarmActive || isDrillActive || dev?.alarmaActiva);
    if (hasActiveAlarm) {
      const isVerifiedSuper = currentUser?.role === 'superadmin' && await verifySuperAdminPrivileges(currentUser);
      if (!isVerifiedSuper) {
        showAlarmFeedback('Acción bloqueada: Solo el SuperAdministrador autenticado puede apagar o resetear una alarma activa.', 'error');
        return;
      }
    }

    try {
      if (dev?.id || activeTelemetryDeviceId) {
        await resetGatewayDataInRTDB(activeTelemetryDeviceId || dev?.id, currentUser);
      }
      soundAlert.playFeedbackBeep();
      soundAlert.stopContinuousAlarm();
      setIsAlarmActive(false);
      setIsLightActive(false);
      setIsDrillActive(false);
      setDrillType(null);
      setEvacuationActive(false);
      setDismissEmergencyBanner(true);

      setAlerts(prev => prev.map(a => (!a.resolved ? { ...a, resolved: true, acknowledged: true } : a)));
      setVariables(createEmptyTelemetryVariables());
      showAlarmFeedback('Niveles basales y comando APAGAR sincronizados en Firebase RTDB.', 'success');
    } catch (err: any) {
      showAlarmFeedback(err?.message || 'No se pudo resetear el nodo en Firebase RTDB.', 'error');
    }
  }, [visibleDevices, activeTelemetryDeviceId, isAlarmActive, isDrillActive, currentUser, showAlarmFeedback]);

  const handleTriggerSimulationEmergency = useCallback(async (type: DrillType) => {
    if (!currentUser || !isAnyAdminRole(currentUser.role)) {
      showAlarmFeedback('Acceso denegado: Solo Administrador o SuperAdmin puede iniciar simulacros de emergencia.', 'error');
      return;
    }
    const dev = visibleDevices.find(d => d.id === activeTelemetryDeviceId) || visibleDevices[0];
    if (!dev || isExperimentalBenchDevice(dev) || isSimulatedDevice(dev)) {
      showAlarmFeedback('Selecciona un dispositivo físico autorizado para el simulacro.', 'error');
      return;
    }
    const drillOrgId = dev.organizationId || (effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId);
    if (effectiveOrgId === 'all' && drillOrgId !== DEFAULT_ORGANIZATION.id) {
      showAlarmFeedback('Selecciona la organización del dispositivo antes de iniciar el simulacro.', 'error');
      return;
    }
    try {
      await broadcastDrillToRTDB(true, type, dev.id, drillOrgId, currentUser);
    } catch (err: any) {
      showAlarmFeedback(err?.message || 'No se confirmó el simulacro en el ESP32.', 'error');
      return;
    }
    soundAlert.setMuted(false);
    soundAlert.startContinuousAlarm();
    setIsDrillActive(true);
    setDrillType(type);
    setIsAlarmActive(true);
    setIsLightActive(true);
    setDismissEmergencyBanner(false);
    showAlarmFeedback('Simulacro: ESP32 confirmó recepción de ENCENDER. Actuadores requieren comprobación física.', 'success');

    const titleMap: Record<DrillType, string> = {
      gas_critico: '[SIMULACRO DS 132] Fuga Crítica de Monóxido de Carbono (CO > 50 ppm / 1250 ADC)',
      incendio_polvo: '[SIMULACRO DS 132] Principio de Incendio y Humo Denso (PM2.5 > 500 µg/m³)',
      evacuacion_sirena: '[SIMULACRO DS 132] Evacuación Inmediata de Faena por Audio I2S y Matriz LED MAX7219',
    };

    const now = Date.now();
    const newAlert: SafetyAlert = {
      id: `alt-drill-${now}`,
      code: `SIM-DRILL-${Math.floor(Math.random() * 800 + 100)}`,
      organizationId:
        dev?.organizationId ||
        (effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId),
      title: titleMap[type],
      severity: 'critico',
      variableName: type === 'gas_critico' ? 'Monóxido de Carbono (CO)' : type === 'incendio_polvo' ? 'Polvo PM2.5' : 'Alarma General',
      sensorId: dev?.id || 'device_38A839E81F84',
      sensorCode: dev?.code || 'device_38A839E81F84',
      sectorName: dev?.sectorName || 'Mina Chuquicamata - Rampa Principal',
      recordedValue: type === 'gas_critico' ? '1250 ADC (simulación)' : type === 'incendio_polvo' ? '650 µg/m³' : 'Audio I2S y Matriz LED Activos',
      safeLimit: type === 'gas_critico' ? '< 25.0 ppm' : '< 50 µg/m³',
      timestamp: new Date(now).toLocaleString('es-CL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      timestampMs: now,
      acknowledged: false,
      resolved: false,
      suggestedAction: 'Protocolo de entrenamiento: desplazar cuadrilla hacia refugio hermético y activar mangas de ventilación.',
    };

    setAlerts(prev => [newAlert, ...prev]);

    // Broadcast drill and save drill alert to Firebase Realtime Database (/simulacro/{orgId} + /alertas)
    await broadcastAlertToRTDB(newAlert).catch((err: any) => {
      showAlarmFeedback(err?.message || 'Error al guardar alerta de simulacro en Firebase RTDB.', 'error');
    });
  }, [currentUser, visibleDevices, activeTelemetryDeviceId, effectiveOrgId, showAlarmFeedback]);

  const handleStopDrill = useCallback(async () => {
    const access = canControlMineAlarm(currentUser);
    if (!access.allowed) {
      showAlarmFeedback(
        access.reason || 'Acción bloqueada: Solo Administración de Empresa o MineSafe puede finalizar un simulacro.',
        'error'
      );
      return;
    }

    const dev = visibleDevices.find(d => d.id === activeTelemetryDeviceId) || visibleDevices[0];
    const targetId = dev?.id || 'device_38A839E81F84';
    const propagationIds = collectPropagationDeviceIds(targetId);

    try {
      await shutdownAlarmCompletelyInRTDB(targetId, currentUser, {
        resetSensorBaselines: false,
        organizationId: effectiveOrgId === 'all' ? currentUser.organizationId : effectiveOrgId,
        targetDeviceIds: propagationIds,
      });
      soundAlert.stopContinuousAlarm();
      soundAlert.playFeedbackBeep();
      setIsDrillActive(false);
      setDrillType(null);
      setIsAlarmActive(false);
      setIsLightActive(false);
      setDismissEmergencyBanner(true);

      setAlerts(prev => prev.map(a => (a.id.startsWith('alt-drill-') && !a.resolved ? { ...a, resolved: true, acknowledged: true } : a)));
      await resolveActiveAlertsInRTDB(
        alertsRef.current.filter((a) => !a.resolved && a.id.startsWith('alt-drill-')),
        'Simulacro finalizado desde consola central.',
        currentUser.name || 'Administración'
      ).catch(() => {});
      showAlarmFeedback('Simulacro finalizado y alarma apagada en los nodos del sector.', 'success');
    } catch (err: any) {
      showAlarmFeedback(err?.message || 'Error al detener el simulacro.', 'error');
    }
  }, [currentUser, visibleDevices, activeTelemetryDeviceId, collectPropagationDeviceIds, effectiveOrgId, showAlarmFeedback]);

  const handleActivateAlarmCompletely = useCallback(async (): Promise<boolean> => {
    const access = canControlMineAlarm(currentUser);
    if (!access.allowed) {
      showAlarmFeedback(
        access.reason || 'Acceso denegado: Solo la Administración de Empresa o MineSafe puede activar la alarma.',
        'error'
      );
      return false;
    }

    const isGlobal = isGlobalMineSafeAdmin(currentUser.role);
    const activeOperational = operationalVisibleDevices.find((d) => d.id === activeTelemetryDeviceId);
    const targetId =
      activeOperational?.id ||
      operationalVisibleDevices[0]?.id ||
      (isGlobal ? PHYSICAL_NODE_DEVICE_ID : '') ||
      activeTelemetryDeviceId ||
      visibleDevices[0]?.id;

    if (!targetId) {
      showAlarmFeedback('No hay ningún dispositivo asignado en esta empresa para activar la alarma.', 'error');
      return false;
    }

    const allTargetSet = new Set<string>(collectPropagationDeviceIds(targetId));
    operationalVisibleDevices.forEach((d) => {
      if (d.id) allTargetSet.add(d.id);
    });
    if (isGlobal) {
      allTargetSet.add(PHYSICAL_NODE_DEVICE_ID);
      devices.forEach((d) => {
        if (d.id && !isExperimentalBenchDevice(d) && !isSimulatedDevice(d)) {
          allTargetSet.add(d.id);
        }
      });
    }
    const propagationIds = filterOutExperimentalBenchDeviceIds(Array.from(allTargetSet));

    clearShutdownAckWatchers();
    try {
      await toggleGatewayAlarmInRTDB(targetId, true, currentUser, {
        targetDeviceIds: propagationIds,
        organizationId: effectiveOrgId === 'all' ? currentUser.organizationId : effectiveOrgId,
      });
      soundAlert.setMuted(false);
      soundAlert.startContinuousAlarm();
      setIsAlarmActive(true);
      setIsLightActive(true);
      setDismissEmergencyBanner(false);
      setAlarmShutdownState('idle');
      const propSet = new Set(propagationIds);
      setDevices((prev) => prev.map((d) => (propSet.has(d.id) ? { ...d, alarmaActiva: true } : d)));
      showAlarmFeedback(
        `Alarma encendida: comando ENCENDER enviado a ${propagationIds.join(', ')}.`,
        'success'
      );
      return true;
    } catch (err: any) {
      showAlarmFeedback(err?.message || 'Error al activar la alarma en los nodos.', 'error');
      return false;
    }
  }, [currentUser, operationalVisibleDevices, activeTelemetryDeviceId, visibleDevices, devices, collectPropagationDeviceIds, effectiveOrgId, clearShutdownAckWatchers, showAlarmFeedback]);

  const handleToggleAlarm = useCallback(async () => {
    const dev = visibleDevices.find(d => d.id === activeTelemetryDeviceId) || visibleDevices[0];
    const currentlyActive = Boolean(isAlarmActive || dev?.alarmaActiva);

    if (currentlyActive) {
      await handleShutdownAlarmCompletely();
      return;
    }
    await handleActivateAlarmCompletely();
  }, [visibleDevices, activeTelemetryDeviceId, isAlarmActive, handleShutdownAlarmCompletely, handleActivateAlarmCompletely]);

  const handleToggleLight = useCallback(async () => {
    if (!currentUser || !isAnyAdminRole(currentUser.role)) {
      showAlarmFeedback('Acceso denegado: Operadores y Supervisores no pueden controlar señalización LED de simulación.', 'error');
      return;
    }
    if (!activeTelemetryDeviceId) {
      showAlarmFeedback('No hay dispositivo activo en esta empresa para controlar la señalización LED.', 'error');
      return;
    }
    const next = !isLightActive;
    setIsLightActive(next);
    soundAlert.playFeedbackBeep();
    await toggleGatewayLightInRTDB(activeTelemetryDeviceId, next, currentUser).catch((err: any) => {
      showAlarmFeedback(err?.message || 'Error al controlar la luz del nodo en RTDB.', 'error');
    });
  }, [currentUser, isLightActive, activeTelemetryDeviceId, showAlarmFeedback]);

  const handleAddAssignment = useCallback(async (newAsg: Omit<WorkerAssignment, 'id'>) => {
    const fallbackOrg =
      effectiveOrgId === 'all' ? currentSite.organizationId || DEFAULT_ORGANIZATION.id : effectiveOrgId;
    const targetOrg = newAsg.organizationId || fallbackOrg;
    const access = canManageContractsAndPayments(currentUser, targetOrg, organizations);
    if (!access.allowed) {
      throw new Error(access.reason || 'Permisos insuficientes para crear asignaciones.');
    }
    const created: WorkerAssignment = {
      ...newAsg,
      organizationId: targetOrg,
      id: `asg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    await saveAssignmentToRTDB(created);
    setAssignments((prev) => (prev.some((a) => a.id === created.id) ? prev : [created, ...prev]));
    showAlarmFeedback(`Asignación de ${created.workerName} guardada en Firebase RTDB.`, 'success');
  }, [effectiveOrgId, currentSite.organizationId, currentUser, organizations, showAlarmFeedback]);

  const handleAddRentalContract = useCallback(async (newRent: Omit<DeviceRental, 'id'>) => {
    const fallbackOrg =
      effectiveOrgId === 'all' ? currentSite.organizationId || DEFAULT_ORGANIZATION.id : effectiveOrgId;
    const targetOrg = newRent.organizationId || fallbackOrg;
    const access = canManageContractsAndPayments(currentUser, targetOrg, organizations);
    if (!access.allowed) {
      throw new Error(access.reason || 'Permisos insuficientes para registrar contratos.');
    }
    const created: DeviceRental = {
      ...newRent,
      organizationId: targetOrg,
      id: `rent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    await addRentalContractToRTDB(created, currentUser, platformConfig.registeredDevices, organizations);
    setRentals((prev) => (prev.some((r) => r.id === created.id) ? prev : [created, ...prev]));
    showAlarmFeedback(`Contrato ${created.contractNumber} registrado en Firebase RTDB.`, 'success');
  }, [effectiveOrgId, currentSite.organizationId, currentUser, organizations, platformConfig.registeredDevices, showAlarmFeedback]);

  const handleUpdateRentalContract = useCallback(async (contractId: string, updates: Partial<DeviceRental>) => {
    const updated = await updateRentalContractInRTDB(
      contractId,
      updates,
      currentUser,
      platformConfig.registeredDevices,
      organizations
    );
    setRentals((prev) => prev.map((r) => (r.id === contractId ? updated : r)));
    soundAlert.playFeedbackBeep();
    showAlarmFeedback(`Contrato ${updated.contractNumber} actualizado en Firebase RTDB.`, 'success');
  }, [currentUser, organizations, platformConfig.registeredDevices, showAlarmFeedback]);

  const handleRecordPayment = useCallback(async (contractId: string) => {
    const targetRental = rentals.find((r) => r.id === contractId);
    const targetOrg = targetRental?.organizationId || (effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId);
    const access = canManageContractsAndPayments(currentUser, targetOrg, organizations);
    if (!access.allowed) {
      showAlarmFeedback(access.reason || 'Permisos insuficientes para registrar pagos.', 'error');
      throw new Error(access.reason || 'Permisos insuficientes para registrar pagos.');
    }
    if (!targetRental || !Number.isFinite(targetRental.monthlyCostClp) || targetRental.monthlyCostClp <= 0) {
      const msg = 'No se puede registrar el pago: el contrato seleccionado no tiene un monto mensual válido (> 0 CLP).';
      showAlarmFeedback(msg, 'error');
      throw new Error(msg);
    }
    const amount = targetRental.monthlyCostClp;
    const res = await recordPaymentInRTDB(contractId, amount, {
      organizationId: targetOrg,
      actingUser: currentUser,
      organizations,
    });
    soundAlert.playFeedbackBeep();
    setRentals((prev) =>
      prev.map((r) =>
        r.id === contractId
          ? { ...r, paymentStatus: 'al_dia', lastPaymentDate: res.fechaPago }
          : r
      )
    );
    showAlarmFeedback(
      `Pago de $${amount.toLocaleString('es-CL')} CLP (${res.pagoId}) registrado en Firebase RTDB.`,
      'success'
    );
  }, [rentals, effectiveOrgId, currentUser, organizations, showAlarmFeedback]);

  const handleAddSite = useCallback((newSite: MiningSite) => {
    if (!currentUser || !isAnyAdminRole(currentUser.role)) {
      showAlarmFeedback('Acceso denegado: Operadores y Supervisores no pueden registrar faenas mineras.', 'error');
      return;
    }
    const fallbackOrg = effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId;
    const targetOrg = newSite.organizationId || fallbackOrg;
    if (!isOrgAuthorizedForUser(currentUser, targetOrg, organizations)) {
      showAlarmFeedback('Acceso denegado: No puedes registrar faenas en otra empresa.', 'error');
      return;
    }
    const scopedNewSite: MiningSite = {
      ...newSite,
      organizationId: targetOrg,
    };
    setSites((prev) => mergeMiningSites(prev, [scopedNewSite]));
    setCurrentSite(scopedNewSite);
    saveSiteToRTDB(scopedNewSite).catch((err: any) => {
      showAlarmFeedback(err?.message || 'Error al guardar faena en Firebase RTDB.', 'error');
    });
  }, [currentUser, effectiveOrgId, organizations, showAlarmFeedback]);

  const handleUpdateSite = useCallback((updatedSite: MiningSite) => {
    if (!currentUser || !isAnyAdminRole(currentUser.role)) {
      showAlarmFeedback('Acceso denegado: Operadores y Supervisores no pueden modificar sectores ni cuadrillas.', 'error');
      return;
    }
    const targetOrg = updatedSite.organizationId || (effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId);
    if (!isOrgAuthorizedForUser(currentUser, targetOrg, organizations)) {
      showAlarmFeedback('Acceso denegado: No puedes modificar faenas de otra empresa.', 'error');
      return;
    }
    setSites((prev) =>
      prev.map((s) => (s.id === updatedSite.id ? updatedSite : s))
    );
    setCurrentSite((prev) => (prev.id === updatedSite.id ? updatedSite : prev));
    saveSiteToRTDB(updatedSite).catch((err: any) => {
      showAlarmFeedback(err?.message || 'Error al actualizar faena en Firebase RTDB.', 'error');
    });
  }, [currentUser, effectiveOrgId, organizations, showAlarmFeedback]);

  const handleToggleSiteBlock = useCallback((site: MiningSite) => {
    const check = canBlockOrDeleteSite(currentUser, site);
    if (!check.allowed) {
      showAlarmFeedback(check.reason || 'Permisos insuficientes para bloquear o reactivar faenas.', 'error');
      return;
    }
    const nextStatus: 'activa' | 'bloqueada' = site.status === 'bloqueada' ? 'activa' : 'bloqueada';
    const updatedSite: MiningSite = { ...site, status: nextStatus };
    setSites((prev) => prev.map((s) => (s.id === updatedSite.id ? updatedSite : s)));
    setCurrentSite((prev) => (prev.id === updatedSite.id ? updatedSite : prev));
    saveSiteToRTDB(updatedSite)
      .then(() => {
        showAlarmFeedback(
          nextStatus === 'bloqueada'
            ? `Faena "${site.name}" bloqueada correctamente.`
            : `Faena "${site.name}" desbloqueada y reactivada.`,
          'success'
        );
      })
      .catch((err: any) => {
        showAlarmFeedback(err?.message || 'Error al actualizar el estado de la faena en RTDB.', 'error');
      });
  }, [currentUser, showAlarmFeedback]);

  const handleDeleteSite = useCallback(async (siteId: string) => {
    const targetSite = sites.find((s) => s.id === siteId) || { id: siteId };
    const check = canBlockOrDeleteSite(currentUser, targetSite);
    if (!check.allowed) {
      const msg = check.reason || 'Permisos insuficientes para eliminar faenas mineras.';
      showAlarmFeedback(msg, 'error');
      throw new Error(msg);
    }
    await deleteSiteFromRTDB(siteId, currentUser);
    setSites((prev) => {
      const remaining = prev.filter((s) => s.id !== siteId);
      setCurrentSite((curr) =>
        curr.id === siteId
          ? resolveScopedCurrentSite(
              remaining,
              undefined,
              effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId
            )
          : curr
      );
      return remaining;
    });
    showAlarmFeedback('Faena minera eliminada correctamente.', 'success');
  }, [currentUser, effectiveOrgId, sites, showAlarmFeedback]);

  const handleSaveCrew = useCallback(async (crewPayload: MiningCrew) => {
    const fallbackOrg = effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId;
    const targetOrg = crewPayload.organizationId || fallbackOrg;
    const access = canManageCrews(currentUser, targetOrg, organizations);
    if (!access.allowed) {
      const msg = access.reason || 'Permisos insuficientes para crear o editar cuadrillas.';
      showAlarmFeedback(msg, 'error');
      throw new Error(msg);
    }

    const res = await saveCrewToRTDB(
      { ...crewPayload, organizationId: targetOrg },
      currentUser,
      organizations
    );
    setCrews((prev) => mergeMiningCrews(prev, [res.crew]));

    // Sincronizar automáticamente la cuadrilla con el sector elegido si aplica
    if (res.crew.siteId && res.crew.sectorId) {
      const targetSite = sites.find((s) => s.id === res.crew.siteId);
      if (targetSite) {
        const targetSector = targetSite.activeSectors.find((sec) => sec.id === res.crew.sectorId);
        if (targetSector && !(targetSector.assignedCrews || []).includes(res.crew.name)) {
          const updatedSite: MiningSite = {
            ...targetSite,
            activeSectors: targetSite.activeSectors.map((sec) =>
              sec.id === res.crew.sectorId
                ? {
                    ...sec,
                    assignedCrews: [...(sec.assignedCrews || []), res.crew.name],
                    activeWorkers:
                      sec.activeWorkers === 0 && res.crew.members.length > 0
                        ? res.crew.members.length
                        : sec.activeWorkers,
                  }
                : sec
            ),
          };
          setSites((prev) => prev.map((s) => (s.id === updatedSite.id ? updatedSite : s)));
          setCurrentSite((prev) => (prev.id === updatedSite.id ? updatedSite : prev));
          saveSiteToRTDB(updatedSite).catch(() => {});
        }
      }
    }

    showAlarmFeedback(
      res.savedToRTDB
        ? `Cuadrilla "${res.crew.name}" guardada en Firebase RTDB.`
        : `Cuadrilla "${res.crew.name}" guardada en respaldo local.`,
      'success'
    );
  }, [currentUser, effectiveOrgId, organizations, sites, showAlarmFeedback]);

  const handleDeleteCrew = useCallback(async (crewId: string, organizationId: string) => {
    const targetOrg =
      organizationId || (effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId);
    const access = canManageCrews(currentUser, targetOrg, organizations);
    if (!access.allowed) {
      const msg = access.reason || 'Permisos insuficientes para eliminar cuadrillas.';
      showAlarmFeedback(msg, 'error');
      throw new Error(msg);
    }

    await deleteCrewFromRTDB(crewId, targetOrg, currentUser, organizations);
    setCrews((prev) => prev.filter((c) => c.id !== crewId));
    showAlarmFeedback('Cuadrilla eliminada correctamente.', 'success');
  }, [currentUser, effectiveOrgId, organizations, showAlarmFeedback]);

  // User Management Handlers
  const handleAddUser = useCallback(async (newUser: UserProfile) => {
    // Regla: Solo existe un único SuperAdmin en toda la plataforma y solo él puede crear/otorgar Admin Corporativo MineSafe.
    const safeRole: UserRole =
      newUser.role === 'superadmin'
        ? 'admin'
        : newUser.role === 'admin_minesafe' && currentUser.role !== 'superadmin'
        ? 'admin'
        : newUser.role;
    const requestedOrgId = newUser.organizationId;
    const targetOrgId =
      isGlobalMineSafeAdmin(currentUser.role)
        ? requestedOrgId || DEFAULT_ORGANIZATION.id
        : requestedOrgId && isOrgAuthorizedForUser(currentUser, requestedOrgId, organizations)
        ? requestedOrgId
        : currentUser.organizationId || DEFAULT_ORGANIZATION_ID;

    const provisionCheck = canProvisionUserInOrganization(
      currentUser,
      targetOrgId,
      safeRole,
      organizations
    );
    if (!provisionCheck.allowed) {
      const msg = provisionCheck.reason || 'Permisos insuficientes para crear usuario.';
      showAlarmFeedback(msg, 'error');
      throw new Error(msg);
    }

    const safeUser: UserProfile = {
      ...newUser,
      organizationId: targetOrgId,
      role: safeRole,
      roleLabel:
        safeRole === 'admin_minesafe'
          ? 'Admin Corporativo MineSafe'
          : safeRole === 'admin'
          ? 'Administrador de Empresa'
          : safeRole === 'supervisor'
          ? 'Supervisor Ambiental'
          : 'Usuario Normal / Operador de Faena',
    };
    const prevUsers = usersList;
    setUsersList((prev) => [safeUser, ...prev]);
    try {
      await addUserToRTDB(safeUser, currentUser, organizations);
      showAlarmFeedback(`Usuario ${safeUser.name} registrado en Firebase RTDB.`, 'success');
    } catch (err: any) {
      setUsersList(prevUsers);
      const msg = err?.message || 'Error al registrar usuario en Firebase RTDB.';
      showAlarmFeedback(msg, 'error');
      throw err;
    }
  }, [currentUser, organizations, usersList, showAlarmFeedback]);

  const handleUpdateUserRole = useCallback(async (userId: string, newRole: UserRole) => {
    const targetUser = usersList.find((u) => u.id === userId);
    if (!targetUser) return;

    const check = canModifyTargetUser(currentUser, targetUser, newRole, organizations);
    if (!check.allowed) {
      const msg = check.reason || 'Acción denegada.';
      showAlarmFeedback(msg, 'error');
      throw new Error(msg);
    }

    soundAlert.playFeedbackBeep();
    const roleLabels: Record<UserRole, string> = {
      superadmin: 'Super Administrador de Seguridad Minera',
      admin_minesafe: 'Admin Corporativo MineSafe',
      admin: 'Administrador de Empresa',
      supervisor: 'Supervisor Ambiental',
      operador: 'Usuario Normal / Operador de Faena',
    };

    const prevUsers = usersList;
    const prevCurrentUser = currentUser;

    setUsersList((prev) =>
      prev.map((u) =>
        u.id === userId
          ? { ...u, role: newRole, roleLabel: roleLabels[newRole] }
          : u
      )
    );

    if (currentUser.id === userId) {
      setCurrentUser((prev) => ({
        ...prev,
        role: newRole,
        roleLabel: roleLabels[newRole],
      }));
    }

    try {
      await updateUserInRTDB(
        userId,
        {
          name: targetUser.name,
          email: targetUser.email,
          rut: targetUser.rut,
          role: newRole,
          roleLabel: roleLabels[newRole],
        },
        currentUser,
        organizations
      );
      void logSecurityAuditEventInRTDB(
        {
          action: 'cambio_rol_usuario',
          severity: 'warning',
          summary: `Rol de ${targetUser.name} actualizado de "${targetUser.role}" a "${newRole}"`,
          organizationId: targetUser.organizationId,
          targetType: 'usuario',
          targetId: userId,
          targetLabel: targetUser.name,
          metadata: { fromRole: targetUser.role, toRole: newRole },
        },
        currentUser
      );
      showAlarmFeedback(`Rol actualizado para ${targetUser.name} en Firebase RTDB.`, 'success');
    } catch (err: any) {
      setUsersList(prevUsers);
      if (prevCurrentUser.id === userId) {
        setCurrentUser(prevCurrentUser);
      }
      const msg = err?.message || 'Error al actualizar el rol del usuario en Firebase RTDB.';
      showAlarmFeedback(msg, 'error');
      throw err;
    }
  }, [currentUser, organizations, usersList, showAlarmFeedback]);

  const handleUsersDeviceUpdated = useCallback(
    (updates: Array<{ userId: string; assignedDeviceCode: string | null }>) => {
      if (!updates || updates.length === 0) return;
      const updateMap = new Map(updates.map((u) => [u.userId, u.assignedDeviceCode]));
      setUsersList((prev) =>
        prev.map((u) =>
          updateMap.has(u.id)
            ? { ...u, assignedDeviceCode: updateMap.get(u.id) || undefined }
            : u
        )
      );
      setCurrentUser((prev) =>
        updateMap.has(prev.id)
          ? { ...prev, assignedDeviceCode: updateMap.get(prev.id) || undefined }
          : prev
      );
    },
    []
  );

  const handleUpdateUserDevice = useCallback(
    async (userId: string, nextDeviceId: string | null) => {
      if (!isGlobalMineSafeAdmin(currentUser.role)) {
        const msg = 'Solo SuperAdmin o Admin MineSafe puede asignar o cambiar el dispositivo de un usuario.';
        showAlarmFeedback(msg, 'error');
        throw new Error(msg);
      }
      const savedCode = await updateUserAssignedDeviceInRTDB(userId, nextDeviceId, currentUser);
      handleUsersDeviceUpdated([{ userId, assignedDeviceCode: savedCode }]);
    },
    [currentUser, handleUsersDeviceUpdated, showAlarmFeedback]
  );

  const handleUpdateUserOrganization = useCallback(async (userId: string, targetOrgId: string) => {
    if (!isGlobalMineSafeAdmin(currentUser.role)) {
      const msg = 'Solo SuperAdmin o Admin Corporativo MineSafe puede asignar usuarios existentes a otra organización.';
      showAlarmFeedback(msg, 'error');
      throw new Error(msg);
    }

    const targetUser = usersList.find((u) => u.id === userId);
    if (!targetUser) {
      const msg = 'Usuario no encontrado.';
      showAlarmFeedback(msg, 'error');
      throw new Error(msg);
    }

    const targetOrg = organizations.find((o) => o.id === targetOrgId);
    if (!targetOrg) {
      const msg = 'Organización destino no encontrada.';
      showAlarmFeedback(msg, 'error');
      throw new Error(msg);
    }

    const check = canModifyTargetUser(currentUser, targetUser, undefined, organizations);
    if (!check.allowed) {
      const msg = check.reason || 'Acción denegada para reasignar este usuario.';
      showAlarmFeedback(msg, 'error');
      throw new Error(msg);
    }

    const currentOrgId = targetUser.organizationId || DEFAULT_ORGANIZATION.id;
    if (currentOrgId === targetOrgId) {
      showAlarmFeedback(`${targetUser.name} ya pertenece a ${targetOrg.name}.`, 'success');
      return;
    }

    const normalizedEmail = (targetUser.email || '').trim().toLowerCase();
    if (normalizedEmail) {
      const duplicateInTarget = usersList.find(
        (u) =>
          u.id !== userId &&
          (u.email || '').trim().toLowerCase() === normalizedEmail &&
          (u.organizationId || DEFAULT_ORGANIZATION.id) === targetOrgId &&
          u.status === 'activo'
      );
      if (duplicateInTarget) {
        const msg = `Ya existe una cuenta activa con el correo ${targetUser.email} dentro de ${targetOrg.name}.`;
        showAlarmFeedback(msg, 'error');
        throw new Error(msg);
      }
    }

    soundAlert.playFeedbackBeep();
    const prevUsers = usersList;
    const prevCurrentUser = currentUser;

    setUsersList((prev) =>
      prev.map((u) =>
        u.id === userId
          ? {
              ...u,
              organizationId: targetOrgId,
              assignedSiteId: undefined,
              assignedSiteName: undefined,
              assignedCrewId: undefined,
              assignedCrewName: undefined,
              assignedSectors: undefined,
              assignedDeviceCode: '',
              assignedSector: 'Sin asignar',
            }
          : u
      )
    );

    if (currentUser.id === userId) {
      setCurrentUser((prev) => ({
        ...prev,
        organizationId: targetOrgId,
      }));
    }

    try {
      await updateUserInRTDB(
        userId,
        {
          organizationId: targetOrgId,
          assignedSector: 'Sin asignar',
          assignedDeviceCode: '',
        },
        currentUser,
        organizations
      );
      showAlarmFeedback(
        `${targetUser.name} asignado correctamente a "${targetOrg.name}" en Firebase RTDB.`,
        'success'
      );
    } catch (err: any) {
      setUsersList(prevUsers);
      if (prevCurrentUser.id === userId) {
        setCurrentUser(prevCurrentUser);
      }
      const msg = err?.message || 'Error al asignar el usuario a la organización en Firebase RTDB.';
      showAlarmFeedback(msg, 'error');
      throw err;
    }
  }, [currentUser, organizations, usersList, showAlarmFeedback]);

  const handleToggleUserStatus = useCallback(async (userId: string, reason?: string) => {
    const targetUser = usersList.find(u => u.id === userId);
    if (!targetUser) return;

    const check = canModifyTargetUser(currentUser, targetUser, undefined, organizations);
    if (!check.allowed) {
      const msg = check.reason || 'Acción denegada.';
      showAlarmFeedback(msg, 'error');
      throw new Error(msg);
    }

    soundAlert.playFeedbackBeep();
    const nextStatus = targetUser.status === 'activo' ? 'inactivo' : 'activo';
    const cleanReason = (reason || '').trim() || 'Bloqueado por desvinculación empresarial';
    const blockTimestamp = Date.now();
    const blockActor = currentUser.name || currentUser.email || 'Administración';
    const prevUsers = usersList;

    setUsersList((prev) =>
      prev.map((u) =>
        u.id === userId
          ? {
              ...u,
              status: nextStatus,
              blockedReason: nextStatus === 'inactivo' ? cleanReason : undefined,
              blockedAt: nextStatus === 'inactivo' ? blockTimestamp : undefined,
              blockedBy: nextStatus === 'inactivo' ? blockActor : undefined,
            }
          : u
      )
    );

    try {
      await updateUserInRTDB(
        userId,
        {
          name: targetUser.name,
          email: targetUser.email,
          status: nextStatus,
          ...(nextStatus === 'inactivo'
            ? {
                blockedReason: cleanReason,
                blockedAt: blockTimestamp,
                blockedBy: blockActor,
              }
            : {}),
        },
        currentUser,
        organizations
      );
      void logSecurityAuditEventInRTDB(
        {
          action: 'cambio_estado_usuario',
          severity: nextStatus === 'inactivo' ? 'critical' : 'warning',
          summary:
            nextStatus === 'inactivo'
              ? `Usuario ${targetUser.name} bloqueado (${cleanReason})`
              : `Usuario ${targetUser.name} desbloqueado/reactivado`,
          organizationId: targetUser.organizationId,
          targetType: 'usuario',
          targetId: userId,
          targetLabel: targetUser.name,
          metadata: { nextStatus, reason: cleanReason },
        },
        currentUser
      );
      showAlarmFeedback(
        nextStatus === 'inactivo'
          ? `Usuario ${targetUser.name} bloqueado (${cleanReason}). Su sesión queda revocada en esta empresa.`
          : `Acceso desbloqueado para ${targetUser.name} en Firebase RTDB.`,
        'success'
      );
    } catch (err: any) {
      setUsersList(prevUsers);
      const msg = err?.message || 'Error al actualizar estado del usuario en Firebase RTDB.';
      showAlarmFeedback(msg, 'error');
      throw err;
    }
  }, [currentUser, organizations, usersList, showAlarmFeedback]);

  const handleLogin = useCallback((user: UserProfile) => {
    setCurrentUser(user);
    onSessionUserUpdated?.(user);
    setShowLoginModal(false);
  }, [onSessionUserUpdated]);

  const handleLogout = useCallback(async (reason: 'manual' | 'inactivity' = 'manual') => {
    void logSecurityAuditEventInRTDB(
      {
        action: reason === 'inactivity' ? 'cierre_inactividad' : 'cierre_sesion',
        severity: reason === 'inactivity' ? 'warning' : 'info',
        summary:
          reason === 'inactivity'
            ? 'Sesión cerrada automáticamente tras 15 minutos de inactividad (ISO/IEC 27001)'
            : 'Cierre de sesión manual ejecutado por el usuario',
        organizationId: currentUser?.organizationId,
        targetType: 'sesion',
        targetId: currentUser?.id,
        targetLabel: currentUser?.name,
      },
      currentUser
    );
    soundAlert.stopContinuousAlarm();
    alertEngine.clearActiveIncidents();
    processedDismissedAlertIdsRef.current.clear();
    rawDevicesRef.current = {};
    setInactivityWarningOpen(false);
    setShowLoginModal(false);
    setShowEmergencyModal(false);
    setDevices([]);
    setOrganizations([]);
    setActiveOrganizationId('all');
    setRentals([]);
    setAssignments([]);
    setSites([]);
    setCrews([]);
    setSelectedSensorId(null);
    setActiveTelemetryDeviceId('');
    setVariables(createEmptyTelemetryVariables());
    setAlerts([]);
    setAlertEvents([]);
    setTelemetryHistory([]);
    setUsersList([]);
    setSecurityAuditEvents([]);
    setCybersecurityIncidents([]);
    await onLogoutRequest();
  }, [onLogoutRequest, currentUser]);

  // Cierre automático por inactividad (15 minutos con aviso de 60 segundos — ISO/IEC 27001)
  useEffect(() => {
    lastActivityRef.current = Date.now();
    inactivityLoggedOutRef.current = false;

    const markActivity = () => {
      if (!inactivityWarningOpen) {
        lastActivityRef.current = Date.now();
      }
    };

    const events: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, markActivity, { passive: true }));

    const intervalId = window.setInterval(() => {
      const idleMs = Date.now() - lastActivityRef.current;
      if (idleMs >= INACTIVITY_TIMEOUT_MS) {
        if (!inactivityLoggedOutRef.current) {
          inactivityLoggedOutRef.current = true;
          setInactivityWarningOpen(false);
          handleLogout('inactivity').catch(() => {});
        }
        return;
      }
      const remainingMs = INACTIVITY_TIMEOUT_MS - idleMs;
      if (remainingMs <= INACTIVITY_WARNING_MS) {
        setInactivityWarningOpen(true);
        setInactivitySecondsLeft(Math.max(1, Math.ceil(remainingMs / 1000)));
      } else if (inactivityWarningOpen) {
        setInactivityWarningOpen(false);
      }
    }, 1000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, markActivity));
      window.clearInterval(intervalId);
    };
  }, [inactivityWarningOpen, handleLogout]);

  const handleStayActiveAfterWarning = useCallback(() => {
    lastActivityRef.current = Date.now();
    inactivityLoggedOutRef.current = false;
    setInactivityWarningOpen(false);
    setInactivitySecondsLeft(Math.floor(INACTIVITY_WARNING_MS / 1000));
  }, []);

  const handleAcceptLegalConsent = useCallback(async () => {
    setConsentSubmitting(true);
    setConsentError(null);
    try {
      const updated = await recordUserLegalConsentInRTDB(
        currentUser,
        CURRENT_LEGAL_CONSENT_VERSION
      );
      setCurrentUser(updated);
      onSessionUserUpdated?.(updated);
      soundAlert.playFeedbackBeep();
    } catch (err: any) {
      setConsentError(
        err?.message || 'No se pudo registrar tu consentimiento en Firebase RTDB. Reintenta.'
      );
    } finally {
      setConsentSubmitting(false);
    }
  }, [currentUser, onSessionUserUpdated]);

  const handleExportOwnARCOPData = useCallback(() => {
    const bundle = buildUserPersonalDataExportJson({
      targetUser: currentUser,
      actingUser: currentUser,
      organizations,
      sites,
      assignments,
    });
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MineSafe_Mis_Datos_ARCOP_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    soundAlert.playFeedbackBeep();
    void logSecurityAuditEventInRTDB(
      {
        action: 'exportacion_arcop',
        severity: 'info',
        summary: `Auto-exportación de datos personales ARCOP por ${currentUser.name}`,
        organizationId: currentUser.organizationId,
        targetType: 'usuario',
        targetId: currentUser.id,
        targetLabel: currentUser.name,
      },
      currentUser
    );
    showAlarmFeedback('Copia de tus datos personales (ARCOP JSON) descargada.', 'success');
  }, [currentUser, organizations, sites, assignments, showAlarmFeedback]);

  const authorizedOrgIds = useMemo(
    () => getAuthorizedOrganizationIds(currentUser, organizations),
    [currentUser, organizations]
  );
  const scopedOrganizations = useMemo(() => {
    if (isGlobalMineSafeAdmin(currentUser?.role)) return organizations;
    const allowedSet = new Set(authorizedOrgIds);
    return organizations.filter((o) => allowedSet.has(o.id));
  }, [currentUser?.role, organizations, authorizedOrgIds]);

  const activeOrgObj = useMemo(
    () => scopedOrganizations.find((o) => o.id === effectiveOrgId) || organizations.find((o) => o.id === effectiveOrgId),
    [scopedOrganizations, organizations, effectiveOrgId]
  );

  const scopedSites = useMemo(
    () => sites.filter((s) => matchesOrg(s.organizationId)),
    [sites, matchesOrg]
  );
  const scopedCurrentSite = useMemo(
    () => resolveScopedCurrentSite(scopedSites, currentSite.id, effectiveOrgId, activeOrgObj?.name),
    [scopedSites, currentSite.id, effectiveOrgId, activeOrgObj?.name]
  );
  const dashboardMonitoringDevices = useMemo(() => visibleDevices.map(device =>
    device.id === PHYSICAL_NODE_DEVICE_ID
      ? resolveCordonNorteDeviceLocation(device, scopedSites, scopedCurrentSite)
      : device
  ), [visibleDevices, scopedSites, scopedCurrentSite]);
  const scopedUsers = useMemo(
    () => filterScopedUsers(usersList, currentUser, effectiveOrgId, scopedOrganizations),
    [usersList, currentUser, effectiveOrgId, scopedOrganizations]
  );
  const scopedRentals = useMemo(
    () => rentals.filter((r) => matchesOrg(r.organizationId)),
    [rentals, matchesOrg]
  );
  const scopedAssignments = useMemo(
    () => assignments.filter((a) => matchesOrg(a.organizationId)),
    [assignments, matchesOrg]
  );
  const scopedCrews = useMemo(
    () => crews.filter((c) => matchesOrg(c.organizationId)),
    [crews, matchesOrg]
  );
  const scopedAlerts = useMemo(
    () => alerts.filter((a) => matchesOrg(a.organizationId)),
    [alerts, matchesOrg]
  );
  const scopedAlertEvents = useMemo(
    () => alertEvents.filter((ev) => matchesOrg(ev.organizationId)),
    [alertEvents, matchesOrg]
  );
  const activeAlerts = scopedAlerts.filter(a => !a.resolved);

  // Check if gas or dust in the active device is in critical threshold (Prompt Req 4)
  // An emergency in terrain MUST ONLY trigger if the device is ONLINE, NOT bench or simulated telemetry,
  // its channels are NOT in sensor fault, and ADC is NOT saturated (4095).
  const activeDevice = visibleDevices.find(d => d.id === activeTelemetryDeviceId) || visibleDevices[0];
  const bannerReadings = operationalVisibleDevices.flatMap(d => {
    const cfg = alertEngine.getConfigForDevice(d.id);
    return deviceReadings(d, cfg).map(r => {
      const threshold = r.name === 'MQ-2' ? cfg.mq2 : r.name === 'PM2.5' ? cfg.pm25 : r.name === 'Temperatura' ? cfg.temperatura : cfg.humedad;
      const level = r.state === 'peligroso' ? 'critico' : r.state === 'critico' && Number.isFinite(threshold?.advertencia)
        ? (r.value! >= threshold.advertencia ? 'advertencia' : 'preventivo') : null;
      return { ...r, device: d.name || d.id, deviceId: d.id, sector: d.sectorName || '', level, threshold: threshold?.preventivo, unit: threshold?.unidad || '' };
    });
  });
  const measuredState = isFirebaseConnected ? aggregateStates(bannerReadings.map(r => r.state)) : 'sin_datos';
  // Measurement severity and reported alarm output are independent indicators.
  const hasPendingCritical = activeAlerts.some(alert => alert.severity === 'critico');
  const bannerState = hasPendingCritical ? 'peligroso' : measuredState;
  const gatewayPm25Demo = liveUsbReadings?.gatewayPm25Demo;
  const showGatewayPm25Demo = gatewayPm25Demo && gatewayPm25Demo.level !== 'normal' && gatewayPm25Demo.level !== 'sin_datos';
  const showUsbStatus = isTabVisibleForUser('configuracion_alertas', currentUser, platformConfig) &&
    (showGatewayPm25Demo || labCriticalPending || (usbLevel !== null && usbLevel !== 'sin_datos'));
  // Avisos independientes: el PM2.5 de demo no entra en bannerReadings ni en alertas operacionales.
  const demoNotices = isFirebaseConnected ? operationalVisibleDevices.flatMap(d => {
    if (!d.gatewayOnline || typeof d.demoPM25 !== 'number' || !Number.isFinite(d.demoPM25)) return [];
    const cfg = alertEngine.getConfigForDevice(d.id).pm25;
    const level = demoThresholdLevel(d.demoPM25, cfg, true);
    return [{ id: d.id, name: d.name || d.id, value: d.demoPM25, level }];
  }) : [];
  const reportedAlarmNodes = operationalVisibleDevices.filter(d => d.alarmaActiva);
  const alarmReported = isAlarmActive || isDrillActive || reportedAlarmNodes.length > 0;
  const bannerIssues = bannerReadings.filter(r => r.state === 'critico' || r.state === 'peligroso');
  const preventiveNotices = isFirebaseConnected ? bannerReadings.filter(r => r.level === 'preventivo' && typeof r.value === 'number').map(r => ({ id: `${r.deviceId}:${r.name}`, device: r.device, sector: r.sector, variable: r.name, value: r.value!, threshold: r.threshold!, unit: r.unit })) : [];
  const stateLabels = {normal: 'LECTURAS EN RANGO (PROTOTIPO)', critico: 'NIVELES PREVENTIVOS / ADVERTENCIA (PROTOTIPO)', peligroso: 'NIVELES PELIGROSOS (PROTOTIPO)', sin_datos: 'SIN DATOS VÁLIDOS O CONFIGURACIÓN INCOMPLETA'};
  if (hasPendingCritical && measuredState !== 'peligroso') {
    stateLabels.peligroso = measuredState === 'normal'
      ? 'Lectura normal · alerta crítica pendiente de resolución'
      : 'Alerta crítica pendiente de resolución';
  }
  const stateColors = {
    normal: { backgroundColor: '#00863D', color: '#FFFFFF' },
    critico: { backgroundColor: '#F5D900', color: '#161616' },
    peligroso: { backgroundColor: '#CE0000', color: '#FFFFFF' },
    sin_datos: { backgroundColor: '#475569', color: '#FFFFFF' },
  };
  const showFirebaseStatus = bannerState !== 'sin_datos';
  const forceMeasurementDetails = activeAlerts.length > 0 || bannerState === 'peligroso';
  useEffect(() => {
    if (forceMeasurementDetails) setShowMeasurementDetails(false);
  }, [forceMeasurementDetails]);


  const CONTROLLABLE_ORDER: ControllableTab[] = [
    'dashboard',
    'monitoreo',
    'alertas',
    'reportes',
    'faenas',
    'configuracion_alertas',
    'equipos',
    'usuarios',
    'empresas',
    'visor_3d',
    'gateway_3d',
  ];

  // Proteger todas las ventanas según las reglas dinámicas del SuperAdministrador
  useEffect(() => {
    if (!currentUser) return;
    if (!isTabVisibleForUser(currentTab, currentUser, platformConfig)) {
      const firstAllowed = CONTROLLABLE_ORDER.find((tab) =>
        isTabVisibleForUser(tab, currentUser, platformConfig)
      );
      if (firstAllowed && firstAllowed !== currentTab) {
        setCurrentTab(firstAllowed);
      }
    }
  }, [currentUser, currentTab, platformConfig]);

  const handleSelectTab = useCallback((tab: NavigationTab) => {
    if (!currentUser) return;
    if (
      (tab === 'superadmin_panel' || tab === 'superadmin_vistas' || tab === 'superadmin_docs') &&
      currentUser.role !== 'superadmin'
    ) {
      return;
    }
    if (tab === 'auditoria_seguridad' && !canViewSecurityAuditTab(currentUser)) {
      return;
    }
    if (!isTabVisibleForUser(tab, currentUser, platformConfig)) {
      const firstAllowed = CONTROLLABLE_ORDER.find((t) =>
        isTabVisibleForUser(t, currentUser, platformConfig)
      );
      if (firstAllowed) {
        setCurrentTab(firstAllowed);
      }
      return;
    }
    setCurrentTab(tab);
  }, [currentUser, platformConfig]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-white">
      
      {/* Top Navbar */}
      <Navbar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        activeAlertCount={activeAlerts.length}
        currentUser={currentUser}
        onChangeUser={() => setShowLoginModal(true)}
        onOpenChangePassword={() => setShowChangePasswordModal(true)}
        onLogout={handleLogout}
        onTriggerEmergency={() => {
          if (currentUser?.role !== 'operador') {
            setShowEmergencyModal(true);
          }
        }}
        onRefreshData={handleRefreshData}
        isSimulating={isSimulating}
        onToggleSimulation={() => setIsSimulating(!isSimulating)}
        isFirebaseConnected={isFirebaseConnected}
        onResetPageLevels={handleResetPageLevels}
        isAlarmActive={Boolean(
          isAlarmActive ||
            activeDevice?.alarmaActiva ||
            operationalVisibleDevices.some((d) => d.alarmaActiva)
        )}
        onToggleAlarm={handleToggleAlarm}
        onShutdownAlarmCompletely={handleShutdownAlarmCompletely}
        onActivateAlarmCompletely={handleActivateAlarmCompletely}
        alarmShutdownState={alarmShutdownState}
        isLightActive={isLightActive}
        onToggleLight={handleToggleLight}
        isDrillActive={isDrillActive}
        platformConfig={platformConfig}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenTypography={() => setShowTypographyModal(true)}
        isCustomTypographyActive={isCustomTypographyActive}
        organizations={scopedOrganizations}
        activeOrganizationId={effectiveOrgId}
        onSelectOrganization={setActiveOrganizationId}
        siteBadgeName={
          scopedCurrentSite.name !== 'Sin faena registrada'
            ? scopedCurrentSite.name
            : activeOrgObj?.name
        }
      />

      {/* Feedback de Control de Alarma (Solo SuperAdmin puede apagarla) */}
      {alarmFeedback && (
        <div
          className={`px-4 py-2.5 border-b text-xs sm:text-sm font-semibold ${
            alarmFeedback.tone === 'error'
              ? 'bg-rose-950/95 border-rose-700 text-rose-100'
              : 'bg-emerald-950/95 border-emerald-700 text-emerald-100'
          }`}
        >
          <div className="max-w-[1850px] w-full mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {alarmFeedback.tone === 'error' ? (
                <Lock className="w-4 h-4 text-amber-300 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>{alarmFeedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setAlarmFeedback(null)}
              className="p-1 hover:bg-black/20 rounded text-slate-300 hover:text-white"
              title="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Global Announcement Banner (Configurado por SuperAdministrador) */}
      {platformConfig.appearance.announcementEnabled && platformConfig.appearance.announcementText.trim() !== '' && (
        <div
          className={`px-3 sm:px-4 py-2.5 border-b text-xs sm:text-sm font-semibold ${
            platformConfig.appearance.announcementTone === 'critical'
              ? 'bg-red-950/90 border-red-700 text-red-100'
              : platformConfig.appearance.announcementTone === 'warning'
              ? 'bg-amber-950/90 border-amber-700 text-amber-100'
              : 'bg-cyan-950/90 border-cyan-800 text-cyan-100'
          }`}
        >
          <div className="max-w-[1850px] w-full mx-auto flex flex-wrap items-center gap-2">
            <Megaphone className="w-4 h-4 shrink-0" />
            <span className="uppercase tracking-wider text-[10px] font-black px-2 py-0.5 rounded bg-black/30 border border-white/15 shrink-0">
              Aviso Dirección
            </span>
            <span className="min-w-0 break-words">{platformConfig.appearance.announcementText}</span>
          </div>
        </div>
      )}

      {/* Compact when no incidents are pending; dangerous readings remain expanded. */}
      {(showUsbStatus || showFirebaseStatus || demoNotices.length > 0) && <DraggableStatusPanel>
      {showUsbStatus && (
        <>
          {usbLevel && usbLevel !== 'sin_datos' && (
            <div role="status" aria-live="polite" className="border-b border-current/30 px-4 py-3"
              style={demoStatusColors[usbLevel]}>
              <div data-drag-handle tabIndex={0} className="cursor-grab text-sm font-bold">
                NIVEL ACTUAL · {demoThresholdLabels[usbLevel].toUpperCase()}
              </div>
              <div className="mt-1 text-xs">{usbLevelDetails(liveUsbReadings, usbLevel).join(' · ')}</div>
              {!labCriticalPending && currentTab !== 'configuracion_alertas' && (
                <button type="button" className="mt-2 rounded border border-current px-2 py-1 text-xs font-semibold"
                  onClick={() => handleSelectTab('configuracion_alertas')}>Ver laboratorio</button>
              )}
            </div>
          )}
          <GatewayPm25Notice demo={gatewayPm25Demo} />
          {labCriticalPending && (
            <div role="status" aria-live="polite" className="border-b border-current/30 px-4 py-3"
              style={demoStatusColors.critico}>
              <div data-drag-handle tabIndex={0} className="cursor-grab text-sm font-bold">ALERTA CRÍTICA PENDIENTE</div>
              <div className="mt-1 text-xs font-semibold">
                {criticalLabDetails.length ? criticalLabDetails.join(' · ') : 'Lectura de origen no registrada'}
              </div>
              <div className="text-xs">Pendiente de resolución manual.</div>
              {currentTab !== 'configuracion_alertas' && (
                <button type="button" className="mt-2 rounded border border-current px-2 py-1 text-xs font-semibold"
                  onClick={() => handleSelectTab('configuracion_alertas')}>Ver laboratorio</button>
              )}
            </div>
          )}
        </>
      )}
      {showFirebaseStatus &&
      <div role="status" aria-live="polite" className="px-4 py-3" style={stateColors[bannerState]}>
        <div className="flex flex-col gap-3">
          <div className="min-w-0">
            <div data-drag-handle tabIndex={0} title="Arrastra para mover el aviso. Doble clic para restablecer. Con el teclado, usa las flechas o Inicio." className="font-black flex items-center gap-2 cursor-grab active:cursor-grabbing touch-none select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 rounded"><ShieldAlert className="w-5 h-5 shrink-0" /><span className="min-w-0 flex-1">{forceMeasurementDetails || showMeasurementDetails ? stateLabels[bannerState] : bannerState === 'critico' ? 'Lecturas preventivas (prototipo)' : stateLabels[bannerState]}</span><GripVertical className="w-4 h-4 shrink-0 opacity-80" aria-hidden="true" /></div>
            {!forceMeasurementDetails && <div className="mt-1 flex items-center justify-between gap-2 text-xs">
              <span>{activeAlerts.length} alertas registradas · {preventiveNotices.length} avisos preventivos{bannerIssues.length > 0 ? ` · ${bannerIssues.length} lecturas fuera de rango` : ''}</span>
              <button type="button" aria-expanded={showMeasurementDetails} onClick={() => setShowMeasurementDetails(v => !v)} className="px-2 py-1 rounded bg-black/25 font-semibold shrink-0">{showMeasurementDetails ? 'Reducir' : 'Ver detalle'}</button>
            </div>}
            {(forceMeasurementDetails || showMeasurementDetails) && <>
            <div className="text-xs mt-1">{!isFirebaseConnected ? 'Conexión Firebase no confirmada.' : 'Indicador experimental; no certifica seguridad atmosférica.'}</div>
            {isFirebaseConnected && bannerIssues.length > 0 && <ul className="mt-2 space-y-2">
              {bannerIssues.map((r, index) => <li key={`${r.device}-${r.name}-${index}`} className="rounded-lg px-3 py-2 text-xs font-semibold border border-current/40" style={stateColors[r.state]}>
                {r.device}: {r.name} ({r.value}) · {r.level === 'critico' ? 'Crítico' : r.level === 'advertencia' ? 'Advertencia' : r.level === 'preventivo' ? 'Preventivo' : 'Fuera de rango'}
              </li>)}
            </ul>}
            </>}
          </div>
        </div>
      </div>
      }
      {demoNotices.length > 0 && <div role="status" aria-live="polite" aria-label="Avisos de prueba PM2.5" className="bg-slate-950 text-slate-100 border-t border-slate-600 px-4 py-3 text-xs">
        <div className="font-bold text-cyan-300">PM2.5 · AVISOS DEMO</div>
        {demoNotices.map(n => <div key={n.id} className="mt-1 flex justify-between gap-2 items-baseline">
          <span>{n.name}: {n.value.toFixed(1)} µg/m³</span>
          <span className={`font-bold shrink-0 ${n.level === 'critico' ? 'text-rose-400' : n.level === 'advertencia' ? 'text-orange-400' : n.level === 'preventivo' ? 'text-yellow-300' : n.level === 'normal' ? 'text-emerald-400' : 'text-slate-400'}`}>{demoThresholdLabels[n.level]}</span>
        </div>)}
        <div className="text-slate-400 mt-1">Clasificación de prueba; no activa actuadores.</div>
      </div>}
      </DraggableStatusPanel>}
      {alarmReported && <div role="alert" className="bg-red-950 text-red-100 border-b border-red-700 px-4 py-2 text-sm font-bold">
        {isDrillActive ? 'MODO SIMULACRO ACTIVO · NO ES UNA EMERGENCIA REAL' : 'ALARMA REPORTADA / ACTIVACIÓN WEB'} — {reportedAlarmNodes.length ? reportedAlarmNodes.map(d => `${d.name || d.id}: ${d.gatewayOnline ? 'activa según último reporte' : 'estado sin confirmar (sin conexión)'}`).join(' · ') : 'Activación web; actuación física no confirmada.'}
      </div>}

      {/* Evacuation Alert Banner (if active) */}
      {evacuationActive && (
        <div className="bg-rose-950 border-b border-rose-800 text-rose-200 px-3 sm:px-4 py-3 flex items-center justify-between gap-2 animate-pulse">
          <div className="flex items-start sm:items-center gap-2 max-w-[1850px] w-full mx-auto text-xs sm:text-sm font-bold min-w-0">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5 sm:mt-0" />
            <span className="min-w-0 break-words">ESTADO DE EVACUACIÓN ACTIVO EN FAENA — Todos los operadores deben dirigirse al refugio minero más cercano.</span>
          </div>
          {currentUser.role !== 'operador' && (
            <button 
              onClick={() => { void handleShutdownAlarmCompletely(); }}
              className="p-1.5 hover:text-white text-rose-400 shrink-0"
              title="Cancelar estado de evacuación"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1850px] w-full mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6 lg:py-8 min-w-0 overflow-x-clip">

        {!isTabVisibleForUser(currentTab, currentUser, platformConfig) ? (
          <div className="p-8 text-center bg-slate-900/80 border border-red-900/50 rounded-2xl max-w-xl mx-auto my-12 shadow-xl">
            <Lock className="w-12 h-12 text-red-400 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-white mb-2">Ventana Bloqueada por el SuperAdministrador</h2>
            <p className="text-slate-400 text-sm mb-4">
              El SuperAdministrador ha restringido temporalmente el acceso a esta ventana para tu usuario o rol.
            </p>
            <p className="text-xs text-slate-500">
              Si necesitas acceso a este módulo operativo, comunícate con el SuperAdministrador de MineSafe IoT.
            </p>
          </div>
        ) : (
          <>
            {isTabVisibleForUser('configuracion_alertas', currentUser, platformConfig) &&
              <div hidden={currentTab !== 'dashboard' && currentTab !== 'configuracion_alertas'}>
                <GatewayUsbPanel key={labKey} criticalPending={labCriticalPending} criticalDetails={criticalLabDetails} canResolve={canResolveLab} setCriticalPending={setLabCriticalPending}
                  onLevel={handleLabLevel} onReading={handleLabReading} onLiveReadings={setLiveUsbReadings} />
              </div>}
            {labStorageError && (currentTab === 'alertas' || currentTab === 'reportes' || currentTab === 'configuracion_alertas') &&
              <p role="alert" className="my-2 text-sm text-amber-400">El navegador no pudo guardar los registros del laboratorio.</p>}
            {currentTab === 'dashboard' && (
              <DashboardView
                liveUsbReadings={liveUsbReadings}
                variables={variables}
                telemetryHistory={telemetryHistory}
                activeAlerts={activeAlerts}
                currentSite={scopedCurrentSite}
                sites={scopedSites}
                crews={scopedCrews}
                organizations={scopedOrganizations}
                activeOrganizationId={effectiveOrgId}
                onSelectOrganization={setActiveOrganizationId}
                devices={dashboardMonitoringDevices}
                activeTelemetryDeviceId={activeTelemetryDeviceId}
                onSelectTelemetryDevice={setActiveTelemetryDeviceId}
                onNavigateTab={handleSelectTab}
                onSelectSensor={(sensorId) => {
                  setSelectedSensorId(sensorId);
                  handleSelectTab('monitoreo');
                }}
                onAcknowledgeAlert={handleAcknowledgeAlert}
                onResetPageLevels={handleResetPageLevels}
                isAlarmActive={isAlarmActive}
                onToggleAlarm={handleToggleAlarm}
                onShutdownAlarmCompletely={handleShutdownAlarmCompletely}
                onToggleGatewayAlarm={handleToggleGatewayAlarm}
                isLightActive={isLightActive}
                onToggleLight={handleToggleLight}
                currentUser={currentUser}
                usersList={scopedUsers}
                onChangeUserModal={() => setShowLoginModal(true)}
                platformConfig={platformConfig}
                isFirebaseConnected={isFirebaseConnected}
                onReconnectTelemetry={handleReconnectTelemetry}
                experimentalBenchV2={experimentalBenchV2}
                onUpdateExperimentalBenchV2={setExperimentalBenchV2}
              />
            )}

            {currentTab === 'monitoreo' && (
              <MonitoringView
                devices={dashboardMonitoringDevices}
                currentSite={scopedCurrentSite}
                sites={scopedSites}
                crews={scopedCrews}
                organizations={scopedOrganizations}
                activeOrganizationId={effectiveOrgId}
                onSelectOrganization={setActiveOrganizationId}
                currentUser={currentUser}
                platformConfig={platformConfig}
                selectedSensorId={selectedSensorId}
                onSelectSensor={setSelectedSensorId}
                onSimulateGasSpike={handleSimulateGasSpike}
                onResetSensor={handleResetSensor}
              />
            )}

            {currentTab === 'alertas' && (
              <AlertsView
                labAlerts={labLog.alerts}
                onDocumentLab={documentLabAlert}
                canResolveLab={canResolveLab}
                onResolveLab={resolveLabAlert}
                alerts={scopedAlerts}
                preventiveNotices={preventiveNotices}
                devices={visibleDevices}
                currentUser={currentUser}
                platformConfig={platformConfig}
                isReadOnly={currentUser.role === 'operador'}
                onAcknowledgeAlert={handleAcknowledgeAlert}
                onResolveAlert={handleResolveAlert}
                onResolveAlertWithDetails={handleResolveAlertWithDetails}
                onTriggerForcedVentilation={handleTriggerForcedVentilation}
                onNavigateTab={handleSelectTab}
                onSelectSensor={(sensorId) => {
                  setSelectedSensorId(sensorId);
                  handleSelectTab('monitoreo');
                }}
              />
            )}

            {currentTab === 'configuracion_alertas' && activeDevice && (
              <LocalThresholdDemoPanel key={activeDevice.id}
                config={alertEngine.getConfigForDevice(activeDevice.id)}
                deviceName={activeDevice.name || activeDevice.id} />
            )}
            {currentTab === 'configuracion_alertas' && (
              <AlertConfigurationView
                devices={visibleDevices}
                currentUser={currentUser}
                platformConfig={platformConfig}
                activeOrganizationId={effectiveOrgId}
              />
            )}

            {currentTab === 'equipos' && (
              <DevicesAndRentalsView
                rentals={scopedRentals}
                assignments={scopedAssignments}
                devices={visibleDevices}
                catalogDevices={mergedRegisteredDevices}
                rtdbDevices={devices}
                crews={scopedCrews}
                usersList={scopedUsers}
                allSites={scopedSites}
                organizations={scopedOrganizations}
                currentUser={currentUser}
                platformConfig={platformConfig}
                activeOrganizationId={effectiveOrgId}
                onAddAssignment={handleAddAssignment}
                onAddRentalContract={handleAddRentalContract}
                onUpdateRentalContract={handleUpdateRentalContract}
                onRecordPayment={handleRecordPayment}
                onSaveCrew={handleSaveCrew}
                onDeleteCrew={handleDeleteCrew}
                onSelectOrganization={setActiveOrganizationId}
                onOrganizationsChanged={(changedOrg, deletedId) => {
                  setOrganizations((prev) => {
                    if (deletedId) {
                      return prev.filter((o) => o.id !== deletedId);
                    }
                    const exists = prev.some((o) => o.id === changedOrg.id);
                    return exists
                      ? prev.map((o) => (o.id === changedOrg.id ? changedOrg : o))
                      : [...prev, changedOrg];
                  });
                }}
                onCatalogDeviceUpdated={(savedReg) => {
                  setCatalogDevices((prev) => {
                    const exists = prev.some((d) => d.id === savedReg.id);
                    return exists
                      ? prev.map((d) => (d.id === savedReg.id ? savedReg : d))
                      : [savedReg, ...prev];
                  });
                  setPlatformConfig((prev) => {
                    const list = prev.registeredDevices || [];
                    const exists = list.some((d) => d.id === savedReg.id);
                    return {
                      ...prev,
                      registeredDevices: exists
                        ? list.map((d) => (d.id === savedReg.id ? savedReg : d))
                        : [...list, savedReg],
                    };
                  });
                }}
                onCatalogDeviceDeleted={(devId) => {
                  setCatalogDevices((prev) => prev.filter((d) => d.id !== devId));
                  setPlatformConfig((prev) => ({
                    ...prev,
                    registeredDevices: (prev.registeredDevices || []).filter((d) => d.id !== devId),
                  }));
                }}
                onUsersDeviceUpdated={handleUsersDeviceUpdated}
              />
            )}

            {currentTab === 'reportes' && (
              <HistoricalReportsView
                labSamples={labLog.samples}
                labAlerts={labLog.alerts}
                labConnected={usbLevel !== null}
                variables={variables}
                currentSite={scopedCurrentSite}
                currentUser={currentUser}
                platformConfig={platformConfig}
                activeDeviceId={activeDevice?.id || ''}
                activeDeviceName={activeDevice?.name || 'Sin dispositivo asignado'}
                telemetryHistory={telemetryHistory}
                alertEvents={scopedAlertEvents}
                alerts={scopedAlerts}
                onRangeChange={handleReportRangeChange}
                isHistoryLoading={isHistoryLoading}
                historyTruncated={historyTruncated}
                historyError={historyError}
              />
            )}

            {currentTab === 'faenas' && (
              <MiningSectorsView
                currentSite={scopedCurrentSite}
                allSites={scopedSites}
                assignments={scopedAssignments}
                crews={scopedCrews}
                usersList={scopedUsers}
                organizations={scopedOrganizations}
                currentUser={currentUser}
                platformConfig={platformConfig}
                activeOrganizationId={effectiveOrgId}
                onSelectSite={(siteId) => {
                  const found = scopedSites.find(s => s.id === siteId);
                  if (found) setCurrentSite(found);
                }}
                onAddSite={handleAddSite}
                onUpdateSite={handleUpdateSite}
                onToggleSiteBlock={handleToggleSiteBlock}
                onDeleteSite={handleDeleteSite}
                onSaveCrew={handleSaveCrew}
                onDeleteCrew={handleDeleteCrew}
                onNavigateTab={handleSelectTab}
              />
            )}

            {currentTab === 'usuarios' && (
              <UsersManagementView
                currentUser={currentUser}
                usersList={scopedUsers}
                organizations={scopedOrganizations}
                catalogDevices={mergedRegisteredDevices}
                activeOrganizationId={effectiveOrgId}
                onAddUser={handleAddUser}
                onUpdateUserRole={handleUpdateUserRole}
                onUpdateUserOrganization={
                  isGlobalMineSafeAdmin(currentUser.role) ? handleUpdateUserOrganization : undefined
                }
                onUpdateUserDevice={
                  isGlobalMineSafeAdmin(currentUser.role) ? handleUpdateUserDevice : undefined
                }
                onToggleUserStatus={handleToggleUserStatus}
              />
            )}

            {currentTab === 'empresas' && (
              <CompanyBulkManagementView
                currentUser={currentUser}
                organizations={scopedOrganizations}
                sites={scopedSites}
                crews={scopedCrews}
                devices={visibleDevices}
                catalogDevices={mergedRegisteredDevices}
                rtdbDevices={devices}
                usersList={isGlobalMineSafeAdmin(currentUser.role) ? usersList : scopedUsers}
                activeOrganizationId={effectiveOrgId}
                platformConfig={platformConfig}
                onSelectOrganization={setActiveOrganizationId}
                onAssignUserToOrganization={
                  isGlobalMineSafeAdmin(currentUser.role) ? handleUpdateUserOrganization : undefined
                }
                onOrganizationsChanged={(changedOrg, deletedId) => {
                  setOrganizations((prev) => {
                    if (deletedId) {
                      return prev.filter((o) => o.id !== deletedId);
                    }
                    const exists = prev.some((o) => o.id === changedOrg.id);
                    return exists
                      ? prev.map((o) => (o.id === changedOrg.id ? changedOrg : o))
                      : [...prev, changedOrg];
                  });
                }}
                onSiteSaved={(savedSite) => {
                  setSites((prev) => mergeMiningSites(prev, [savedSite]));
                  setCurrentSite((prev) => (prev.id === savedSite.id ? savedSite : prev));
                }}
                onSiteDeleted={handleDeleteSite}
                onCrewSaved={(savedCrew) => {
                  setCrews((prev) => mergeMiningCrews(prev, [savedCrew]));
                }}
                onCrewDeleted={handleDeleteCrew}
                onDeviceHierarchySaved={(savedReg) => {
                  setCatalogDevices((prev) => {
                    const exists = prev.some((d) => d.id === savedReg.id);
                    return exists
                      ? prev.map((d) => (d.id === savedReg.id ? savedReg : d))
                      : [savedReg, ...prev];
                  });
                  setPlatformConfig((prev) => {
                    const list = prev.registeredDevices || [];
                    const exists = list.some((d) => d.id === savedReg.id);
                    return {
                      ...prev,
                      registeredDevices: exists
                        ? list.map((d) => (d.id === savedReg.id ? savedReg : d))
                        : [...list, savedReg],
                    };
                  });
                }}
                onDeviceDeleted={(devId) => {
                  setCatalogDevices((prev) => prev.filter((d) => d.id !== devId));
                  setPlatformConfig((prev) => ({
                    ...prev,
                    registeredDevices: (prev.registeredDevices || []).filter((d) => d.id !== devId),
                  }));
                }}
                onUsersDeviceUpdated={handleUsersDeviceUpdated}
                onBulkImportCompleted={(result: BulkImportExecutionResult) => {
                  if (result.createdUsers.length > 0) {
                    setUsersList((prev) => {
                      const map = new Map(prev.map((u) => [u.id, u]));
                      result.createdUsers.forEach((u) => map.set(u.id, u));
                      return Array.from(map.values());
                    });
                  }
                  if (result.createdSites.length > 0) {
                    setSites((prev) => mergeMiningSites(prev, result.createdSites));
                  }
                  if (result.createdCrews.length > 0) {
                    setCrews((prev) => mergeMiningCrews(prev, result.createdCrews));
                  }
                  if (result.createdDevices.length > 0) {
                    setPlatformConfig((prev) => {
                      const map = new Map((prev.registeredDevices || []).map((d) => [d.id, d]));
                      result.createdDevices.forEach((d) => map.set(d.id, d));
                      return {
                        ...prev,
                        registeredDevices: Array.from(map.values()),
                      };
                    });
                  }
                  if (result.createdRentals.length > 0) {
                    setRentals((prev) => {
                      const map = new Map(prev.map((r) => [r.id, r]));
                      result.createdRentals.forEach((r) => map.set(r.id, r));
                      return Array.from(map.values());
                    });
                  }
                  if (result.createdAssignments.length > 0) {
                    setAssignments((prev) => {
                      const map = new Map(prev.map((a) => [a.id, a]));
                      result.createdAssignments.forEach((a) => map.set(a.id, a));
                      return Array.from(map.values());
                    });
                  }
                }}
              />
            )}

            {currentTab === 'visor_3d' && (
              <Suspense
                fallback={
                  <div className="p-10 text-center bg-slate-900/80 border border-slate-800 rounded-2xl max-w-xl mx-auto my-12">
                    <div className="w-8 h-8 rounded-full border-2 border-orange-500 border-t-transparent animate-spin mx-auto mb-3" />
                    <p className="text-sm font-semibold text-slate-200">Cargando Inspector 3D del Nodo...</p>
                  </div>
                }
              >
                <Node3DInspectorView
                  activeDevice={activeDevice}
                  showTelemetryPanel={isSectionVisibleForUser(
                    'v3d_telemetry_panel',
                    currentUser,
                    platformConfig
                  )}
                />
              </Suspense>
            )}

            {currentTab === 'gateway_3d' && (
              <Suspense
                fallback={
                  <div className="p-10 text-center bg-slate-900/80 border border-slate-800 rounded-2xl max-w-xl mx-auto my-12">
                    <div className="w-8 h-8 rounded-full border-2 border-orange-500 border-t-transparent animate-spin mx-auto mb-3" />
                    <p className="text-sm font-semibold text-slate-200">Cargando Inspector 3D del Gateway...</p>
                  </div>
                }
              >
                <Gateway3DInspectorView
                  activeDevice={activeDevice}
                  isFirebaseConnected={isFirebaseConnected}
                  showTelemetryPanel={isSectionVisibleForUser(
                    'v3d_telemetry_panel',
                    currentUser,
                    platformConfig
                  )}
                />
              </Suspense>
            )}

            {currentTab === 'superadmin_panel' && currentUser.role === 'superadmin' && (
              <SuperAdminControlView
                currentUser={currentUser}
                usersList={scopedUsers}
                platformConfig={platformConfig}
                rtdbDevices={devices}
                catalogDevices={mergedRegisteredDevices}
                organizations={organizations}
                sites={sites}
                activeOrganizationId={activeOrganizationId}
                onSelectOrganization={setActiveOrganizationId}
                onUpdateUserRole={handleUpdateUserRole}
                onToggleUserStatus={handleToggleUserStatus}
                onPreviewTextScale={setPreviewTextScalePct}
                onPreviewTypography={setPreviewTypography}
                onCatalogDeviceUpdated={(savedReg) => {
                  setCatalogDevices((prev) => {
                    const exists = prev.some((d) => d.id === savedReg.id);
                    return exists
                      ? prev.map((d) => (d.id === savedReg.id ? savedReg : d))
                      : [savedReg, ...prev];
                  });
                }}
                onCatalogDeviceDeleted={(devId) => {
                  setCatalogDevices((prev) => prev.filter((d) => d.id !== devId));
                }}
                onUsersDeviceUpdated={handleUsersDeviceUpdated}
              />
            )}

            {currentTab === 'superadmin_vistas' && currentUser.role === 'superadmin' && (
              <SuperAdminViewsCustomizerView
                currentUser={currentUser}
                platformConfig={platformConfig}
                usersList={scopedUsers}
                onConfigSaved={setPlatformConfig}
                currentSiteName={currentSite?.name}
                activeDeviceName={activeDevice?.name || activeDevice?.id}
                devicesCount={visibleDevices.length}
                activeAlertsCount={alerts.filter((a) => !a.resolved).length}
              />
            )}

            {currentTab === 'auditoria_seguridad' && canViewSecurityAuditTab(currentUser) && (
              <SecurityAuditView
                currentUser={currentUser}
                auditEvents={securityAuditEvents}
                incidents={cybersecurityIncidents}
                users={scopedUsers}
                onOpenLegalModal={(tab) => setLegalModalTab(tab)}
              />
            )}

            {currentTab === 'superadmin_docs' && currentUser.role === 'superadmin' && (
              <Suspense
                fallback={
                  <div className="p-10 text-center bg-slate-900/80 border border-slate-800 rounded-2xl max-w-xl mx-auto my-12">
                    <div className="w-8 h-8 rounded-full border-2 border-purple-500 border-t-transparent animate-spin mx-auto mb-3" />
                    <p className="text-sm font-semibold text-slate-200">Cargando Centro Documental P031...</p>
                  </div>
                }
              >
                <SuperAdminDocsView currentUser={currentUser} />
              </Suspense>
            )}
          </>
        )}

      </main>

      {/* User Credential / Carnet Modal */}
      {showLoginModal && (
        <LoginModal
          currentUser={currentUser}
          organizations={scopedOrganizations}
          sites={scopedSites}
          crews={scopedCrews}
          onLogin={handleLogin}
          onLogout={handleLogout}
          onClose={() => setShowLoginModal(false)}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />
      )}

      {/* Authenticated Change Password Modal (MS-06) */}
      {showChangePasswordModal && (
        <ChangePasswordModal
          user={currentUser}
          onClose={() => setShowChangePasswordModal(false)}
          onPasswordChanged={(updated) => setCurrentUser(updated)}
        />
      )}

      {/* Granular Typography Control Drawer (Titles, Subtitles, General Text & Small Labels) */}
      {showTypographyModal && (
        <TypographyControlModal
          currentUser={currentUser}
          effectiveTypography={effectiveTypography}
          globalTypography={globalTypography}
          hasLocalOverride={localTypographyOverride !== null}
          onPreviewLive={setPreviewTypography}
          onChangeLocal={handleLocalTypographyChange}
          onResetToGlobal={handleResetTypographyToGlobal}
          onSaveGlobal={currentUser.role === 'superadmin' ? handleSaveGlobalTypography : undefined}
          onClose={() => {
            setPreviewTypography(null);
            setShowTypographyModal(false);
          }}
        />
      )}

      {/* Emergency Evacuation & Drill Modal */}
      {showEmergencyModal && currentUser.role !== 'operador' && (
        <EmergencyModal
          onClose={() => setShowEmergencyModal(false)}
          onConfirmEvacuation={async () => {
            if (!activeDevice || !currentUser || isExperimentalBenchDevice(activeDevice) || isSimulatedDevice(activeDevice)) {
              showAlarmFeedback('Selecciona un dispositivo físico autorizado.', 'error');
              return false;
            }
            const org = activeDevice.organizationId || (effectiveOrgId === 'all' ? DEFAULT_ORGANIZATION.id : effectiveOrgId);
            if (effectiveOrgId === 'all' && org !== DEFAULT_ORGANIZATION.id) {
              showAlarmFeedback('Selecciona la organización del dispositivo antes de iniciar la emergencia.', 'error');
              return false;
            }
            try {
              await startManualAlarmInRTDB(activeDevice.id, currentUser, org, 'real');
              setEvacuationActive(true);
              soundAlert.setMuted(false);
              soundAlert.startContinuousAlarm();
              setIsAlarmActive(true);
              setIsLightActive(true);
              setDismissEmergencyBanner(false);
              showAlarmFeedback('ESP32 confirmó recepción de ENCENDER. Actuación física pendiente de comprobar.', 'success');
              return true;
            } catch (err: any) {
              showAlarmFeedback(err?.message || 'Emergencia: orden física no confirmada.', 'error');
              return false;
            }
          }}
          currentUser={currentUser}
          onTriggerSimulationEmergency={handleTriggerSimulationEmergency}
          isSimulatingDrill={isDrillActive}
          onStopDrill={handleStopDrill}
          onSaveDrillDebrief={handleSaveDrillDebrief}
        />
      )}

      {/* Consentimiento Informado Obligatorio (Ley 19.628 / Nueva Ley 21.719 / Ley 21.663) */}
      <LegalConsentGateModal
        isOpen={currentUser.legalConsentVersion !== CURRENT_LEGAL_CONSENT_VERSION}
        userName={currentUser.name}
        userEmail={currentUser.email}
        submitting={consentSubmitting}
        error={consentError}
        onAccept={handleAcceptLegalConsent}
        onOpenLegalDoc={(tab) => setLegalModalTab(tab)}
        onLogout={() => handleLogout('manual')}
      />

      {/* Aviso previo a cierre automático por inactividad (ISO/IEC 27001 — 15 min) */}
      <InactivityWarningModal
        isOpen={inactivityWarningOpen}
        secondsRemaining={inactivitySecondsLeft}
        onStayActive={handleStayActiveAfterWarning}
        onLogoutNow={() => handleLogout('manual')}
      />

      {/* Modal de Documentos Legales y Normativos */}
      <LegalComplianceModal
        isOpen={Boolean(legalModalTab)}
        initialTab={legalModalTab || 'privacidad'}
        onClose={() => setLegalModalTab(null)}
        theme={theme}
      />

      {/* Quiet Industrial Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 pt-6 pb-24 md:py-8 px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-500">
        <div className="max-w-[1850px] w-full mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap justify-center">
            <span className="font-bold text-slate-400">MineSafe IoT</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono text-cyan-300">
              Build {APP_BUILD_VERSION}
            </span>
            <span>·</span>
            <span>Sistema de Monitoreo y Alertas para Seguridad Minera</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 text-[11px]">
            <button
              type="button"
              onClick={() => setLegalModalTab('privacidad')}
              className="text-slate-400 hover:text-cyan-400 transition-colors cursor-pointer"
            >
              Privacidad (Ley 19.628 / 21.719)
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setLegalModalTab('terminos')}
              className="text-slate-400 hover:text-cyan-400 transition-colors cursor-pointer"
            >
              Términos
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setLegalModalTab('ciberseguridad')}
              className="text-slate-400 hover:text-cyan-400 transition-colors cursor-pointer"
            >
              Ley 21.663 / 21.459
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={handleExportOwnARCOPData}
              className="text-cyan-400 hover:text-cyan-300 font-semibold transition-colors cursor-pointer"
            >
              Exportar Mis Datos (ARCOP)
            </button>
          </div>
          <div>
            <span>{platformConfig.appearance.footerText}</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
