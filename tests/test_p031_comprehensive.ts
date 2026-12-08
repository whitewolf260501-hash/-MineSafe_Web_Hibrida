import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildAtomicAlertAcknowledgeDismissUpdates,
  buildAtomicAlertResolutionUpdates,
  buildAtomicPaymentUpdates,
  buildOrgScopedAttachmentPath,
  clampTextScalePct,
  clampTitleScalePct,
  clampSubtitleScalePct,
  clampSmallTextScalePct,
  DEFAULT_PLATFORM_CONFIG,
  evaluateWatchedUserStatusSnapshots,
  fetchPaginatedTelemetryHistory,
  hasAlertDescription,
  isAlertDismissedOnAcknowledge,
  isAlertResolvedWithoutDescription,
  isEquiposSubTabVisibleForUser,
  isSectionVisibleForUser,
  isTabVisibleForUser,
  isWindowPolicyLockedForRole,
  mapRTDBAlertRecord,
  mapRTDBContractToRental,
  mapTelemetrySnapshotRaw,
  normalizeHeroTitleScale,
  sanitizeDeviceHardwareId,
  validateRentalDatesAndCost,
} from '../src/services/firebase';
import {
  TelemetryCollector,
  buildTelemetryRetentionPruningMap,
} from '../src/services/telemetryCollector';
import {
  handleDeviceWriteTrigger,
  planScheduledTelemetryPruning,
} from '../firebase-functions/telemetryCollector';
import { planLegacyOrganizationBackfill } from '../scripts/migrateLegacyOrganization';
import {
  buildConsolidatedCsvContentAsync,
  buildTelemetryCsvContentAsync,
  computeTelemetryWindow,
} from '../src/components/HistoricalReportsView';
import { resolveNode3DLiveTelemetry } from '../src/components/Node3DInspectorView';
import { resolveGatewayLiveTelemetry } from '../src/components/Gateway3DInspectorView';
import { computeSectionPreviewDiff } from '../src/components/SuperAdminWindowPreview';
import {
  CURRENT_LEGAL_CONSENT_VERSION,
  DS132_DS594_NORMATIVE_LIMITS,
  INACTIVITY_TIMEOUT_MS,
  MINESAFE_SECURITY_HEADERS,
  buildAnonymizedUserData,
  buildUserPersonalDataExportJson,
  canAnonymizeUserPII,
  canExportUserARCOPData,
  canViewSecurityAuditTab,
  clearFailedLoginAttempts,
  computeSha256Hex,
  createSlidingWindowRateLimiter,
  evaluateLoginLockout,
  recordFailedLoginAttempt,
  signCsvExportWithIntegritySeal,
  validateTelemetryIngestPayload,
  verifyConstantTimeToken,
} from '../src/utils/securityCompliance';
import {
  assignWorkersToCrew,
  buildCrewMemberFromUser,
  belongsToOrganization,
  canBlockOrganization,
  canBlockOrDeleteCrew,
  canBlockOrDeleteIoTDevice,
  canBlockOrDeleteSite,
  canControlMineAlarm,
  canCreateOrEditOrganization,
  canDeleteOrganization,
  canDistributeDeviceInsideOrg,
  canManageContractsAndPayments,
  canManageCrews,
  canManageOrganizationHierarchy,
  canModifyTargetUser,
  canProvisionUserInOrganization,
  canRegisterAndAssignIoTDevices,
  canViewSystemUsersPanel,
  createEmptyTelemetryVariables,
  DEFAULT_ORGANIZATION_ID,
  filterScopedEntities,
  filterScopedUsers,
  findUserEmailConflictInOrg,
  getAuthorizedOrganizationIds,
  isDeviceBlocked,
  isDeviceVisibleToUser,
  isUnassignedDeviceOrg,
  resolveDeviceAssignmentStatus,
  resolveEffectiveOrgId,
  resolveScopedCurrentSite,
  selectBestLoginProfileForEmail,
  UNASSIGNED_DEVICE_ORG_ID,
} from '../src/utils/accessControl';
import {
  expandHierarchyRowsToEntities,
  getBulkCsvTemplate,
  getBulkJsonBundleTemplate,
  parseBulkCompanyBundle,
  parseBulkInput,
} from '../src/utils/bulkCompanyImport';
import {
  requiresPasswordResetForAccount,
  validatePasswordPolicy,
} from '../src/utils/passwordPolicy';
import { deduplicateActiveSafetyAlerts } from '../src/services/firebase';
import { alertEngine } from '../src/services/alertEngine';
import {
  P031_DELIVERABLE_FILENAMES,
  buildSuperAdminDocumentsCatalog,
  createZipArchiveUint8Array,
  parseMarkdownBlocks,
} from '../src/utils/superAdminDocs';
import {
  computeRutVerifierDigit,
  formatChileanRut,
  formatRutLive,
  isPlaceholderRut,
  validateChileanRut,
  validateEmergencyPhone,
} from '../src/utils/rut';
import { validateDateRange } from '../src/utils/dateRange';
import { getCrewMemberIdentityKey } from '../src/utils/accessControl';
import { ROOT_MARKDOWN_FILES } from '../src/data/generatedDocs';
import { MiningCrew, Organization, PlatformConfig, SafetyAlert, SensorDevice, TelemetryHistoryPoint, UserProfile } from '../src/types';

const rootDir = process.cwd();
const readRepoFile = (relPath: string) => fs.readFileSync(path.join(rootDir, relPath), 'utf8');

function makeUser(overrides: Partial<UserProfile>): UserProfile {
  return {
    id: 'usr-test',
    name: 'Usuario Prueba',
    email: 'prueba@minesafe.cl',
    role: 'operador',
    roleLabel: 'Operador',
    rut: '11.111.111-1',
    shift: 'Turno A',
    status: 'activo',
    organizationId: 'org-alpha',
    ...overrides,
  };
}

function makeDevice(overrides: Partial<SensorDevice> = {}): SensorDevice {
  return {
    id: 'device_38A839E81F84',
    code: 'device_38A839E81F84',
    organizationId: 'org-alpha',
    name: 'Nodo Prueba 1F84',
    type: 'estacion_fija',
    sectorId: 'sec-1',
    sectorName: 'Rampa Principal',
    batteryPct: 92,
    signalStrength: 'optima',
    lastPing: 'Hace 2s',
    status: 'normal',
    assignedTo: 'Operador 1',
    lastUpdateServer: Date.now(),
    gatewayOnline: true,
    rawCO: 18,
    rawPM25: 14,
    rawTemp: 22.8,
    rawHum: 46,
    metrics: {
      temperatura: 22.8,
      humedad: 46,
      co2: 450,
      co: 18,
      ch4: 0,
      o2: 20.9,
      flujoAire: 1.5,
      ruido: 68,
      polvoPM: 14,
    },
    ...overrides,
  };
}

async function runTests() {
  console.log('Running MineSafe P031 Comprehensive Integrity, Security & IoT Suite...\n');

  // ---------------------------------------------------------------------------
  // 1. Validación estructural de database.rules.json, firestore.rules y storage.rules
  // ---------------------------------------------------------------------------
  const rtdbRulesRaw = readRepoFile('database.rules.json');
  const rtdbRules = JSON.parse(rtdbRulesRaw);
  const firestoreRules = readRepoFile('firestore.rules');
  const storageRules = readRepoFile('storage.rules');

  assert.equal(rtdbRules.rules['.read'], false, 'RTDB root read disabled');
  assert.equal(rtdbRules.rules['.write'], false, 'RTDB root write disabled');
  assert.ok(
    !rtdbRulesRaw.includes('!== false'),
    'RTDB no longer uses permissive isActive !== false bypass'
  );
  assert.ok(
    !rtdbRules.rules.dispositivos['$deviceId']['.read'].includes("!data.child('organizationId').exists()"),
    'RTDB dispositivos/$deviceId read removes cross-tenant !exists() bypass'
  );
  assert.ok(
    rtdbRules.rules.dispositivos['$deviceId']['.write'].includes("auth.token.firebase.sign_in_provider === 'custom'") &&
      rtdbRules.rules.dispositivos['$deviceId']['.write'].includes('auth.token.deviceId === $deviceId'),
    'RTDB dispositivos/$deviceId enforces device custom-token binding'
  );
  assert.ok(
    rtdbRules.rules.usuarios['$userId']['.write'].includes('$userId !== auth.uid'),
    'RTDB usuarios/$userId prevents admin self-modification/self-escalation'
  );
  assert.ok(
    rtdbRules.rules.pagos['$paymentId']['.validate'].includes("root.child('contratos/' + newData.child('idContrato').val()).exists()"),
    'RTDB pagos/$paymentId enforces contract existence & org matching'
  );
  assert.ok(
    Boolean(rtdbRules.rules.simulacro['$orgId']) && Boolean(rtdbRules.rules.emergencia['$orgId']),
    'RTDB simulacro & emergencia are org-scoped under $orgId'
  );
  assert.ok(
    rtdbRules.rules.simulacros_bitacora['.indexOn'].includes('organizationId') &&
      rtdbRules.rules.bitacora_configuracion_umbrales['.indexOn'].includes('organizationId'),
    'RTDB audit logs index organizationId for scoped queries'
  );
  assert.equal(rtdbRules.rules.precarga['.write'], false, 'RTDB legacy precarga write locked');

  assert.ok(
    firestoreRules.includes('function isSameOrgMember(orgId)'),
    'firestore.rules defines isSameOrgMember(orgId)'
  );
  assert.ok(
    storageRules.includes('match /adjuntos/{organizationId}/{alertId}/{fileName}') &&
      storageRules.includes('allow update: if false') &&
      storageRules.includes('5 * 1024 * 1024') &&
      storageRules.includes("request.resource.metadata['uploadedByUid'] == request.auth.uid"),
    'storage.rules enforces org-scoped path, immutability, 5MB limit and uploader UID'
  );
  console.log('✅ 1. Firebase RTDB, Firestore & Storage rules static audit passed');

  // ---------------------------------------------------------------------------
  // 2. Backfill multiempresa idempotente (migrateLegacyOrganization.ts)
  // ---------------------------------------------------------------------------
  const legacyRoot = {
    dispositivos: {
      dev1: { CO: 20, PM2_5: 10 },
      dev2: { CO: 15, organizationId: 'org-beta' },
    },
    usuarios: {
      u1: { email: 'a@b.cl', tipoUsuario: 'operador' },
    },
    contratos: {
      c1: { contractNumber: 'C1' },
    },
    alertas: {
      a1: { title: 'Alerta 1' },
    },
    configuracion_alertas: {
      global: { pm25: {} },
      dev2: { pm25: {} },
      dev1: { pm25: {} },
    },
    simulacro: { activo: true, tipo: 'gas_critico', timestamp: 1700000000000 },
    emergencia: { activa: false },
  };
  const plan = planLegacyOrganizationBackfill(legacyRoot, 'org-minesafe-principal');
  assert.equal(plan.updates['dispositivos/dev1/organizationId'], 'org-minesafe-principal');
  assert.equal(plan.updates['dispositivos/dev2/organizationId'], undefined, 'Preserves existing orgId');
  assert.equal(plan.updates['usuarios/u1/organizationId'], 'org-minesafe-principal');
  assert.equal(plan.updates['contratos/c1/organizationId'], 'org-minesafe-principal');
  assert.equal(plan.updates['alertas/a1/organizationId'], 'org-minesafe-principal');
  assert.equal(plan.updates['configuracion_alertas/dev2/organizationId'], 'org-beta');
  assert.ok(plan.updates['simulacro/org-minesafe-principal']);
  assert.ok(plan.updates['emergencia/org-minesafe-principal']);

  const alreadyMigratedPlan = planLegacyOrganizationBackfill(
    {
      dispositivos: { dev1: { organizationId: 'org-minesafe-principal' } },
      simulacro: { 'org-minesafe-principal': { activo: false } },
    },
    'org-minesafe-principal'
  );
  assert.equal(alreadyMigratedPlan.pendingUpdates, 0, 'Migration plan is idempotent');
  console.log('✅ 2. Idempotent legacy multi-org backfill passed');

  // ---------------------------------------------------------------------------
  // 3. RBAC + Aislamiento multiempresa + Visibilidad
  // ---------------------------------------------------------------------------
  const sa = makeUser({ id: 'sa', role: 'superadmin', organizationId: 'org-alpha' });
  const admA = makeUser({ id: 'adm-a', role: 'admin', organizationId: 'org-alpha' });
  const opA = makeUser({ id: 'op-a', role: 'operador', organizationId: 'org-alpha' });
  const opB = makeUser({ id: 'op-b', role: 'operador', organizationId: 'org-beta' });
  assert.equal(canProvisionUserInOrganization(admA, 'org-beta', 'operador').allowed, false);
  assert.equal(canModifyTargetUser(admA, opB).allowed, false);
  assert.equal(canManageContractsAndPayments(admA, 'org-beta').allowed, false);
  assert.equal(canManageContractsAndPayments(sa, 'org-beta').allowed, true);
  assert.deepEqual(
    filterScopedUsers([sa, admA, opA, opB], admA, 'org-beta').map((u) => u.id),
    ['adm-a', 'op-a']
  );
  console.log('✅ 3. RBAC & organization scoping checks passed');

  // ---------------------------------------------------------------------------
  // 4. Expiración / revocación en tiempo real de sesión
  // ---------------------------------------------------------------------------
  assert.equal(
    evaluateWatchedUserStatusSnapshots({
      'uid-1': { exists: true, val: { isActive: true, status: 'activo' } },
    }),
    'activo'
  );
  assert.equal(
    evaluateWatchedUserStatusSnapshots({
      'uid-1': { exists: true, val: { isActive: false, status: 'inactivo' } },
    }),
    'inactivo'
  );
  assert.equal(
    evaluateWatchedUserStatusSnapshots({
      'uid-1': { exists: false },
      'uid-2': { exists: false },
    }),
    'deleted'
  );
  console.log('✅ 4. Live session deactivation & deletion watcher passed');

  // ---------------------------------------------------------------------------
  // 5. Consistencia atómica en cierre de alertas y pagos
  // ---------------------------------------------------------------------------
  const alertUpdates = buildAtomicAlertResolutionUpdates(
    {
      id: 'alt-123',
      code: 'ALT-123',
      organizationId: 'org-alpha',
      title: 'CO Alto',
      severity: 'critico',
      variableName: 'CO',
      sensorId: 'device_1',
      sensorCode: 'DEV1',
      sectorName: 'Nivel 4',
      recordedValue: '60 ppm',
      safeLimit: '< 25 ppm',
      timestamp: '15/11/2026 10:00',
      timestampMs: 1700000000000,
      acknowledged: false,
      resolved: false,
      suggestedAction: 'Ventilar',
    },
    {
      resolutionType: 'emergencia_real',
      comment: 'Ventilación forzada aplicada.',
      correctiveActions: 'Encendido extractor N4.',
      resolvedBy: 'Prevencionista',
      resolvedAt: '15/11/2026 10:15',
    },
    1700000900000,
    { isExistingThresholdEvent: true }
  );
  assert.equal(alertUpdates['alertas/alt-123'].status, 'resuelta');
  assert.equal(alertUpdates['alertas/alt-123'].organizationId, 'org-alpha');
  assert.equal(alertUpdates['bitacora_contingencias/alt-123'].estado, 'resuelta');
  assert.equal(alertUpdates['eventos_umbrales/alt-123/estado'], 'recuperada');

  const paymentUpdates = buildAtomicPaymentUpdates({
    contractKey: 'CNT-2026-01',
    pagoId: 'PAY-1',
    organizationId: 'org-alpha',
    amount: 240000,
    fechaPago: '2026-11-15',
    recordedBy: 'Admin',
    nowMs: 1700001000000,
  });
  assert.equal(paymentUpdates['pagos/PAY-1'].monto, 240000);
  assert.equal(paymentUpdates['pagos/PAY-1'].idContrato, 'CNT-2026-01');
  assert.equal(paymentUpdates['contratos/CNT-2026-01/paymentStatus'], 'al_dia');
  console.log('✅ 5. Atomic multi-path alert resolution & payment updates passed');

  // ---------------------------------------------------------------------------
  // 6. Contratos, fechas, montos > 0 y compatibilidad de dispositivos
  // ---------------------------------------------------------------------------
  assert.throws(
    () =>
      validateRentalDatesAndCost({
        startDate: '2026-12-01',
        endDate: '2026-11-01',
        monthlyCostClp: 200000,
        deviceCode: 'device_1',
        provider: 'MineSafe',
      }),
    /fecha de término/i
  );
  assert.throws(
    () =>
      validateRentalDatesAndCost({
        startDate: '2026-11-01',
        endDate: '2026-12-01',
        monthlyCostClp: 0,
        deviceCode: 'device_1',
        provider: 'MineSafe',
      }),
    /mayor a 0/i
  );
  assert.throws(
    () =>
      validateRentalDatesAndCost({
        startDate: '2026-11-01',
        endDate: '2026-12-01',
        monthlyCostClp: 150000,
        deviceCode: 'device_off',
        provider: 'MineSafe',
        organizationId: 'org-alpha',
        registeredDevices: [
          {
            id: 'device_off',
            name: 'Off',
            category: 'sensor',
            sectorName: 'Nivel 1',
            organizationId: 'org-alpha',
            enabled: false,
            createdAt: 1700000000000,
          },
        ],
      }),
    /deshabilitado/i
  );
  assert.throws(
    () =>
      validateRentalDatesAndCost({
        startDate: '2026-11-01',
        endDate: '2026-12-01',
        monthlyCostClp: 150000,
        deviceCode: 'device_beta',
        provider: 'MineSafe',
        organizationId: 'org-alpha',
        registeredDevices: [
          {
            id: 'device_beta',
            name: 'Beta',
            category: 'sensor',
            sectorName: 'Nivel 2',
            organizationId: 'org-beta',
            enabled: true,
            createdAt: 1700000000000,
          },
        ],
      }),
    /otra organización/i
  );
  const legacyRental = mapRTDBContractToRental('CNT-OLD', {
    idDispositivo: 'DEV-OLD',
    empresa: 'Dräger',
    fechaInicioArriendo: '2025-05-01',
    fechaFinArriendo: '2026-05-01',
    monto: 310000,
    estadoGeneral: 'Por Vencer',
  });
  assert.equal(legacyRental.paymentStatus, 'proximo_a_vencer');
  assert.equal(legacyRental.monthlyCostClp, 310000);
  console.log('✅ 6. Contract date/cost/device compatibility & legacy mapping passed');

  // ---------------------------------------------------------------------------
  // 7. Paginación completa de historial de telemetría (sin truncamiento silencioso)
  // ---------------------------------------------------------------------------
  const allSyntheticPoints: TelemetryHistoryPoint[] = Array.from({ length: 130 }, (_, i) => ({
    timestamp: 1_700_000_000_000 + i * 60_000,
    co: 10 + (i % 5),
    pm25: 12,
    temperatura: 22,
    humedad: 45,
  }));
  const paginatedResult = await fetchPaginatedTelemetryHistory(
    'device_38A839E81F84',
    {
      startMs: allSyntheticPoints[0].timestamp,
      endMs: allSyntheticPoints[allSyntheticPoints.length - 1].timestamp,
    },
    {
      pageSize: 50,
      maxPages: 10,
      fetchPage: async (cursorTs, endMs, pageSize) =>
        allSyntheticPoints
          .filter((p) => p.timestamp >= cursorTs && p.timestamp <= endMs)
          .slice(0, pageSize),
    }
  );
  assert.equal(paginatedResult.points.length, 130, 'Fetches every page across cursor');
  assert.equal(paginatedResult.pagesFetched, 3);
  assert.equal(paginatedResult.truncated, false);
  assert.equal(paginatedResult.error, null);

  const truncatedResult = await fetchPaginatedTelemetryHistory(
    'device_38A839E81F84',
    {
      startMs: allSyntheticPoints[0].timestamp,
      endMs: allSyntheticPoints[allSyntheticPoints.length - 1].timestamp,
    },
    {
      pageSize: 50,
      maxPages: 2,
      fetchPage: async (cursorTs, endMs, pageSize) =>
        allSyntheticPoints
          .filter((p) => p.timestamp >= cursorTs && p.timestamp <= endMs)
          .slice(0, pageSize),
    }
  );
  assert.equal(truncatedResult.points.length, 100);
  assert.equal(truncatedResult.truncated, true, 'Flags explicit truncation when maxPages hit');
  console.log('✅ 7. Cursor-paginated telemetry history & truncation detection passed');

  // ---------------------------------------------------------------------------
  // 8. Exportación CSV asíncrona por bloques (> 12.000 muestras) + RFC-4180
  // ---------------------------------------------------------------------------
  const largeRows = Array.from({ length: 12050 }, (_, idx) => ({
    timestamp: 1_700_000_000_000 + idx * 1000,
    value: Number((20 + (idx % 10) * 0.5).toFixed(1)),
  }));
  const csvOut = await buildTelemetryCsvContentAsync(
    {
      rows: largeRows,
      deviceId: 'device_38A839E81F84',
      variableName: 'Monóxido "CO", Galería Norte',
      unit: 'ppm',
      siteName: 'Faena Norte',
      sectorName: 'Nivel 3, Rampa',
    },
    3000
  );
  assert.ok(csvOut.startsWith('\uFEFFDispositivo,'), 'Includes UTF-8 BOM + headers');
  assert.ok(
    csvOut.includes('"Monóxido ""CO"", Galería Norte"'),
    'Escapes quotes and commas per RFC 4180'
  );
  const lineCount = csvOut.trimEnd().split('\n').length;
  assert.equal(lineCount, 12051, 'Exports header + all 12,050 rows without loss');
  console.log('✅ 8. Async chunked CSV export (12,050 rows + RFC 4180) passed');

  // ---------------------------------------------------------------------------
  // 9. Adjuntos en ruta multiempresa
  // ---------------------------------------------------------------------------
  const scopedPath = buildOrgScopedAttachmentPath(
    'org-alpha',
    'alt-999',
    'att_1',
    'evidencia informe (1).pdf'
  );
  assert.equal(
    scopedPath.storagePath,
    'adjuntos/org-alpha/alt-999/att_1_evidencia_informe__1_.pdf'
  );
  console.log('✅ 9. Org-scoped Storage attachment path builder passed');

  // ---------------------------------------------------------------------------
  // 10. Colector 24/7, validación IoT, deduplicación, fallas y retención
  // ---------------------------------------------------------------------------
  const collector = new TelemetryCollector({
    minIntervalMs: 5000,
    heartbeatIntervalMs: 30000,
    retentionDays: 90,
  });
  const baseTs = 1_700_100_000_000;
  const firstIngest = collector.processIngest(
    { deviceId: 'dev_1', organizationId: 'org-alpha', CO: 24, PM2_5: 18, temperatura: 22.5, humedad: 48 },
    baseTs
  );
  assert.equal(firstIngest.accepted, true);
  assert.equal(firstIngest.sample?.isValid, true);

  // Deduplicación rápida idéntica (< minIntervalMs)
  const dupRapid = collector.processIngest(
    { deviceId: 'dev_1', organizationId: 'org-alpha', CO: 24, PM2_5: 18, temperatura: 22.5, humedad: 48 },
    baseTs + 2000
  );
  assert.equal(dupRapid.accepted, false);
  assert.equal(dupRapid.reason, 'deduplicated_rapid');

  // Canal fuera de rango (-120°C) marca faultFields sin contaminar lectura válida de CO/PM
  const partialFault = collector.processIngest(
    { deviceId: 'dev_1', organizationId: 'org-alpha', CO: 31, PM2_5: 19, temperatura: -120, humedad: 48 },
    baseTs + 6000
  );
  assert.equal(partialFault.accepted, true);
  assert.deepEqual(partialFault.sample?.faultFields, ['temperatura']);
  assert.equal(partialFault.sample?.temperatura, null);
  assert.equal(partialFault.sample?.isValid, false);

  // Cloud Function trigger puro
  const writtenSamples: Array<{ path: string; sample: Record<string, any> }> = [];
  const fnRes = await handleDeviceWriteTrigger(
    {
      deviceId: 'dev_cf_1',
      afterData: {
        organizationId: 'org-beta',
        CO: 42,
        PM2_5: 28,
        temperatura: 24.1,
        humedad: 51,
        last_update_server: 1_700_100_050_000,
      },
    },
    async (rtdbPath, sample) => {
      writtenSamples.push({ path: rtdbPath, sample });
    }
  );
  assert.equal(fnRes.written, true);
  assert.equal(writtenSamples.length, 1);

  // Política de retención (90 días)
  const nowPruneMs = 1_700_100_000_000;
  const oldTs = nowPruneMs - 95 * 24 * 3600 * 1000;
  const recentTs = nowPruneMs - 5 * 24 * 3600 * 1000;
  const removals = buildTelemetryRetentionPruningMap(
    {
      [String(oldTs)]: { timestamp: oldTs },
      [String(recentTs)]: { timestamp: recentTs },
    },
    'dev_1',
    90,
    nowPruneMs
  );
  assert.equal(removals[`historial_telemetria/dev_1/${oldTs}`], null);
  assert.equal(removals[`historial_telemetria/dev_1/${recentTs}`], undefined);
  const scheduledRemovals = planScheduledTelemetryPruning(
    { dev_1: { [String(oldTs)]: { timestamp: oldTs } } },
    90,
    nowPruneMs
  );
  assert.equal(scheduledRemovals[`historial_telemetria/dev_1/${oldTs}`], null);
  console.log('✅ 10. 24/7 TelemetryCollector, Cloud Function trigger & 90d pruning passed');

  // ---------------------------------------------------------------------------
  // 11. Visores 3D: sin datos inventados cuando falta canal o está desconectado
  // ---------------------------------------------------------------------------
  assert.equal(resolveNode3DLiveTelemetry(makeDevice(), false, false), null, 'Simulation returns null for live override');
  const nodeLiveOk = resolveNode3DLiveTelemetry(makeDevice(), false, true);
  assert.equal(nodeLiveOk?.mode, 'vivo');
  assert.equal(nodeLiveOk?.badgeLabel, 'DATOS EN VIVO');
  assert.equal(nodeLiveOk?.temp, 22.8);

  const nodeFault = resolveNode3DLiveTelemetry(
    makeDevice({ faultFields: ['temperatura', 'CO'], rawCO: undefined }),
    false,
    true
  );
  assert.equal(nodeFault?.mode, 'falla_canal');
  assert.equal(nodeFault?.temp, null, 'Faulty temp never falls back to hardcoded 23.4');
  assert.equal(nodeFault?.co, null, 'Faulty CO never falls back to hardcoded value');

  const nodeOffline = resolveNode3DLiveTelemetry(
    makeDevice({ gatewayOnline: false, status: 'desconectado', lastUpdateServer: 0 }),
    false,
    true
  );
  assert.equal(nodeOffline?.mode, 'desconectado');
  assert.equal(nodeOffline?.hum, null);

  const gtwNoTelemetry = resolveGatewayLiveTelemetry(undefined, false);
  assert.equal(gtwNoTelemetry.mode, 'sin_telemetria');
  assert.equal(gtwNoTelemetry.co, null, 'Gateway without live telemetry never fabricates CO=45');
  assert.equal(gtwNoTelemetry.temp, null, 'Gateway without live telemetry never fabricates T=21.5');
  const gtwLive = resolveGatewayLiveTelemetry(makeDevice(), true);
  assert.equal(gtwLive.mode, 'vivo');
  assert.equal(gtwLive.badgeLabel, 'DATOS EN VIVO');
  console.log('✅ 11. 3D Node & Gateway telemetry honesty (live vs fault vs demo) passed');

  // ---------------------------------------------------------------------------
  // 12. Coherencia CI/CD GitHub Pages y configuración Vite
  // ---------------------------------------------------------------------------
  const viteCfg = readRepoFile('vite.config.ts');
  const ghWorkflow = readRepoFile('.github/workflows/deploy-pages.yml');
  assert.ok(viteCfg.includes("base: command === 'build' ? './' : '/'"), 'Relative build base preserved for GitHub Pages');
  assert.ok(
    ghWorkflow.includes('npm run lint') &&
      ghWorkflow.includes('npx eslint firestore.rules') &&
      ghWorkflow.includes('npm test') &&
      ghWorkflow.includes('npm run build'),
    'GitHub Actions workflow runs lint, rules check, unit tests, and production build'
  );
  console.log('✅ 12. GitHub Pages CI/CD pipeline & build config verified');

  // ---------------------------------------------------------------------------
  // 13. Centro Documental P031 exclusivo de SuperAdmin y generación ZIP
  // ---------------------------------------------------------------------------
  const tamperedDocsConfig = {
    ...DEFAULT_PLATFORM_CONFIG,
    visibility: {
      ...DEFAULT_PLATFORM_CONFIG.visibility,
      userOverrides: {
        ...DEFAULT_PLATFORM_CONFIG.visibility.userOverrides,
        [admA.id]: { superadmin_docs: 'allow' },
        [opA.id]: { superadmin_docs: 'allow' },
      },
    },
  } as unknown as PlatformConfig;
  assert.equal(isTabVisibleForUser('superadmin_docs', sa, tamperedDocsConfig), true, 'SuperAdmin always sees superadmin_docs');
  assert.equal(isTabVisibleForUser('superadmin_docs', admA, tamperedDocsConfig), false, 'Admin never sees superadmin_docs');
  assert.equal(isTabVisibleForUser('superadmin_docs', opA, tamperedDocsConfig), false, 'Operador never sees superadmin_docs');
  assert.equal(isTabVisibleForUser('superadmin_docs', null, tamperedDocsConfig), false, 'Null session never sees superadmin_docs');

  const docsViewSrc = readRepoFile('src/components/SuperAdminDocsView.tsx');
  assert.ok(docsViewSrc.includes('ROOT_MARKDOWN_FILES'), 'SuperAdminDocsView loads bundled deliverables manifest');
  assert.ok(!docsViewSrc.includes('import.meta.glob'), 'SuperAdminDocsView avoids import.meta.glob path issues');
  assert.ok(docsViewSrc.includes("currentUser.role !== 'superadmin'"), 'SuperAdminDocsView enforces SuperAdmin-only guard internally');

  for (const fname of P031_DELIVERABLE_FILENAMES) {
    assert.ok(typeof ROOT_MARKDOWN_FILES[fname] === 'string' && ROOT_MARKDOWN_FILES[fname].length > 100, `Generated manifest contains ${fname}`);
  }

  const rawDeliverables: Record<string, string> = {};
  for (const fname of P031_DELIVERABLE_FILENAMES) {
    rawDeliverables[fname] = readRepoFile(`documentacion/informes/${fname}`);
  }
  rawDeliverables['README.md'] = readRepoFile('README.md');

  const docsCatalog = buildSuperAdminDocumentsCatalog(rawDeliverables);
  assert.equal(docsCatalog.length, P031_DELIVERABLE_FILENAMES.length + 1);
  for (let i = 0; i < P031_DELIVERABLE_FILENAMES.length; i++) {
    assert.equal(docsCatalog[i].filename, P031_DELIVERABLE_FILENAMES[i], `P031 deliverable ordered first: ${P031_DELIVERABLE_FILENAMES[i]}`);
    assert.equal(docsCatalog[i].isP031Deliverable, true);
    assert.ok(docsCatalog[i].sizeBytes > 100);
  }

  const parsedBlocks = parseMarkdownBlocks(docsCatalog[0].content);
  assert.ok(parsedBlocks.some((b) => b.type === 'heading' && b.level === 1));
  assert.ok(parsedBlocks.some((b) => b.type === 'table'));

  const zipArchive = createZipArchiveUint8Array(
    docsCatalog.slice(0, 5).map((d) => ({ name: d.filename, content: d.content }))
  );
  assert.equal(zipArchive[0], 0x50); // 'P'
  assert.equal(zipArchive[1], 0x4b); // 'K'
  assert.equal(zipArchive[2], 0x03);
  assert.equal(zipArchive[3], 0x04);
  const eocdOffset = zipArchive.length - 22;
  assert.equal(zipArchive[eocdOffset], 0x50);
  assert.equal(zipArchive[eocdOffset + 1], 0x4b);
  assert.equal(zipArchive[eocdOffset + 2], 0x05);
  assert.equal(zipArchive[eocdOffset + 3], 0x06);
  console.log('✅ 13. SuperAdmin-only P031 docs center, RBAC guard & PKZIP export passed');

  // ---------------------------------------------------------------------------
  // 14. Admin: Creación de Empresas Propias, Aislamiento Multi-Org y Carga Masiva
  // ---------------------------------------------------------------------------
  assert.ok(
    rtdbRules.rules.organizaciones['.indexOn'].includes('ownerUid'),
    'RTDB organizaciones indexes ownerUid for admin queries'
  );
  assert.ok(
    rtdbRules.rules.organizaciones['$orgId']['.write'].includes('ownerUid'),
    'RTDB organizaciones/$orgId enforces ownerUid for admin creation/edit'
  );
  assert.ok(
    rtdbRules.rules.organizaciones['$orgId']['.write'].includes(DEFAULT_ORGANIZATION_ID),
    'RTDB protects default org from admin edits'
  );

  const ownedOrgs: Organization[] = [
    {
      id: DEFAULT_ORGANIZATION_ID,
      name: 'MineSafe Principal',
      rut: '76.111.222-3',
      industry: 'Minería',
      status: 'activa',
      createdAt: 1700000000000,
    },
    {
      id: 'org-gamma',
      name: 'Minera Gamma SpA',
      rut: '76.999.888-7',
      industry: 'Minería Subterránea',
      status: 'activa',
      createdAt: 1700000001000,
      ownerUid: admA.id,
      ownerId: admA.id,
      ownerEmail: admA.email,
    },
    {
      id: 'org-beta',
      name: 'Minera Beta S.A.',
      rut: '76.555.444-3',
      industry: 'Rajo',
      status: 'activa',
      createdAt: 1700000002000,
      ownerUid: 'adm-b',
      ownerId: 'adm-b',
      ownerEmail: 'adm-b@minesafe.cl',
    },
  ];

  // Tab visibility: empresas enabled for superadmin & admin, hidden for operador & supervisor
  const monA = makeUser({ id: 'mon-a', role: 'supervisor', organizationId: 'org-alpha' });
  assert.equal(isTabVisibleForUser('empresas', sa, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isTabVisibleForUser('empresas', admA, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isTabVisibleForUser('empresas', monA, DEFAULT_PLATFORM_CONFIG), false);
  assert.equal(isTabVisibleForUser('empresas', opA, DEFAULT_PLATFORM_CONFIG), false);

  // Admin de Empresa is strictly locked to their own Empresa (cannot create/edit/delete organizations)
  assert.equal(canCreateOrEditOrganization(admA, null).allowed, false);
  assert.equal(canCreateOrEditOrganization(admA, ownedOrgs[1]).allowed, false);
  assert.equal(canCreateOrEditOrganization(admA, ownedOrgs[0]).allowed, false);
  assert.equal(canCreateOrEditOrganization(admA, ownedOrgs[2]).allowed, false);
  assert.equal(canCreateOrEditOrganization(opA, null).allowed, false);
  assert.equal(canDeleteOrganization(admA, ownedOrgs[1]).allowed, false);
  assert.equal(canDeleteOrganization(admA, ownedOrgs[0]).allowed, false);
  assert.equal(canDeleteOrganization(admA, ownedOrgs[2]).allowed, false);

  assert.deepEqual(
    getAuthorizedOrganizationIds(admA, ownedOrgs),
    ['org-alpha']
  );
  assert.equal(resolveEffectiveOrgId(admA, 'org-gamma', ownedOrgs), 'org-alpha');
  assert.equal(resolveEffectiveOrgId(admA, 'org-beta', ownedOrgs), 'org-alpha');
  assert.equal(canProvisionUserInOrganization(admA, 'org-alpha', 'supervisor', ownedOrgs).allowed, true);
  assert.equal(canProvisionUserInOrganization(admA, 'org-gamma', 'supervisor', ownedOrgs).allowed, false);
  assert.equal(canProvisionUserInOrganization(admA, 'org-beta', 'operador', ownedOrgs).allowed, false);
  assert.equal(canManageContractsAndPayments(admA, 'org-alpha', ownedOrgs).allowed, true);
  assert.equal(canManageContractsAndPayments(admA, 'org-gamma', ownedOrgs).allowed, false);
  assert.equal(canManageContractsAndPayments(admA, 'org-beta', ownedOrgs).allowed, false);
  assert.equal(
    canModifyTargetUser(admA, makeUser({ id: 'u-alpha', organizationId: 'org-alpha' }), 'admin', ownedOrgs).allowed,
    true
  );
  assert.equal(
    canModifyTargetUser(admA, makeUser({ id: 'u-gamma', organizationId: 'org-gamma' }), 'admin', ownedOrgs).allowed,
    false
  );

  // Bulk CSV parsing (comma + semicolon + UTF-8 BOM + quotes + superadmin rejection + legacy alias)
  const usersCsvWithBomAndSuperAdmin = [
    '\uFEFFnombre;email;rut;rol;turno',
    '"Juan Pérez, Jr.";jperez@gamma.cl;16.111.222-4;operador;Turno A',
    'Ana Silva;asilva@gamma.cl;17.222.333-8;supervisor;Turno B',
    'Luis Legacy;llegacy@gamma.cl;18.444.555-7;monotoriador;Turno C',
    'Intento Escalado;hacker@gamma.cl;19.333.444-K;superadmin;Turno C',
    'Duplicado;jperez@gamma.cl;16.111.222-4;admin;Turno A',
  ].join('\n');
  const parsedUsers = parseBulkInput('users', usersCsvWithBomAndSuperAdmin, {
    organizationId: 'org-gamma',
  });
  assert.equal(parsedUsers.totalRows, 5);
  assert.equal(parsedUsers.validRows.length, 3);
  assert.equal(parsedUsers.invalidRows.length, 2);
  assert.equal(parsedUsers.validRows[0].data.name, 'Juan Pérez, Jr.');
  assert.equal(parsedUsers.validRows[1].data.role, 'supervisor');
  assert.equal(parsedUsers.validRows[2].data.role, 'supervisor');
  assert.ok(parsedUsers.invalidRows[0].errors[0].includes('SuperAdmin'));

  // Bulk CSV templates parse cleanly 100%
  const usersTpl = parseBulkInput('users', getBulkCsvTemplate('users'), { organizationId: 'org-gamma' });
  assert.equal(usersTpl.invalidRows.length, 0);
  assert.equal(usersTpl.validRows.length, 3);

  // Sites grouping (2 sectors under 1 faena -> 1 MiningSite with 2 activeSectors)
  const sitesTpl = parseBulkInput('sites', getBulkCsvTemplate('sites'), {
    organizationId: 'org-gamma',
    defaultCompanyName: 'Minera Gamma SpA',
  });
  assert.equal(sitesTpl.invalidRows.length, 0);
  assert.equal(sitesTpl.validRows.length, 1);
  assert.equal(sitesTpl.validRows[0].data.site.activeSectors.length, 2);
  assert.equal(sitesTpl.validRows[0].data.site.organizationId, 'org-gamma');

  // Rentals validation (dates, cost > 0)
  const rentalsBad = parseBulkInput(
    'rentals',
    [
      'numeroContrato,codigoDispositivo,proveedor,fechaInicio,fechaTermino,costoMensualClp',
      'CT-1,DEV-1,MineSafe,2026-12-01,2026-11-01,250000',
      'CT-2,DEV-2,MineSafe,2026-01-01,2026-12-31,0',
      'CT-3,DEV-3,MineSafe,2026-01-01,2026-12-31,250000',
    ].join('\n'),
    { organizationId: 'org-gamma' }
  );
  assert.equal(rentalsBad.validRows.length, 1);
  assert.equal(rentalsBad.invalidRows.length, 2);

  // Full JSON bundle template
  const bundleParsed = parseBulkCompanyBundle(getBulkJsonBundleTemplate(), 'org-gamma');
  assert.equal(bundleParsed.formatError, undefined);
  assert.equal(bundleParsed.organization?.valid, true);
  assert.equal(bundleParsed.users.validRows.length, 2);
  assert.equal(bundleParsed.sites.validRows.length, 1);
  assert.equal(bundleParsed.rentals.validRows.length, 1);
  assert.ok(bundleParsed.crews.validRows.length >= 1, 'JSON bundle includes crews');
  assert.ok(bundleParsed.devices.validRows.length >= 2, 'JSON bundle includes gateway & node devices');

  console.log('✅ 14. Admin company creation, ownerUid scoping & bulk CSV/JSON import passed');

  // ---------------------------------------------------------------------------
  // 15. Aislamiento estricto por nueva empresa y limitaciones de Operador/Supervisor
  // ---------------------------------------------------------------------------
  const admB = makeUser({ id: 'adm-b', email: 'adm-b@minesafe.cl', role: 'admin', organizationId: 'org-beta' });
  const admG = makeUser({ id: 'adm-g', email: 'adm-g@gamma.cl', role: 'admin', organizationId: 'org-gamma' });
  const monG = makeUser({
    id: 'mon-g',
    email: 'mon-g@gamma.cl',
    role: 'supervisor',
    roleLabel: 'Supervisor Ambiental',
    organizationId: 'org-gamma',
  });
  const opG = makeUser({
    id: 'op-g',
    email: 'op-g@gamma.cl',
    role: 'operador',
    roleLabel: 'Operador',
    organizationId: 'org-gamma',
  });
  const opPrincipal = makeUser({
    id: 'op-p',
    email: 'op@principal.cl',
    role: 'operador',
    organizationId: DEFAULT_ORGANIZATION_ID,
  });

  const mixedUsers = [sa, admA, admB, admG, opA, opB, monA, monG, opG, opPrincipal];

  // Cross-company isolation: admB (org-beta) and Principal users never see org-gamma
  assert.deepEqual(getAuthorizedOrganizationIds(admB, ownedOrgs), ['org-beta']);
  assert.deepEqual(getAuthorizedOrganizationIds(monG, ownedOrgs), ['org-gamma']);
  assert.deepEqual(getAuthorizedOrganizationIds(opG, ownedOrgs), ['org-gamma']);
  assert.deepEqual(getAuthorizedOrganizationIds(opB, ownedOrgs), ['org-beta']);

  assert.equal(resolveEffectiveOrgId(admB, 'org-gamma', ownedOrgs), 'org-beta');
  assert.equal(resolveEffectiveOrgId(monG, 'org-beta', ownedOrgs), 'org-gamma');
  assert.equal(resolveEffectiveOrgId(opG, DEFAULT_ORGANIZATION_ID, ownedOrgs), 'org-gamma');
  assert.equal(resolveEffectiveOrgId(opPrincipal, 'org-gamma', ownedOrgs), DEFAULT_ORGANIZATION_ID);

  assert.deepEqual(
    filterScopedUsers(mixedUsers, admB, 'org-beta', ownedOrgs).map((u) => u.id),
    ['adm-b', 'op-b']
  );
  assert.deepEqual(
    filterScopedUsers(mixedUsers, monG, 'org-gamma', ownedOrgs).map((u) => u.id),
    ['adm-g', 'mon-g', 'op-g']
  );
  assert.deepEqual(
    filterScopedUsers(mixedUsers, opG, 'org-alpha', ownedOrgs).map((u) => u.id),
    ['adm-g', 'mon-g', 'op-g']
  );

  // Scoped entities isolation (sites, devices, rentals, assignments)
  const mixedEntities = [
    { id: 'ent-principal', organizationId: DEFAULT_ORGANIZATION_ID },
    { id: 'ent-alpha', organizationId: 'org-alpha' },
    { id: 'ent-beta', organizationId: 'org-beta' },
    { id: 'ent-gamma', organizationId: 'org-gamma' },
  ];
  assert.deepEqual(
    filterScopedEntities(mixedEntities, admB, 'org-gamma', ownedOrgs).map((e) => e.id),
    ['ent-beta']
  );
  assert.deepEqual(
    filterScopedEntities(mixedEntities, monG, 'org-alpha', ownedOrgs).map((e) => e.id),
    ['ent-gamma']
  );
  assert.deepEqual(
    filterScopedEntities(mixedEntities, opPrincipal, 'org-gamma', ownedOrgs).map((e) => e.id),
    ['ent-principal']
  );

  // New organization with 0 sites/devices falls back to neutral empty states (no Principal/El Teniente mock leak)
  const neutralGammaSite = resolveScopedCurrentSite([], undefined, 'org-gamma', 'Minera Gamma SpA');
  assert.equal(neutralGammaSite.organizationId, 'org-gamma');
  assert.equal(neutralGammaSite.name, 'Sin faena registrada');
  assert.equal(neutralGammaSite.company, 'Minera Gamma SpA');
  assert.equal(neutralGammaSite.activeSectors.length, 0);
  assert.ok(!neutralGammaSite.name.includes('Teniente') && !neutralGammaSite.name.includes('Chuquicamata'));

  const emptyTelemetry = createEmptyTelemetryVariables();
  assert.equal(emptyTelemetry.length, 6);
  assert.ok(emptyTelemetry.every((v) => v.value === 0 && v.status === 'desconectado'));

  // Strict role lock for operador & supervisor even with tampered platformConfig overrides
  const tamperedOpMonConfig = {
    ...DEFAULT_PLATFORM_CONFIG,
    visibility: {
      ...DEFAULT_PLATFORM_CONFIG.visibility,
      userOverrides: {
        ...DEFAULT_PLATFORM_CONFIG.visibility.userOverrides,
        [monG.id]: {
          empresas: 'allow',
          usuarios: 'allow',
          superadmin_panel: 'allow',
          superadmin_docs: 'allow',
          gateway_3d: 'allow',
        },
        [opG.id]: {
          empresas: 'allow',
          usuarios: 'allow',
          superadmin_panel: 'allow',
          superadmin_docs: 'allow',
        },
      },
      userOverridesByEmail: {
        'mon-g@gamma_cl': { empresas: 'allow', usuarios: 'allow' },
        'op-g@gamma_cl': { empresas: 'allow', usuarios: 'allow' },
      },
    },
  } as unknown as PlatformConfig;

  for (const lockedTab of ['empresas', 'usuarios', 'superadmin_panel', 'superadmin_docs'] as const) {
    assert.equal(
      isTabVisibleForUser(lockedTab, monG, tamperedOpMonConfig),
      false,
      `Supervisor blocked from ${lockedTab} even with override`
    );
    assert.equal(
      isTabVisibleForUser(lockedTab, opG, tamperedOpMonConfig),
      false,
      `Operador blocked from ${lockedTab} even with override`
    );
  }
  assert.equal(
    isTabVisibleForUser('gateway_3d', monG, tamperedOpMonConfig),
    true,
    'Non-locked configurable tabs like gateway_3d still respect userOverrides'
  );

  for (const restrictedUser of [monG, opG]) {
    assert.equal(canCreateOrEditOrganization(restrictedUser, null).allowed, false);
    assert.equal(canDeleteOrganization(restrictedUser, ownedOrgs[1]).allowed, false);
    assert.equal(canManageContractsAndPayments(restrictedUser, 'org-gamma', ownedOrgs).allowed, false);
    assert.equal(canProvisionUserInOrganization(restrictedUser, 'org-gamma', 'operador', ownedOrgs).allowed, false);
    assert.equal(canModifyTargetUser(restrictedUser, admG, 'operador', ownedOrgs).allowed, false);
  }

  // Static audit of cross-tenant isolation & role guards in UI/services
  const firebaseSvcSrc = readRepoFile('src/services/firebase.ts');
  const appSrc = readRepoFile('src/App.tsx');
  const rootAppSrc = readRepoFile('src/RootApp.tsx');
  const sectorsSrc = readRepoFile('src/components/MiningSectorsView.tsx');
  const monitoringSrc = readRepoFile('src/components/MonitoringView.tsx');
  const emergencySrc = readRepoFile('src/components/EmergencyModal.tsx');
  const gatewaySecSrc = readRepoFile('src/components/ESP32GatewaySection.tsx');
  const alertCfgSrc = readRepoFile('src/components/AlertConfigurationView.tsx');

  assert.ok(rootAppSrc.includes('key={currentUser.id}'), 'RootApp keys MineSafePanel by currentUser.id to reset state on switch');
  assert.ok(
    firebaseSvcSrc.includes("if (tab === 'empresas' || tab === 'usuarios')"),
    'firebase.ts hard-locks empresas and usuarios to superadmin/admin'
  );
  assert.ok(
    firebaseSvcSrc.includes('buildOrgScopedQuery(\'dispositivos\', scope)') || firebaseSvcSrc.includes("buildOrgScopedQuery('dispositivos', scope)"),
    'firebase.ts uses org-scoped device query without unscoped fallback'
  );
  assert.ok(
    appSrc.includes('createEmptyTelemetryVariables()') && appSrc.includes('resolveScopedCurrentSite('),
    'App.tsx uses neutral scoped fallback helpers'
  );
  assert.ok(sectorsSrc.includes('canManageSites'), 'MiningSectorsView enforces read-only view for operador/supervisor');
  assert.ok(!monitoringSrc.includes('minefase-fc5f5') && !monitoringSrc.includes('assignedTo'), 'MonitoringView hides Firebase DB name and worker-to-sensor assignments');
  assert.ok(emergencySrc.includes('isAdminOrSuper'), 'EmergencyModal hides drill mode for operador/supervisor');
  assert.ok(gatewaySecSrc.includes('canControlMineAlarm'), 'ESP32GatewaySection gates alarm actuation by company admin/global admin');
  assert.ok(alertCfgSrc.includes('subscribeToAllThresholdConfigs'), 'AlertConfigurationView subscribes with org/device scope');

  console.log('✅ 15. Cross-company isolation & operador/supervisor limitations passed');

  // ---------------------------------------------------------------------------
  // 16. Bloqueo de usuarios despedidos y nueva cuenta con correo anterior en otra empresa
  // ---------------------------------------------------------------------------
  const blockedAlphaWorker = makeUser({
    id: 'uid-old-alpha',
    email: 'juan.perez@correo.cl',
    role: 'operador',
    status: 'inactivo',
    organizationId: 'org-alpha',
    blockedReason: 'Desvinculación de la empresa',
    blockedAt: 1700500000000,
    blockedBy: 'Admin Alpha',
  });
  const activeAlphaWorker = makeUser({
    id: 'uid-active-alpha',
    email: 'maria.lopez@correo.cl',
    role: 'operador',
    status: 'activo',
    organizationId: 'org-alpha',
  });
  const pendingBetaWorker = makeUser({
    id: 'pend_org_beta_1700600000_ab12',
    email: 'juan.perez@correo.cl',
    role: 'supervisor',
    status: 'activo',
    pendingActivation: true,
    organizationId: 'org-beta',
  });

  // Same company conflict vs cross-company reuse
  assert.equal(
    findUserEmailConflictInOrg([activeAlphaWorker, blockedAlphaWorker], 'maria.lopez@correo.cl', 'org-alpha').conflict,
    'active_in_same_org',
    'Rejects active duplicate inside same company'
  );
  assert.equal(
    findUserEmailConflictInOrg([activeAlphaWorker, blockedAlphaWorker], 'juan.perez@correo.cl', 'org-alpha').conflict,
    'blocked_in_same_org',
    'Flags blocked email inside same company so admin uses Desbloquear instead of duplicating'
  );
  assert.equal(
    findUserEmailConflictInOrg([activeAlphaWorker, blockedAlphaWorker], 'juan.perez@correo.cl', 'org-beta').conflict,
    'none',
    'Allows another company (org-beta) to hire/register worker using their previous email'
  );

  // Login resolution across UID states
  const activeRes = selectBestLoginProfileForEmail(
    [{ key: 'uid-active-alpha', profile: activeAlphaWorker }],
    'uid-active-alpha'
  );
  assert.equal(activeRes.resolution, 'active_direct');

  const blockedOnlyRes = selectBestLoginProfileForEmail(
    [{ key: 'uid-old-alpha', profile: blockedAlphaWorker }],
    'uid-old-alpha'
  );
  assert.equal(blockedOnlyRes.resolution, 'blocked');

  const requiresNewAccountRes = selectBestLoginProfileForEmail(
    [
      { key: 'uid-old-alpha', profile: blockedAlphaWorker },
      { key: pendingBetaWorker.id, profile: pendingBetaWorker },
    ],
    'uid-old-alpha'
  );
  assert.equal(
    requiresNewAccountRes.resolution,
    'requires_new_account',
    'Blocked user invited by Company B is guided to create a brand-new Firebase Auth account using previous email'
  );
  if (requiresNewAccountRes.resolution === 'requires_new_account') {
    assert.equal(requiresNewAccountRes.pendingEntry.profile.organizationId, 'org-beta');
    assert.equal(requiresNewAccountRes.blockedEntry.profile.organizationId, 'org-alpha');
  }

  const autoClaimRes = selectBestLoginProfileForEmail(
    [
      { key: 'uid-old-alpha', profile: blockedAlphaWorker },
      { key: pendingBetaWorker.id, profile: pendingBetaWorker },
    ],
    'uid-brand-new-beta'
  );
  assert.equal(
    autoClaimRes.resolution,
    'auto_claim_pending',
    'New Firebase Auth UID auto-claims Company B pending profile while preserving Company A blocked node'
  );

  assert.equal(
    selectBestLoginProfileForEmail([], 'uid-any').resolution,
    'not_found'
  );

  // Static audit of RTDB rules, sibling sync isolation, UI blocking & account recreation
  const usersViewSrc = readRepoFile('src/components/UsersManagementView.tsx');
  const loginViewSrc = readRepoFile('src/components/LoginView.tsx');
  const loginModalSrc = readRepoFile('src/components/LoginModal.tsx');
  const bulkViewSrc = readRepoFile('src/components/CompanyBulkManagementView.tsx');

  assert.ok(
    rtdbRules.rules.usuarios['$userId']['.write'].includes('claimedFromKey') &&
      rtdbRules.rules.usuarios['$userId']['.write'].includes("child('pendingActivation').val() === true"),
    'RTDB usuarios/$userId allows secure single-use pendingActivation claim and cleanup'
  );
  assert.ok(
    firebaseSvcSrc.includes('createNewCompanyAccountWithPreviousEmail') &&
      firebaseSvcSrc.includes('deleteUser(oldFbUser)') &&
      firebaseSvcSrc.includes("query(ref(rtdb, 'usuarios'), orderByChild('organizationId'), equalTo(targetOrg))"),
    'firebase.ts supports new-account recreation without touching previous blocked company node and scopes sibling sync by org'
  );
  assert.ok(
    usersViewSrc.includes('Bloquear') &&
      usersViewSrc.includes('Desbloquear') &&
      usersViewSrc.includes('blockedReason'),
    'UsersManagementView exposes block/unblock actions with reason tracking'
  );
  assert.ok(
    loginViewSrc.includes('createNewCompanyAccountWithPreviousEmail') &&
      loginViewSrc.includes('auth/account-recreation-required') &&
      loginModalSrc.includes('Credencial'),
    'LoginView exposes previous-email new-account flow and LoginModal renders digital credential carnet'
  );
  assert.ok(
    bulkViewSrc.includes('pendingActivation'),
    'CompanyBulkManagementView notifies admins when bulk-imported users require creating a new account with their previous email'
  );

  console.log('✅ 16. Fired-user blocking & cross-company new account with previous email passed');

  // ---------------------------------------------------------------------------
  // 17. Limitación estricta Operador: solo ver datos y descripción de alertas
  // ---------------------------------------------------------------------------
  const allNavigationTabs = [
    'dashboard',
    'monitoreo',
    'alertas',
    'configuracion_alertas',
    'equipos',
    'reportes',
    'faenas',
    'usuarios',
    'empresas',
    'visor_3d',
    'gateway_3d',
    'superadmin_panel',
    'superadmin_docs',
  ] as const;

  const tamperedAllAllowOpConfig = {
    ...DEFAULT_PLATFORM_CONFIG,
    visibility: {
      ...DEFAULT_PLATFORM_CONFIG.visibility,
      rolePermissions: {
        ...DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions,
        operador: {
          dashboard: true,
          monitoreo: true,
          alertas: true,
          configuracion_alertas: true,
          equipos: true,
          reportes: true,
          faenas: true,
          usuarios: true,
          empresas: true,
          visor_3d: true,
          gateway_3d: true,
        },
      },
      userOverrides: {
        [opG.id]: {
          dashboard: 'allow',
          monitoreo: 'allow',
          reportes: 'allow',
          faenas: 'allow',
          equipos: 'allow',
          gateway_3d: 'allow',
          visor_3d: 'allow',
          alertas: 'block',
        },
      },
    },
  } as unknown as PlatformConfig;

  assert.equal(DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions.operador.alertas, true);
  assert.equal(DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions.operador.dashboard, false);
  assert.equal(DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions.operador.monitoreo, false);
  assert.equal(DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions.operador.reportes, false);
  assert.equal(DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions.operador.faenas, false);

  for (const tab of allNavigationTabs) {
    assert.equal(
      isTabVisibleForUser(tab, opG, DEFAULT_PLATFORM_CONFIG),
      tab === 'alertas',
      `Default config allows operador ONLY alertas (checked ${tab})`
    );
    assert.equal(
      isTabVisibleForUser(tab, opG, tamperedAllAllowOpConfig),
      tab === 'alertas',
      `Even tampered config allows operador ONLY alertas (checked ${tab})`
    );
  }

  for (const sub of ['asignaciones', 'arriendos', 'pagos', 'inventario'] as const) {
    assert.equal(
      isEquiposSubTabVisibleForUser(sub, opG, tamperedAllAllowOpConfig),
      false,
      `Operador cannot access equipos sub-tab ${sub}`
    );
  }

  const alertsViewSrc = readRepoFile('src/components/AlertsView.tsx');
  const navbarSrc = readRepoFile('src/components/Navbar.tsx');
  assert.ok(
    alertsViewSrc.includes('isOperadorReadOnly') &&
      alertsViewSrc.includes('Modo Solo Lectura — Operador') &&
      alertsViewSrc.includes('{!isOperadorReadOnly && (') &&
      alertsViewSrc.includes('effectiveSubTab') &&
      alertsViewSrc.includes('alertToResolve && !isOperadorReadOnly'),
    'AlertsView enforces read-only data and descriptions for operador'
  );
  assert.ok(
    appSrc.includes("authenticatedUser.role === 'operador' ? 'alertas' : 'dashboard'") &&
      appSrc.includes('isReadOnly={currentUser.role === \'operador\'}') &&
      appSrc.includes("showEmergencyModal && currentUser.role !== 'operador'"),
    'App.tsx lands operador on alertas, sets isReadOnly, and disables EmergencyModal/alert mutations'
  );
  assert.ok(
    navbarSrc.includes('!isOperador') && navbarSrc.includes("isOperador ? 'alertas' : 'dashboard'"),
    'Navbar hides emergency trigger and routes logo to alertas for operador'
  );
  assert.ok(
    rtdbRules.rules.alertas['$alertId']['.write'].includes("tipoUsuario').val() !== 'operador'") &&
      rtdbRules.rules.bitacora_contingencias['$alertId']['.write'].includes("tipoUsuario').val() !== 'operador'") &&
      rtdbRules.rules.adjuntos['$attachmentId']['.write'].includes("tipoUsuario').val() !== 'operador'") &&
      rtdbRules.rules.eventos_umbrales['$eventId']['.write'].includes("tipoUsuario').val() !== 'operador'") &&
      rtdbRules.rules.emergencia['$orgId']['.write'].includes("tipoUsuario').val() !== 'operador'"),
    'RTDB security rules block operador writes on alerts, logs, attachments, threshold events, and emergency node'
  );

  console.log('✅ 17. Operador alert-only read-only limitation passed');

  // ---------------------------------------------------------------------------
  // 18. Rol Admin Corporativo MineSafe (admin_minesafe) y sus limitaciones
  // ---------------------------------------------------------------------------
  const admMs = makeUser({
    id: 'adm-ms-1',
    email: 'corporativo@minesafe.cl',
    role: 'admin_minesafe',
    roleLabel: 'Admin Corporativo MineSafe',
    organizationId: DEFAULT_ORGANIZATION_ID,
  });
  const admMs2 = makeUser({
    id: 'adm-ms-2',
    email: 'corporativo2@minesafe.cl',
    role: 'admin_minesafe',
    roleLabel: 'Admin Corporativo MineSafe',
    organizationId: DEFAULT_ORGANIZATION_ID,
  });

  const expectedAllowedForAdminMinesafe = new Set<string>([
    'dashboard',
    'monitoreo',
    'alertas',
    'configuracion_alertas',
    'equipos',
    'reportes',
    'faenas',
    'usuarios',
    'empresas',
  ]);
  const blockedForAdminMinesafe = [
    'visor_3d',
    'gateway_3d',
    'superadmin_panel',
    'superadmin_docs',
  ] as const;

  const tamperedAdminMinesafeConfig = {
    ...DEFAULT_PLATFORM_CONFIG,
    visibility: {
      ...DEFAULT_PLATFORM_CONFIG.visibility,
      rolePermissions: {
        ...DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions,
        admin_minesafe: {
          ...DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions.admin_minesafe!,
          visor_3d: true,
          gateway_3d: true,
        },
      },
      userOverrides: {
        [admMs.id]: {
          visor_3d: 'allow',
          gateway_3d: 'allow',
          superadmin_panel: 'allow',
          superadmin_docs: 'allow',
        },
      },
      userOverridesByEmail: {
        'corporativo@minesafe_cl': {
          visor_3d: 'allow',
          gateway_3d: 'allow',
          superadmin_panel: 'allow',
          superadmin_docs: 'allow',
        },
      },
    },
  } as unknown as PlatformConfig;

  for (const tab of allNavigationTabs) {
    const shouldSee = expectedAllowedForAdminMinesafe.has(tab);
    assert.equal(
      isTabVisibleForUser(tab, admMs, DEFAULT_PLATFORM_CONFIG),
      shouldSee,
      `Default config visibility for admin_minesafe on ${tab}`
    );
    assert.equal(
      isTabVisibleForUser(tab, admMs, tamperedAdminMinesafeConfig),
      shouldSee,
      `Tampered config still blocks 4 restricted windows for admin_minesafe (${tab})`
    );
  }
  for (const blockedTab of blockedForAdminMinesafe) {
    assert.equal(
      isTabVisibleForUser(blockedTab, admMs, tamperedAdminMinesafeConfig),
      false,
      `admin_minesafe unconditionally blocked from ${blockedTab}`
    );
  }
  for (const sub of ['asignaciones', 'arriendos', 'pagos', 'inventario'] as const) {
    assert.equal(
      isEquiposSubTabVisibleForUser(sub, admMs, DEFAULT_PLATFORM_CONFIG),
      true,
      `admin_minesafe can access equipos sub-tab ${sub}`
    );
  }

  // Global cross-company visibility & operational scoping
  assert.equal(resolveEffectiveOrgId(admMs, 'all', ownedOrgs), 'all');
  assert.equal(resolveEffectiveOrgId(admMs, 'org-gamma', ownedOrgs), 'org-gamma');
  assert.deepEqual(
    getAuthorizedOrganizationIds(admMs, ownedOrgs),
    [DEFAULT_ORGANIZATION_ID, 'org-gamma', 'org-beta']
  );
  assert.deepEqual(
    filterScopedEntities(mixedEntities, admMs, 'all', ownedOrgs).map((e) => e.id),
    ['ent-principal', 'ent-alpha', 'ent-beta', 'ent-gamma']
  );
  const admMsVisibleUsers = filterScopedUsers([sa, admMs, admMs2, ...mixedUsers.slice(1)], admMs, 'all', ownedOrgs);
  assert.ok(!admMsVisibleUsers.some((u) => u.role === 'superadmin'), 'admin_minesafe does not view/manage superadmin');
  assert.ok(admMsVisibleUsers.some((u) => u.id === 'op-b') && admMsVisibleUsers.some((u) => u.id === 'adm-g'));

  // Smart security limitations: companies & hierarchy
  assert.equal(canCreateOrEditOrganization(admMs, null).allowed, true, 'Can create new client orgs');
  assert.equal(canCreateOrEditOrganization(admMs, ownedOrgs[1]).allowed, true, 'Can edit client orgs');
  assert.equal(canCreateOrEditOrganization(admMs, ownedOrgs[0]).allowed, false, 'Cannot edit Principal org');
  assert.equal(canDeleteOrganization(admMs, ownedOrgs[1]).allowed, true, 'Admin MineSafe can delete client orgs');
  assert.equal(canDeleteOrganization(admMs, ownedOrgs[0]).allowed, false, 'Admin MineSafe cannot delete Principal org');
  assert.equal(canManageContractsAndPayments(admMs, 'org-gamma', ownedOrgs).allowed, true);

  assert.equal(canProvisionUserInOrganization(admMs, 'org-gamma', 'admin', ownedOrgs).allowed, true);
  assert.equal(canProvisionUserInOrganization(admMs, 'org-beta', 'supervisor', ownedOrgs).allowed, true);
  assert.equal(canProvisionUserInOrganization(admMs, 'org-beta', 'admin_minesafe', ownedOrgs).allowed, false);
  assert.equal(canProvisionUserInOrganization(admMs, 'org-beta', 'superadmin', ownedOrgs).allowed, false);
  assert.equal(canProvisionUserInOrganization(sa, DEFAULT_ORGANIZATION_ID, 'admin_minesafe', ownedOrgs).allowed, true);

  assert.equal(canModifyTargetUser(admMs, admB, 'operador', ownedOrgs).allowed, true);
  assert.equal(canModifyTargetUser(admMs, admMs2, 'operador', ownedOrgs).allowed, false, 'Cannot modify peer admin_minesafe');
  assert.equal(canModifyTargetUser(admMs, sa, 'operador', ownedOrgs).allowed, false, 'Cannot modify superadmin');
  assert.equal(canModifyTargetUser(admMs, admB, 'admin_minesafe', ownedOrgs).allowed, false, 'Cannot promote to admin_minesafe');
  assert.equal(canModifyTargetUser(sa, admMs, 'admin', ownedOrgs).allowed, true, 'SuperAdmin can manage admin_minesafe');

  // Bulk import blocks escalation to admin_minesafe
  const bulkWithAdminMinesafe = parseBulkInput(
    'users',
    [
      'nombre,email,rut,rol,turno',
      'Operador Valido,opvalido@gamma.cl,16.111.222-4,operador,Turno A',
      'Escalada Corporativa,corp@gamma.cl,17.222.333-8,admin_minesafe,Turno A',
    ].join('\n'),
    { organizationId: 'org-gamma' }
  );
  assert.equal(bulkWithAdminMinesafe.validRows.length, 1);
  assert.equal(bulkWithAdminMinesafe.invalidRows.length, 1);
  assert.ok(bulkWithAdminMinesafe.invalidRows[0].errors[0].includes('Admin Corporativo MineSafe'));

  // Rules, Blueprint & App/Service guards static checks
  const blueprintJson = JSON.parse(readRepoFile('firebase-blueprint.json'));
  const controlViewSrc = readRepoFile('src/components/SuperAdminControlView.tsx');
  assert.ok(blueprintJson.entities.user.properties.role.enum.includes('admin_minesafe'));
  assert.ok(firestoreRules.includes("'admin_minesafe'"));
  assert.ok(!rtdbRules.rules.configuracion_plataforma['.write'].includes('admin_minesafe'));
  assert.ok(!rtdbRules.rules.precarga['.read'].includes('admin_minesafe'));
  assert.ok(
    rtdbRules.rules.organizaciones['$orgId']['.write'].includes("tipoUsuario').val() === 'admin_minesafe' && $orgId !== 'org-minesafe-principal' && newData.exists()"),
    'RTDB allows admin_minesafe org create/update on client orgs without deletion'
  );
  assert.ok(
    rtdbRules.rules.configuracion_alertas['$targetId']['.write'].includes("tipoUsuario').val() === 'admin_minesafe' && $targetId !== 'global'"),
    'RTDB blocks admin_minesafe from global alert threshold config'
  );
  assert.ok(
    rtdbRules.rules.usuarios['$userId']['.write'].includes("tipoUsuario').val() === 'admin_minesafe'") &&
      rtdbRules.rules.usuarios['$userId']['.validate'].includes("newData.child('tipoUsuario').val() !== 'admin_minesafe'"),
    'RTDB enforces admin_minesafe cannot create/modify superadmin or peer admin_minesafe'
  );
  assert.ok(
    firebaseSvcSrc.includes('savePlatformConfig') &&
      appSrc.includes("currentUser.role !== 'superadmin'") &&
      controlViewSrc.includes('Bloqueada (Política)'),
    'Service, App, and SuperAdminControlView enforce admin_minesafe smart boundaries'
  );

  console.log('✅ 18. Admin Corporativo MineSafe (admin_minesafe) & security limitations passed');

  // ---------------------------------------------------------------------------
  // 19. Creación de cuadrillas y asignación de trabajadores a la cuadrilla
  // ---------------------------------------------------------------------------
  // RBAC: who can create/edit/delete crews & assign workers
  const inactiveAdm = makeUser({
    id: 'adm-inactive-crew',
    role: 'admin',
    status: 'inactivo',
    organizationId: 'org-alpha',
  });
  assert.equal(canManageCrews(opG, 'org-gamma', ownedOrgs).allowed, false, 'Operador cannot manage crews');
  assert.equal(canManageCrews(monG, 'org-gamma', ownedOrgs).allowed, false, 'Supervisor cannot manage crews');
  assert.equal(canManageCrews(inactiveAdm, 'org-alpha', ownedOrgs).allowed, false, 'Inactive user cannot manage crews');
  assert.equal(canManageCrews(admG, 'org-gamma', ownedOrgs).allowed, true, 'Admin can manage crews in primary org');
  assert.equal(canManageCrews(admA, 'org-alpha', ownedOrgs).allowed, true, 'Admin Alpha can manage crews in own org');
  assert.equal(canManageCrews(admA, 'org-gamma', ownedOrgs).allowed, false, 'Admin Alpha cannot manage crews in another org');
  assert.equal(canManageCrews(admG, 'org-beta', ownedOrgs).allowed, false, 'Admin cannot manage crews in non-owned third-party org');
  assert.equal(canManageCrews(admMs, 'org-alpha', ownedOrgs).allowed, true, 'admin_minesafe can manage crews across orgs');
  assert.equal(canManageCrews(sa, 'org-beta', ownedOrgs).allowed, true, 'superadmin can manage crews');

  // Worker assignment & leader deduplication logic
  const workerA = makeUser({
    id: 'usr-worker-a',
    name: 'Carlos Muñoz',
    email: 'cmunoz@gamma.cl',
    rut: '16.543.210-1',
    role: 'operador',
    organizationId: 'org-gamma',
    assignedDeviceCode: 'MS-GAS-201',
  });
  const workerB = makeUser({
    id: 'usr-worker-b',
    name: 'Elena Soto',
    email: 'esoto@gamma.cl',
    rut: '17.654.321-K',
    role: 'supervisor',
    organizationId: 'org-gamma',
  });

  const baseCrew: MiningCrew = {
    id: 'crew-test-01',
    organizationId: 'org-gamma',
    name: 'Cuadrilla Gamma Perforación',
    code: 'CUA-01',
    shift: 'Turno Mañana (07:00 - 15:30)',
    status: 'activa',
    siteId: 'site-gamma-1',
    siteName: 'Mina Gamma',
    sectorId: 'sec-gamma-1',
    sectorName: 'Nivel -320',
    members: [],
    createdAt: 1000,
    updatedAt: 1000,
  };

  const memberA = buildCrewMemberFromUser(workerA, { isLeader: true });
  const memberADup = buildCrewMemberFromUser(workerA, { isLeader: false });
  const memberB = buildCrewMemberFromUser(workerB, { isLeader: true });

  const crewWithWorkers = assignWorkersToCrew(baseCrew, [memberA, memberADup, memberB], 2000);
  assert.equal(crewWithWorkers.members.length, 2, 'Deduplicates duplicate worker entry');
  assert.equal(crewWithWorkers.leaderUserId, workerB.id, 'Last designated leader becomes sole leader');
  assert.equal(crewWithWorkers.leaderName, 'Elena Soto');
  assert.equal(crewWithWorkers.members.filter((m) => m.isLeader).length, 1, 'At most one leader per crew');
  assert.equal(crewWithWorkers.updatedAt, 2000);

  const crewAfterRemoval = assignWorkersToCrew(
    crewWithWorkers,
    crewWithWorkers.members.filter((m) => m.userId !== workerB.id),
    3000
  );
  assert.equal(crewAfterRemoval.members.length, 1);
  assert.equal(crewAfterRemoval.leaderUserId, undefined, 'Clears leaderUserId when former leader is removed');
  assert.equal(crewAfterRemoval.leaderName, undefined, 'Clears leaderName when former leader is removed');
  assert.equal(crewAfterRemoval.members[0].userId, workerA.id);

  // Rules, Blueprint & UI/App wiring static checks for Cuadrillas
  const crewMgmtSrc = readRepoFile('src/components/CrewManagementSection.tsx');
  const devicesViewSrc = readRepoFile('src/components/DevicesAndRentalsView.tsx');
  const miningSectorsSrc = readRepoFile('src/components/MiningSectorsView.tsx');

  assert.ok(
    Boolean(rtdbRules.rules.cuadrillas) &&
      Array.isArray(rtdbRules.rules.cuadrillas['.indexOn']) &&
      rtdbRules.rules.cuadrillas['.indexOn'].includes('organizationId') &&
      rtdbRules.rules.cuadrillas['$crewId']['.write'].includes("tipoUsuario').val() === 'admin'") &&
      rtdbRules.rules.cuadrillas['$crewId']['.write'].includes("tipoUsuario').val() === 'admin_minesafe'") &&
      !rtdbRules.rules.cuadrillas['$crewId']['.write'].includes("'operador'") &&
      !rtdbRules.rules.cuadrillas['$crewId']['.write'].includes("'supervisor'") &&
      !rtdbRules.rules.cuadrillas['$crewId']['.write'].includes("'monotoriador'") &&
      rtdbRules.rules.cuadrillas['$crewId']['.validate'].includes('organizationId'),
    'RTDB /cuadrillas enforces organizationId indexing, admin/corporate allowlist writes, and validation'
  );
  assert.ok(
    Boolean(blueprintJson.entities.crew) &&
      Boolean(blueprintJson.firestore['/crews/{crewId}']) &&
      firestoreRules.includes('function isValidCrew(data)') &&
      firestoreRules.includes('match /crews/{crewId}'),
    'firebase-blueprint.json and firestore.rules define validated /crews collection'
  );
  assert.ok(
    firebaseSvcSrc.includes('subscribeToRTDBCrews') &&
      firebaseSvcSrc.includes('saveCrewToRTDB') &&
      firebaseSvcSrc.includes('deleteCrewFromRTDB') &&
      crewMgmtSrc.includes('Nueva Cuadrilla') &&
      crewMgmtSrc.includes('Asignar Trabajadores') &&
      crewMgmtSrc.includes('assignWorkersToCrew') &&
      devicesViewSrc.includes('<CrewManagementSection') &&
      miningSectorsSrc.includes('<CrewManagementSection') &&
      appSrc.includes('handleSaveCrew') &&
      appSrc.includes('handleDeleteCrew') &&
      appSrc.includes('scopedCrews'),
    'Firebase service, CrewManagementSection, DevicesAndRentalsView, MiningSectorsView, and App.tsx wire crew creation and worker assignment'
  );

  assert.ok(
    usersViewSrc.includes('pendingRoleChange') &&
      usersViewSrc.includes('handleConfirmRoleChange') &&
      usersViewSrc.includes('Confirmar cambio de rol') &&
      usersViewSrc.includes('¿Estás seguro de que deseas cambiar el rol de') &&
      controlViewSrc.includes('pendingRoleChange') &&
      controlViewSrc.includes('Confirmar cambio de rol'),
    'UsersManagementView and SuperAdminControlView require confirmation modal before changing user roles'
  );

  console.log('✅ 19. Crew creation & worker assignment (cuadrillas) + role-change confirmation passed');

  // ---------------------------------------------------------------------------
  // 20. Dashboard layout order & Usuarios del Sistema role restriction
  // ---------------------------------------------------------------------------
  assert.equal(canViewSystemUsersPanel(sa), true, 'Superadmin can view system users panel');
  assert.equal(canViewSystemUsersPanel(admMs), true, 'admin_minesafe can view system users panel');
  assert.equal(canViewSystemUsersPanel(admG), true, 'admin can view system users panel');
  assert.equal(canViewSystemUsersPanel(monG), false, 'supervisor cannot view system users panel');
  assert.equal(canViewSystemUsersPanel(opG), false, 'operador cannot view system users panel');
  assert.equal(canViewSystemUsersPanel(inactiveAdm), false, 'inactive user cannot view system users panel');
  assert.equal(canViewSystemUsersPanel(null), false, 'null user cannot view system users panel');

  const dashboardViewSrc = readRepoFile('src/components/DashboardView.tsx');
  const chartAndUsersSrc = readRepoFile('src/components/InteractiveDeviceChartAndUsers.tsx');

  assert.ok(
    chartAndUsersSrc.includes("const isSuperAdmin = currentUser?.role === 'superadmin'") &&
      chartAndUsersSrc.includes('const showUsersPanel = isSuperAdmin') &&
      chartAndUsersSrc.includes('{showUsersPanel && (') &&
      chartAndUsersSrc.includes('Usuarios del Sistema') &&
      chartAndUsersSrc.includes('{betweenWelcomeAndChart}') &&
      dashboardViewSrc.includes("const isSuperAdmin = currentUser?.role === 'superadmin'") &&
      dashboardViewSrc.includes('betweenWelcomeAndChart={consolidatedAtmosphericSection}') &&
      dashboardViewSrc.includes('Nodos Activos del Total') &&
      dashboardViewSrc.includes('{showHeroDiagnostics && (') &&
      dashboardViewSrc.includes('Personal en Turno') &&
      dashboardViewSrc.includes('Profundidad Máxima'),
    'DashboardView and InteractiveDeviceChartAndUsers gate Usuarios del Sistema, Personal en Turno, and Profundidad Máxima via SuperAdmin section defaults while rendering atmospheric cards before sector chart'
  );

  console.log('✅ 20. Dashboard layout order & SuperAdmin-exclusive panels passed');

  // ---------------------------------------------------------------------------
  // 21. Validación RUT chileno mediante Módulo 11
  // ---------------------------------------------------------------------------
  // Verificación matemática exacta (casos: 0, K y 1-9)
  assert.equal(computeRutVerifierDigit('19333444'), 'K', 'DV K when 11 - remainder === 10');
  assert.equal(computeRutVerifierDigit('11111111'), '1', 'DV 1 for 11.111.111');
  assert.equal(computeRutVerifierDigit('76543210'), '3', 'DV 3 for 76.543.210');
  assert.equal(computeRutVerifierDigit('18901234'), '9', 'DV 9 for 18.901.234');
  // 12.345.678 -> 8*2+7*3+6*4+5*5+4*6+3*7+2*2+1*3 = 16+21+24+25+24+21+4+3 = 138; 138%11 = 6; 11-6 = 5
  assert.equal(computeRutVerifierDigit('12345678'), '5');
  // 10.000.013 -> 3*2+1*3+0+0+0+0+0+1*3 = 12 -> 12%11=1 -> K; wait: find body with remainder 0 -> DV '0':
  // 20.000.001 -> 1*2 + 2*3 = 8 (DV 3). 11.111.112 -> 57+2=59? 59%11=4. Let's test 12.345.685 -> ...
  // 10.000.000 -> 1*3 = 3 -> DV 8; 11.000.004 -> 4*2 + 1*2 + 1*3 = 13 (rem 2); 11.000.003 -> 3*2+1*2+1*3 = 11 -> 11%11=0 -> 11-0=11 -> '0'
  assert.equal(computeRutVerifierDigit('11000003'), '0', 'DV 0 when remainder === 0 (11 - 0 = 11)');

  const validLowerK = validateChileanRut('19333444k');
  assert.equal(validLowerK.valid, true);
  assert.equal(validLowerK.formatted, '19.333.444-K');

  const validCompactZero = validateChileanRut('11000003-0');
  assert.equal(validCompactZero.valid, true);
  assert.equal(validCompactZero.formatted, '11.000.003-0');

  assert.equal(formatChileanRut('0174567891'), '17.456.789-1');
  assert.equal(isPlaceholderRut('No registrado'), true);
  assert.equal(isPlaceholderRut('17.456.789-1'), false);

  const badCheckDigit = validateChileanRut('17.456.789-2');
  assert.equal(badCheckDigit.valid, false);
  assert.equal('expectedVerifierDigit' in badCheckDigit, false, 'MS-05: Never leaks expected verifier digit');
  assert.equal(badCheckDigit.error?.includes('esperado'), false, 'MS-05: Error text never discloses DV');
  assert.ok(badCheckDigit.error?.includes('Módulo 11'));

  assert.equal(validateChileanRut('12345').valid, false, 'Rejects too-short RUT');
  assert.equal(validateChileanRut('17.456.K89-1').valid, false, 'Rejects K in body');
  assert.equal(validateChileanRut('00.000.000-0').valid, false, 'Rejects all-zero RUT');
  assert.equal(validateChileanRut('11.111.111-1').valid, false, 'MS-05: Rejects repeated-digit artificial RUT');

  // Bulk import rejects invalid Módulo 11 RUTs in users, assignments, and org bundles
  const bulkInvalidRutUsers = parseBulkInput(
    'users',
    [
      'nombre,email,rut,rol',
      'Usuario Valido,valido@gamma.cl,174567891,operador',
      'Usuario Mal DV,maldv@gamma.cl,17.456.789-2,operador',
    ].join('\n'),
    { organizationId: 'org-gamma' }
  );
  assert.equal(bulkInvalidRutUsers.validRows.length, 1);
  assert.equal(bulkInvalidRutUsers.validRows[0].data.rut, '17.456.789-1');
  assert.equal(bulkInvalidRutUsers.invalidRows.length, 1);
  assert.ok(bulkInvalidRutUsers.invalidRows[0].errors[0].includes('Módulo 11'));

  const bulkInvalidRutAssign = parseBulkInput(
    'assignments',
    [
      'rutTrabajador,trabajador,cuadrilla,sector,codigoDispositivo',
      '18901234-9,Trabajador OK,Cuadrilla A,Sector 1,DEV-1',
      '18.901.234-5,Trabajador Mal DV,Cuadrilla A,Sector 1,DEV-2',
    ].join('\n'),
    { organizationId: 'org-gamma' }
  );
  assert.equal(bulkInvalidRutAssign.validRows.length, 1);
  assert.equal(bulkInvalidRutAssign.validRows[0].data.assignment.workerRut, '18.901.234-9');
  assert.equal(bulkInvalidRutAssign.invalidRows.length, 1);

  const badOrgBundle = parseBulkCompanyBundle(
    JSON.stringify({
      organization: { name: 'Empresa Inválida SpA', rut: '76.543.210-8' },
      users: [],
    }),
    'org-gamma'
  );
  assert.equal(badOrgBundle.organization?.valid, false);
  assert.ok(badOrgBundle.organization?.errors[0].includes('Módulo 11'));

  // Static audit of UI & service RUT validation integration (MS-05: standardized RutInput + zero DV leak)
  const orgsPanelSrc = readRepoFile('src/components/OrganizationsManagerPanel.tsx');
  assert.ok(
    firebaseSvcSrc.includes('validateChileanRut') &&
      usersViewSrc.includes('<RutInput') &&
      bulkViewSrc.includes('<RutInput') &&
      controlViewSrc.includes('<RutInput') &&
      devicesViewSrc.includes('<RutInput') &&
      orgsPanelSrc.includes('<RutInput'),
    'All RUT inputs across UI forms use standardized RutInput and firebase.ts enforces Módulo 11 validation'
  );

  console.log('✅ 21. Chilean RUT Módulo 11 validation & formatting passed');

  // ---------------------------------------------------------------------------
  // 22. Política de contraseña mínima (8 caracteres) y correo oficial minesafe99@gmail.com
  // ---------------------------------------------------------------------------
  const bulkShortPassword = parseBulkInput(
    'users',
    [
      'nombre,email,rut,rol,password',
      'Clave Corta,corta@gamma.cl,17.456.789-1,operador,1234567',
      'Clave Valida,ok8@gamma.cl,18.901.234-9,operador,Clave123',
    ].join('\n'),
    { organizationId: 'org-gamma' }
  );
  assert.equal(bulkShortPassword.validRows.length, 1);
  assert.equal(bulkShortPassword.invalidRows.length, 1);
  assert.ok(bulkShortPassword.invalidRows[0].errors[0].includes('8 caracteres'));

  const landingPageSrc = readRepoFile('src/components/PublicLanding.tsx');
  const envExampleSrc = readRepoFile('.env.example');
  const passwordModalSrc = readRepoFile('src/components/PasswordPolicyModal.tsx');
  assert.ok(
    firebaseSvcSrc.includes('validatePasswordPolicy(params.password') &&
      firebaseSvcSrc.includes('params.newPassword.length < 8') &&
      usersViewSrc.includes('validatePasswordPolicy(newPassword)') &&
      bulkViewSrc.includes('validatePasswordPolicy(defaultAuthPassword)') &&
      loginViewSrc.includes('validatePasswordPolicy') &&
      passwordModalSrc.includes('validatePasswordPolicy'),
    'All password creation/reset/bulk-import/policy paths enforce full security password policy'
  );
  assert.ok(
    landingPageSrc.includes('minesafe99@gmail.com') &&
      envExampleSrc.includes('VITE_PUBLIC_CONTACT_EMAIL="minesafe99@gmail.com"'),
    'Public contact email configured as minesafe99@gmail.com'
  );

  console.log('✅ 22. 8-character password policy & minesafe99@gmail.com contact email passed');

  // ---------------------------------------------------------------------------
  // 23. Control de tamaño de textos desde Control Maestro
  // ---------------------------------------------------------------------------
  assert.equal(DEFAULT_PLATFORM_CONFIG.appearance.textScalePct, 100);
  assert.equal(DEFAULT_PLATFORM_CONFIG.appearance.titleScalePct, 100);
  assert.equal(DEFAULT_PLATFORM_CONFIG.appearance.subtitleScalePct, 100);
  assert.equal(DEFAULT_PLATFORM_CONFIG.appearance.smallTextScalePct, 100);
  assert.equal(DEFAULT_PLATFORM_CONFIG.appearance.heroTitleScale, 'normal');
  assert.equal(clampTextScalePct(undefined), 100);
  assert.equal(clampTextScalePct(0), 100);
  assert.equal(clampTextScalePct(50), 85);
  assert.equal(clampTextScalePct(112.4), 112);
  assert.equal(clampTextScalePct(180), 130);
  assert.equal(clampTitleScalePct(50), 75);
  assert.equal(clampTitleScalePct(200), 160);
  assert.equal(clampSubtitleScalePct(50), 75);
  assert.equal(clampSubtitleScalePct(200), 150);
  assert.equal(clampSmallTextScalePct(50), 80);
  assert.equal(clampSmallTextScalePct(200), 140);
  assert.equal(normalizeHeroTitleScale('large'), 'large');
  assert.equal(normalizeHeroTitleScale('xlarge'), 'xlarge');
  assert.equal(normalizeHeroTitleScale('invalid-scale'), 'normal');

  const appSrcForTypography = readRepoFile('src/App.tsx');
  const dashboardSrcForTypography = readRepoFile('src/components/DashboardView.tsx');
  const cssSrcForTypography = readRepoFile('src/index.css');
  const typoModalSrc = readRepoFile('src/components/TypographyControlModal.tsx');
  const navbarSrcForTypo = readRepoFile('src/components/Navbar.tsx');
  assert.ok(
    controlViewSrc.includes('commitTextTypographyChange') &&
      controlViewSrc.includes('Tamaño de Textos de la Plataforma') &&
      controlViewSrc.includes('titleScalePct') &&
      controlViewSrc.includes('subtitleScalePct') &&
      controlViewSrc.includes('smallTextScalePct') &&
      controlViewSrc.includes('heroTitleScale'),
    'Control Maestro exposes granular title, subtitle, general text, small label, and hero title controls'
  );
  assert.ok(
    appSrcForTypography.includes('effectiveTextScalePct') &&
      appSrcForTypography.includes('--ms-title-scale') &&
      appSrcForTypography.includes('--ms-subtitle-scale') &&
      appSrcForTypography.includes('--ms-small-scale') &&
      appSrcForTypography.includes('data-text-scaled') &&
      appSrcForTypography.includes('TypographyControlModal') &&
      navbarSrcForTypo.includes('onOpenTypography') &&
      typoModalSrc.includes('Títulos Principales') &&
      typoModalSrc.includes('Subtítulos y Secciones') &&
      typoModalSrc.includes('Textos en General') &&
      dashboardSrcForTypography.includes('heroTitleScale') &&
      cssSrcForTypography.includes('html[data-text-scaled="true"]') &&
      cssSrcForTypography.includes('--ms-title-scale') &&
      cssSrcForTypography.includes('--ms-subtitle-scale') &&
      cssSrcForTypography.includes('--ms-small-scale'),
    '4-channel granular typography scale is wired across App, Navbar, TypographyControlModal, DashboardView, and index.css'
  );

  console.log('✅ 23. Granular typography controls (titles, subtitles, general text, small labels & modal) passed');

  // ---------------------------------------------------------------------------
  // 24. Auditoría Integral 6 Módulos (Jerarquía, Landing/Auth, Dashboard, Gateway, Monitoreo, Alertas)
  // ---------------------------------------------------------------------------
  // 24.1 Jerarquía Empresa -> Faena -> Cuadrilla -> Sector -> Dispositivo (Gateway | Nodo) y carga masiva
  assert.equal(canManageOrganizationHierarchy(sa, 'org-beta').allowed, true);
  assert.equal(canManageOrganizationHierarchy(admMs, 'org-beta').allowed, true);
  assert.equal(canManageOrganizationHierarchy(admA, 'org-alpha').allowed, true);
  assert.equal(canManageOrganizationHierarchy(admA, 'org-beta').allowed, false);
  assert.equal(canManageOrganizationHierarchy(monG, 'org-gamma').allowed, false);
  assert.equal(canManageOrganizationHierarchy(opG, 'org-gamma').allowed, false);

  const parsedHierarchy = parseBulkInput('hierarchy', getBulkCsvTemplate('hierarchy'), {
    organizationId: 'org-alpha',
    defaultCompanyName: 'Minera Alpha S.A.',
  });
  assert.equal(parsedHierarchy.invalidRows.length, 0, 'Hierarchy CSV template parses with 0 errors');
  assert.ok(parsedHierarchy.validRows.length >= 2, 'Hierarchy CSV template includes gateway and node rows');
  const expanded = expandHierarchyRowsToEntities(
    parsedHierarchy.validRows.map((r) => r.data),
    'org-alpha',
    'Minera Alpha S.A.'
  );
  assert.ok(expanded.sites.length >= 1, 'Hierarchy expands MiningSites');
  assert.ok(expanded.crews.length >= 1, 'Hierarchy expands MiningCrews');
  assert.ok(expanded.devices.some((d) => d.device.category === 'gateway'), 'Hierarchy includes gateway device');
  assert.ok(expanded.devices.some((d) => d.device.category === 'nodo'), 'Hierarchy includes nodo device');

  // 24.2 Política de contraseñas, Landing corporativa y tema claro/oscuro
  assert.equal(validatePasswordPolicy('abc123').valid, false, 'Rejects 6-char legacy password');
  assert.equal(validatePasswordPolicy('abcdefgh').valid, false, 'Requires uppercase and digit');
  assert.equal(validatePasswordPolicy('MineSafe2026').valid, true, 'Accepts strong 8+ char password');
  assert.equal(requiresPasswordResetForAccount('123456').required, true, 'Flags weak password for forced update');
  assert.equal(requiresPasswordResetForAccount('MineSafe2026', { mustChangePassword: true }).required, true, 'Flags mustChangePassword flag');
  assert.equal(requiresPasswordResetForAccount('MineSafe2026', { mustChangePassword: false }).required, false, 'Strong active password passes');
  assert.ok(
    !/prototipo|proyecto de título|universitario/i.test(landingPageSrc) &&
      landingPageSrc.includes('Empresa o Institución') &&
      landingPageSrc.includes('onToggleTheme'),
    'Landing removes university/prototype copy, uses Empresa o Institución, and exposes theme toggle'
  );

  // 24.3 Dashboard: 4 tarjetas rápidas atmosféricas visibles a todos los roles; Batería IoT, Flujo de Ventilación, Ruido y Oxígeno solo SuperAdmin
  const dualCardsSrc = readRepoFile('src/components/DualReadingSensorCards.tsx');
  const monitoringViewSrc = readRepoFile('src/components/MonitoringView.tsx');
  assert.ok(
    chartAndUsersSrc.includes('...(effectiveShowExtendedChartVars') &&
      chartAndUsersSrc.includes('Flujo de Ventilación') &&
      chartAndUsersSrc.includes('Nivel de Ruido') &&
      chartAndUsersSrc.includes('Oxígeno (O₂)') &&
      !dualCardsSrc.includes('{isSuperAdmin && (() => {') &&
      dualCardsSrc.includes('...(effectiveShowBatteryAirflow') &&
      dualCardsSrc.includes('BATERÍA DISPOSITIVO IoT') &&
      dualCardsSrc.includes('FLUJO DE VENTILACIÓN') &&
      dualCardsSrc.includes('DHT11 — Temperatura') &&
      dualCardsSrc.includes("id: 'pm25'") &&
      dualCardsSrc.includes('PM2.5 — Partículas (estimación)') &&
      dualCardsSrc.includes('PM2.5 · Simulado') &&
      dualCardsSrc.includes('PM2.5 · DEMO') &&
      dashboardViewSrc.includes("isSectionVisibleForUser('dash_gateway_section'") &&
      dashboardViewSrc.includes("isSectionVisibleForUser('dash_capabilities_grid'") &&
      chartAndUsersSrc.includes('{effectiveShowWelcomeStats && (') &&
      dashboardViewSrc.includes('Incidencias y Alertas Activas en Faena'),
    'DualReadingSensorCards shows 4 atmospheric quick cards to all roles, Dashboard gates blocks via isSectionVisibleForUser with Operador defaults limited to welcome/atmospheric/chart, and SuperAdmin retains all diagnostic sections'
  );

  // 24.4 Gateway & Alarma: Admin de empresa controla alarma propia; Resetear Página/Gateway, Luz Manual e IDs ESP32 solo SuperAdmin
  assert.equal(canControlMineAlarm(admA, 'org-alpha').allowed, true, 'Company admin can control own org alarm');
  assert.equal(canControlMineAlarm(admA, 'org-beta').allowed, false, 'Company admin cannot control other org alarm');
  assert.equal(canControlMineAlarm(sa, 'org-beta').allowed, true, 'SuperAdmin can control any org alarm');
  assert.equal(canControlMineAlarm(monA, 'org-alpha').allowed, false, 'Supervisor cannot control alarm');
  assert.equal(canControlMineAlarm(opA, 'org-alpha').allowed, false, 'Operador cannot control alarm');
  assert.ok(
    gatewaySecSrc.includes("const isSuperAdmin = Boolean(isSuperAdminProp || currentUser?.role === 'superadmin')") &&
      gatewaySecSrc.includes('Controles Técnicos ESP32 (Solo SuperAdmin)') &&
      gatewaySecSrc.includes('Resetear Página') &&
      gatewaySecSrc.includes('Resetear Gateway') &&
      gatewaySecSrc.includes('Encender Luz') &&
      monitoringViewSrc.includes("const isSuperAdmin = currentUser?.role === 'superadmin'") &&
      monitoringViewSrc.includes('Firebase RTDB: {FIREBASE_PROJECT_ID}'),
    'ESP32GatewaySection and MonitoringView restrict hardware reset/light controls, ESP32 IDs and Firebase RTDB badge strictly to SuperAdmin'
  );

  // 24.5 Alertas: Probar Sirena exclusivo SuperAdmin, deduplicación, supresión tras cierre manual, detalle in-place, rango de fechas
  const resolutionModalSrc = readRepoFile('src/components/AlertResolutionModal.tsx');
  assert.ok(
    alertsViewSrc.includes("const isSuperAdmin = currentUser?.role === 'superadmin'") &&
      alertsViewSrc.includes('Probar Sirena') &&
      alertsViewSrc.includes('alertToInspect') &&
      alertsViewSrc.includes('auditDateFrom') &&
      alertsViewSrc.includes('auditDateTo'),
    'AlertsView gates Probar Sirena strictly to SuperAdmin, preserves in-place detail modal, and keeps date-range filters in Auditoría'
  );
  assert.ok(
    resolutionModalSrc.includes('MIN_TITLE_LEN') && resolutionModalSrc.includes('MIN_COMMENT_LEN'),
    'AlertResolutionModal enforces minimum character lengths'
  );

  const dupA: SafetyAlert = {
    id: 'alt-dup-1',
    code: 'ALT-1',
    organizationId: 'org-alpha',
    title: 'CO Alto',
    severity: 'critico',
    variableName: 'Gases MQ-2 (ADC)',
    sensorId: 'dev-1',
    sensorCode: 'DEV-1',
    sectorName: 'Sector Norte',
    recordedValue: '1300 ADC',
    safeLimit: '< 1200 ADC',
    timestamp: '18/11/2026 10:00',
    timestampMs: 1_700_000_000_000,
    acknowledged: false,
    resolved: false,
    suggestedAction: 'Evacuar',
  };
  const dupB: SafetyAlert = {
    ...dupA,
    id: 'alt-dup-2',
    code: 'ALT-2',
    acknowledged: true,
    timestampMs: 1_700_000_005_000,
  };
  const deduped = deduplicateActiveSafetyAlerts([dupA, dupB]);
  assert.equal(deduped.length, 1, 'deduplicateActiveSafetyAlerts collapses duplicate active alerts');
  assert.equal(deduped[0].acknowledged, true, 'deduplicateActiveSafetyAlerts preserves acknowledged state');

  // Supresión en alertEngine al resolver manualmente (no re-crea inmediatamente la misma alerta)
  alertEngine.clearActiveIncidents();
  const suppressedDev = makeDevice({ id: 'dev_supp', rawTemp: 41 });
  alertEngine.setDeviceConfig('dev_supp', {
    dispositivo_id: 'dev_supp',
    pm25: { activo: true, notificaciones: true, preventivo: 350, advertencia: 750, critico: 1200, unidad: 'ADC', minVal: 0, maxVal: 4095, label: 'PM2.5' },
    mq2: { activo: true, notificaciones: true, preventivo: 300, advertencia: 800, critico: 1200, unidad: 'ADC', minVal: 0, maxVal: 4095, label: 'MQ-2' },
    temperatura: { activo: true, notificaciones: true, preventivo: 26, advertencia: 32, critico: 38, unidad: '°C', minVal: -20, maxVal: 80, label: 'Temperatura' },
    humedad: { activo: true, notificaciones: true, preventivo: 70, advertencia: 80, critico: 90, unidad: '%', minVal: 0, maxVal: 100, label: 'Humedad' },
    actualizado_en: Date.now(),
    actualizado_por: 'Test',
  });
  const firstCrit = alertEngine.processDeviceTelemetry(suppressedDev);
  assert.equal(firstCrit.newEvents.length, 1, 'Generates initial critical temp event');
  alertEngine.markIncidentManuallyResolved({
    ...dupA,
    id: firstCrit.newEvents[0].id,
    sensorId: 'dev_supp',
    sensorCode: 'dev_supp',
    variableName: 'Temperatura',
    severity: 'critico',
  });
  const afterManualClose = alertEngine.processDeviceTelemetry(suppressedDev);
  assert.equal(afterManualClose.newEvents.length, 0, 'Does not duplicate alert immediately after manual resolution');

  console.log('✅ 24. All 6 audit modules (hierarchy, auth/landing, dashboard, gateway, monitoring, alerts) passed');

  // ---------------------------------------------------------------------------
  // 25. Registro, Clasificación (Gateway/Nodo) y Asignación Exclusiva IoT
  // ---------------------------------------------------------------------------
  assert.equal(sanitizeDeviceHardwareId('  device_38A839E81F84 '), 'device_38A839E81F84');
  assert.equal(sanitizeDeviceHardwareId('NODO U.01/A'), 'NODO_U_01_A');
  assert.throws(() => sanitizeDeviceHardwareId('ab'), /al menos 3 caracteres/i);

  // Permisos exclusivos SuperAdmin y Admin MineSafe para registrar/asignar IDs IoT
  assert.equal(canRegisterAndAssignIoTDevices(sa).allowed, true, 'SuperAdmin can register/assign IoT devices');
  assert.equal(canRegisterAndAssignIoTDevices(admMs).allowed, true, 'Admin MineSafe can register/assign IoT devices');
  assert.equal(canRegisterAndAssignIoTDevices(admA).allowed, false, 'Company Admin cannot register new IoT hardware IDs');
  assert.equal(canRegisterAndAssignIoTDevices(monG).allowed, false, 'Supervisor cannot register IoT devices');
  assert.equal(canRegisterAndAssignIoTDevices(opG).allowed, false, 'Operador cannot register IoT devices');
  assert.equal(
    canRegisterAndAssignIoTDevices({ ...admMs, status: 'inactivo' }).allowed,
    false,
    'Inactive Admin MineSafe is blocked'
  );

  // Distribución interna de Company Admin (solo dispositivos existentes de su propia empresa)
  assert.equal(
    canDistributeDeviceInsideOrg(admA, null, 'org-alpha').allowed,
    false,
    'Company Admin cannot create unregistered device IDs'
  );
  assert.equal(
    canDistributeDeviceInsideOrg(admA, { id: 'GW-INV-1', organizationId: UNASSIGNED_DEVICE_ORG_ID }, 'org-alpha').allowed,
    false,
    'Company Admin cannot claim unassigned inventory devices'
  );
  assert.equal(
    canDistributeDeviceInsideOrg(admA, { id: 'GW-B-1', organizationId: 'org-beta' }, 'org-alpha').allowed,
    false,
    'Company Admin cannot modify devices from another company'
  );
  assert.equal(
    canDistributeDeviceInsideOrg(admA, { id: 'GW-A-1', organizationId: 'org-alpha' }, 'org-alpha').allowed,
    true,
    'Company Admin can distribute existing devices already assigned to their own company'
  );
  assert.equal(
    canDistributeDeviceInsideOrg(admMs, null, 'org-alpha').allowed,
    true,
    'Admin MineSafe can create/assign devices globally'
  );

  // Estados de asignación y aislamiento de inventario global (__unassigned__)
  assert.equal(isUnassignedDeviceOrg(undefined), true);
  assert.equal(isUnassignedDeviceOrg(''), true);
  assert.equal(isUnassignedDeviceOrg(UNASSIGNED_DEVICE_ORG_ID), true);
  assert.equal(isUnassignedDeviceOrg('org-a'), false);
  assert.equal(
    belongsToOrganization(UNASSIGNED_DEVICE_ORG_ID, DEFAULT_ORGANIZATION_ID),
    false,
    'Unassigned inventory devices never leak into default organization'
  );
  assert.equal(
    belongsToOrganization(UNASSIGNED_DEVICE_ORG_ID, 'all'),
    false,
    'Unassigned inventory devices never leak into operational dashboards'
  );

  assert.equal(
    resolveDeviceAssignmentStatus({ organizationId: UNASSIGNED_DEVICE_ORG_ID, sectorName: 'En inventario' }),
    'en_inventario'
  );
  assert.equal(
    resolveDeviceAssignmentStatus({ organizationId: 'org-a', sectorName: 'Pendiente de asignación' }),
    'asignado_empresa'
  );
  assert.equal(
    resolveDeviceAssignmentStatus({ organizationId: 'org-a', siteId: 'site-1', siteName: 'Faena Norte', sectorName: 'Pendiente de asignación' }),
    'asignado_faena'
  );
  assert.equal(
    resolveDeviceAssignmentStatus({ organizationId: 'org-a', siteId: 'site-1', siteName: 'Faena Norte', sectorId: 'sec-1', sectorName: 'Galería Sur' }),
    'asignado_sector'
  );

  // Verificación estática de reglas RTDB y componentes de registro/asignación
  assert.ok(rtdbRules.rules.catalogo_dispositivos, 'RTDB rules define /catalogo_dispositivos');
  assert.ok(
    rtdbRules.rules.catalogo_dispositivos.$deviceId['.write'].includes("admin_minesafe") &&
      rtdbRules.rules.catalogo_dispositivos.$deviceId['.write'].includes("data.exists() && newData.exists()"),
    '/catalogo_dispositivos allows SuperAdmin & Admin MineSafe full management while restricting Company Admin to existing devices'
  );
  assert.ok(
    rtdbRules.rules.dispositivos.$deviceId['.write'].includes("data.exists() && data.child('organizationId').val() !== '__unassigned__'"),
    '/dispositivos blocks Company Admin from creating brand-new device IDs or claiming unassigned inventory'
  );
  assert.ok(
    !rtdbRules.rules.configuracion_plataforma['.write'].includes('admin_minesafe'),
    'Platform master config remains strictly SuperAdmin-only'
  );

  const deviceRegistryPanelSrc = readRepoFile('src/components/DeviceRegistryAndAssignmentPanel.tsx');
  assert.ok(
    firebaseSvcSrc.includes('registerIoTDeviceInRTDB') &&
      firebaseSvcSrc.includes('assignOrTransferIoTDeviceInRTDB') &&
      firebaseSvcSrc.includes('subscribeToDeviceCatalog') &&
      deviceRegistryPanelSrc.includes('Dejar en Inventario (Sin asignar)') &&
      deviceRegistryPanelSrc.includes('Asignar directamente a Empresa + Faena') &&
      deviceRegistryPanelSrc.includes('Historial de Trazabilidad del Equipo') &&
      bulkViewSrc.includes('DeviceRegistryAndAssignmentPanel') &&
      controlViewSrc.includes('DeviceRegistryAndAssignmentPanel'),
    'UI and Firebase service wire full IoT device registration, classification, transfer, unassignment, and traceability'
  );

  console.log('✅ 25. IoT Device Registration, Classification (Gateway/Nodo), Exclusive RBAC & Traceability passed');

  // 26. Dynamic Policy Lock / Unlock in Control Maestro (Desbloquear por Política & Bloquear por Política)
  assert.equal(
    isWindowPolicyLockedForRole('operador', 'dashboard', DEFAULT_PLATFORM_CONFIG),
    true,
    'Operador dashboard is policy-locked by default'
  );
  assert.equal(
    isWindowPolicyLockedForRole('admin_minesafe', 'visor_3d', DEFAULT_PLATFORM_CONFIG),
    true,
    'Admin MineSafe visor_3d is policy-locked by default'
  );
  assert.equal(
    isWindowPolicyLockedForRole('admin', 'reportes', DEFAULT_PLATFORM_CONFIG),
    false,
    'Admin reportes is NOT policy-locked by default'
  );

  // 26a. Granular unlock by policy for Operador (dashboard only)
  const granularUnlockOpConfig: PlatformConfig = {
    ...DEFAULT_PLATFORM_CONFIG,
    visibility: {
      ...DEFAULT_PLATFORM_CONFIG.visibility,
      rolePermissions: {
        ...DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions,
        operador: {
          ...DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions.operador,
          dashboard: true,
        },
      },
      policyLocks: {
        operadorStrictPolicy: true,
        adminMineSafe3DPolicy: true,
        roleWindowPolicyLocks: {
          operador: { dashboard: false },
        },
      },
    },
  };
  assert.equal(
    isTabVisibleForUser('dashboard', opA, granularUnlockOpConfig),
    true,
    'Granular policy unlock allows Operador to view dashboard'
  );
  assert.equal(
    isTabVisibleForUser('faenas', opA, granularUnlockOpConfig),
    false,
    'Other Operador tabs remain policy-locked when only dashboard is unlocked'
  );

  // 26b. Global unlock of Operador strict policy + Equipos sub-tabs
  const globalUnlockOpConfig: PlatformConfig = {
    ...DEFAULT_PLATFORM_CONFIG,
    visibility: {
      ...DEFAULT_PLATFORM_CONFIG.visibility,
      rolePermissions: {
        ...DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions,
        operador: {
          ...DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions.operador,
          dashboard: true,
          monitoreo: true,
          equipos: true,
        },
      },
      equiposSubTabRolePermissions: {
        ...DEFAULT_PLATFORM_CONFIG.visibility.equiposSubTabRolePermissions!,
        operador: {
          asignaciones: true,
          arriendos: false,
          pagos: false,
          inventario: true,
          dispositivos: false,
          empresas: false,
        },
      },
      policyLocks: {
        operadorStrictPolicy: false,
        adminMineSafe3DPolicy: false,
        roleWindowPolicyLocks: {},
      },
    },
  };
  assert.equal(isTabVisibleForUser('monitoreo', opA, globalUnlockOpConfig), true);
  assert.equal(isTabVisibleForUser('equipos', opA, globalUnlockOpConfig), true);
  assert.equal(isEquiposSubTabVisibleForUser('asignaciones', opA, globalUnlockOpConfig), true);
  assert.equal(isEquiposSubTabVisibleForUser('arriendos', opA, globalUnlockOpConfig), false);
  assert.equal(isEquiposSubTabVisibleForUser('dispositivos', opA, globalUnlockOpConfig), false);
  assert.equal(isEquiposSubTabVisibleForUser('empresas', opA, globalUnlockOpConfig), false);
  assert.equal(isEquiposSubTabVisibleForUser('dispositivos', admA, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isEquiposSubTabVisibleForUser('empresas', admA, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(
    isTabVisibleForUser('empresas', opA, globalUnlockOpConfig),
    false,
    'Empresas remains policy-protected for Operador unless explicitly unlocked by cell'
  );

  // 26c. Unlocking Admin MineSafe 3D policy allows visor_3d & gateway_3d
  const unlocked3DAdminMsConfig: PlatformConfig = {
    ...globalUnlockOpConfig,
    visibility: {
      ...globalUnlockOpConfig.visibility,
      rolePermissions: {
        ...globalUnlockOpConfig.visibility.rolePermissions,
        admin_minesafe: {
          ...DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions.admin_minesafe!,
          visor_3d: true,
          gateway_3d: true,
        },
      },
    },
  };
  assert.equal(isTabVisibleForUser('visor_3d', admMs, unlocked3DAdminMsConfig), true);
  assert.equal(isTabVisibleForUser('gateway_3d', admMs, unlocked3DAdminMsConfig), true);

  // 26d. Explicitly locking ANY window by policy for Admin overrides both rolePermissions AND userOverrides
  const adminPolicyLockedConfig: PlatformConfig = {
    ...DEFAULT_PLATFORM_CONFIG,
    visibility: {
      ...DEFAULT_PLATFORM_CONFIG.visibility,
      rolePermissions: {
        ...DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions,
        admin: {
          ...DEFAULT_PLATFORM_CONFIG.visibility.rolePermissions.admin,
          reportes: true,
        },
      },
      userOverrides: {
        [admA.id]: { reportes: 'allow' },
      },
      policyLocks: {
        operadorStrictPolicy: true,
        adminMineSafe3DPolicy: true,
        roleWindowPolicyLocks: {
          admin: { reportes: true },
        },
      },
    },
  };
  assert.equal(
    isWindowPolicyLockedForRole('admin', 'reportes', adminPolicyLockedConfig),
    true,
    'Admin reportes is explicitly locked by policy'
  );
  assert.equal(
    isTabVisibleForUser('reportes', admA, adminPolicyLockedConfig),
    false,
    'Policy lock overrides both rolePermissions=true and userOverrides=allow for Admin'
  );
  assert.equal(
    isTabVisibleForUser('reportes', sa, adminPolicyLockedConfig),
    true,
    'SuperAdmin is never locked out by role policy locks'
  );

  // 26e. Static check that SuperAdminControlView exposes interactive policy lock & unlock buttons and DevicesAndRentalsView includes Dispositivos & Empresas sub-tabs
  const devicesAndRentalsSrc = readRepoFile('src/components/DevicesAndRentalsView.tsx');
  assert.ok(
    controlViewSrc.includes('handleToggleRolePolicyLock') &&
      controlViewSrc.includes('handleToggleWindowPolicyLock') &&
      controlViewSrc.includes('Desbloquear Política') &&
      controlViewSrc.includes('Bloquear por Política') &&
      devicesAndRentalsSrc.includes('Dispositivos (Sensores y Gateways)') &&
      devicesAndRentalsSrc.includes('Empresas / Organizaciones') &&
      devicesAndRentalsSrc.includes('DeviceRegistryAndAssignmentPanel') &&
      devicesAndRentalsSrc.includes('OrganizationsManagerPanel'),
    'SuperAdminControlView exposes policy lock/unlock controls and DevicesAndRentalsView exposes Dispositivos & Empresas sub-tabs'
  );

  console.log('✅ 26. Dynamic Policy Lock / Unlock & New Equipos Sub-Tabs passed');

  // ---------------------------------------------------------------------------
  // 27. MONITORING VIEW & APP CANONICAL SITE RESOLUTION & FILTER CONSISTENCY
  // ---------------------------------------------------------------------------
  const monitoringUpdatedSrc = readRepoFile('src/components/MonitoringView.tsx');
  const appUpdatedSrc = readRepoFile('src/App.tsx');
  const registryPanelUpdatedSrc = readRepoFile('src/components/DeviceRegistryAndAssignmentPanel.tsx');

  assert.ok(
    !monitoringUpdatedSrc.includes('device.siteName || currentSite.name') &&
      !monitoringUpdatedSrc.includes('selectedDevice.siteName || currentSite.name'),
    'MonitoringView does not display misleading currentSite.name fallback on unassigned devices'
  );
  assert.ok(
    monitoringUpdatedSrc.includes('resolveDeviceSite') &&
      monitoringUpdatedSrc.includes('deviceMatchesSiteFilter') &&
      monitoringUpdatedSrc.includes('resolveDeviceCrew') &&
      monitoringUpdatedSrc.includes('deviceMatchesCrewFilter') &&
      monitoringUpdatedSrc.includes('Sin faena asignada') &&
      monitoringUpdatedSrc.includes('__unassigned__'),
    'MonitoringView resolves canonical site/crew IDs & names and supports filtering unassigned devices'
  );
  assert.ok(
    appUpdatedSrc.includes('resolveCanonicalSite') &&
      appUpdatedSrc.includes('explicitlyWithoutSite') &&
      registryPanelUpdatedSrc.includes('matchesSiteByName'),
    'App.tsx hydrates canonical siteId/siteName and DeviceRegistryAndAssignmentPanel matches by siteId or normalized siteName'
  );

  console.log('✅ 27. MonitoringView & App Canonical Site Filter Consistency passed');

  // ---------------------------------------------------------------------------
  // 28. SUPERADMIN "VISTAS Y BLOQUES" (PER-ROLE & PER-USER SECTION VISIBILITY)
  // ---------------------------------------------------------------------------
  assert.equal(isTabVisibleForUser('superadmin_vistas', sa, DEFAULT_PLATFORM_CONFIG), true, 'SuperAdmin sees Vistas y Bloques tab');
  assert.equal(isTabVisibleForUser('superadmin_vistas', admMs, DEFAULT_PLATFORM_CONFIG), false, 'admin_minesafe cannot access Vistas y Bloques');
  assert.equal(isTabVisibleForUser('superadmin_vistas', admA, DEFAULT_PLATFORM_CONFIG), false, 'admin cannot access Vistas y Bloques');
  assert.equal(isTabVisibleForUser('superadmin_vistas', monA, DEFAULT_PLATFORM_CONFIG), false, 'supervisor cannot access Vistas y Bloques');
  assert.equal(isTabVisibleForUser('superadmin_vistas', opA, DEFAULT_PLATFORM_CONFIG), false, 'operador cannot access Vistas y Bloques');

  // Default section visibility preserves exact expected UX per role
  assert.equal(isSectionVisibleForUser('dash_hero_diagnostics', sa, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isSectionVisibleForUser('dash_hero_diagnostics', admA, DEFAULT_PLATFORM_CONFIG), false);
  assert.equal(isSectionVisibleForUser('dash_dual_quick_core', opA, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isSectionVisibleForUser('dash_dual_diagnostic_row', opA, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isSectionVisibleForUser('dash_sector_chart', opA, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isSectionVisibleForUser('dash_welcome_banner', opA, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isSectionVisibleForUser('dash_hero_metrics', opA, DEFAULT_PLATFORM_CONFIG), false);
  assert.equal(isSectionVisibleForUser('dash_gateway_section', opA, DEFAULT_PLATFORM_CONFIG), false);
  assert.equal(isSectionVisibleForUser('dash_capabilities_grid', opA, DEFAULT_PLATFORM_CONFIG), false);
  assert.equal(isSectionVisibleForUser('dash_dual_battery_airflow', opA, DEFAULT_PLATFORM_CONFIG), false);
  assert.equal(isSectionVisibleForUser('dash_dual_battery_airflow', admA, DEFAULT_PLATFORM_CONFIG), false);
  assert.equal(isSectionVisibleForUser('dash_gateway_section', admA, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isSectionVisibleForUser('alerts_siren_test', admA, DEFAULT_PLATFORM_CONFIG), false);
  assert.equal(isSectionVisibleForUser('alerts_siren_test', sa, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isSectionVisibleForUser('mon_tech_diagnostics', admA, DEFAULT_PLATFORM_CONFIG), false);
  assert.equal(isSectionVisibleForUser('mon_filters_bar', admA, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isSectionVisibleForUser('rep_export_csv', monA, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isSectionVisibleForUser('v3d_telemetry_panel', admA, DEFAULT_PLATFORM_CONFIG), true);

  // Role-level customization & per-user UID/email overrides (SuperAdmin stays unaffected)
  const customSectionsConfig: PlatformConfig = {
    ...DEFAULT_PLATFORM_CONFIG,
    visibility: {
      ...DEFAULT_PLATFORM_CONFIG.visibility,
      sectionRolePermissions: {
        ...DEFAULT_PLATFORM_CONFIG.visibility.sectionRolePermissions,
        operador: {
          ...DEFAULT_PLATFORM_CONFIG.visibility.sectionRolePermissions!.operador,
          dash_hero_metrics: true,
          dash_gateway_section: true,
        },
        admin: {
          ...DEFAULT_PLATFORM_CONFIG.visibility.sectionRolePermissions!.admin,
          dash_users_panel: true,
          alerts_siren_test: true,
          rep_export_csv: false,
          v3d_telemetry_panel: false,
        },
      },
      sectionUserOverrides: {
        [opA.id]: {
          dash_gateway_section: 'block',
          dash_dual_battery_airflow: 'allow',
        },
      },
      sectionUserOverridesByEmail: {
        [admA.email.toLowerCase().replace(/[.#$[\]/]/g, '_')]: {
          rep_export_csv: 'allow',
          mon_filters_bar: 'block',
        },
      },
    },
  };

  // Operador role gets dash_hero_metrics=true, while opA specifically blocks dash_gateway_section and allows dash_dual_battery_airflow
  assert.equal(isSectionVisibleForUser('dash_hero_metrics', opA, customSectionsConfig), true);
  assert.equal(isSectionVisibleForUser('dash_gateway_section', opA, customSectionsConfig), false);
  assert.equal(isSectionVisibleForUser('dash_dual_battery_airflow', opA, customSectionsConfig), true);
  // Another operador without user override inherits the role change (dash_gateway_section=true)
  assert.equal(isSectionVisibleForUser('dash_gateway_section', opG, customSectionsConfig), true);

  // Admin role gets dash_users_panel & alerts_siren_test enabled, v3d_telemetry_panel disabled
  assert.equal(isSectionVisibleForUser('dash_users_panel', admA, customSectionsConfig), true);
  assert.equal(isSectionVisibleForUser('alerts_siren_test', admA, customSectionsConfig), true);
  assert.equal(isSectionVisibleForUser('v3d_telemetry_panel', admA, customSectionsConfig), false);
  // Per-email override for admA re-enables rep_export_csv and hides mon_filters_bar
  assert.equal(isSectionVisibleForUser('rep_export_csv', admA, customSectionsConfig), true);
  assert.equal(isSectionVisibleForUser('mon_filters_bar', admA, customSectionsConfig), false);
  // SuperAdmin is always allowed all sections regardless of role/user overrides
  assert.equal(isSectionVisibleForUser('v3d_telemetry_panel', sa, customSectionsConfig), true);
  assert.equal(isSectionVisibleForUser('rep_export_csv', sa, customSectionsConfig), true);

  const customizerSrc = readRepoFile('src/components/SuperAdminViewsCustomizerView.tsx');
  const previewSrc = readRepoFile('src/components/SuperAdminWindowPreview.tsx');
  const navbarUpdatedSrc = readRepoFile('src/components/Navbar.tsx');
  const alertCfgUpdatedSrc = readRepoFile('src/components/AlertConfigurationView.tsx');
  const reportsUpdatedSrc = readRepoFile('src/components/HistoricalReportsView.tsx');
  const sectorsUpdatedSrc = readRepoFile('src/components/MiningSectorsView.tsx');
  const node3dUpdatedSrc = readRepoFile('src/components/Node3DInspectorView.tsx');
  const gw3dUpdatedSrc = readRepoFile('src/components/Gateway3DInspectorView.tsx');

  // Live Visual Preview diff computation: role-level general preview vs individual user preview
  const dashKeysForDiff = [
    'dash_hero_metrics',
    'dash_welcome_banner',
    'dash_dual_quick_core',
    'dash_dual_battery_airflow',
    'dash_gateway_section',
    'dash_users_panel',
  ] as const;

  const roleOperadorSynthetic: UserProfile = {
    id: '__preview_role__',
    name: 'Operador',
    email: '',
    role: 'operador',
    roleLabel: 'Operador',
    rut: '',
    shift: 'Turno A',
    status: 'activo',
    organizationId: 'org-alpha',
  };

  // Comparing saved DEFAULT_PLATFORM_CONFIG vs draft customSectionsConfig for general Operador role:
  // dash_hero_metrics & dash_gateway_section were added; nothing removed
  const roleDiff = computeSectionPreviewDiff(
    [...dashKeysForDiff],
    roleOperadorSynthetic,
    DEFAULT_PLATFORM_CONFIG,
    customSectionsConfig
  );
  assert.deepEqual(roleDiff.addedKeys, ['dash_hero_metrics', 'dash_gateway_section']);
  assert.deepEqual(roleDiff.removedKeys, []);
  assert.equal(roleDiff.visibleCount, 4);
  assert.equal(roleDiff.hiddenCount, 2);
  assert.equal(roleDiff.byKey['dash_hero_metrics'].status, 'added');
  assert.equal(roleDiff.byKey['dash_dual_battery_airflow'].status, 'unchanged_hidden');

  // For individual user opA (who also blocks dash_gateway_section and allows dash_dual_battery_airflow):
  // Relative to customSectionsConfig as saved vs a draft where opA blocks dash_dual_quick_core:
  const draftOpARemoveQuick: PlatformConfig = {
    ...customSectionsConfig,
    visibility: {
      ...customSectionsConfig.visibility,
      sectionUserOverrides: {
        ...customSectionsConfig.visibility.sectionUserOverrides,
        [opA.id]: {
          ...customSectionsConfig.visibility.sectionUserOverrides![opA.id],
          dash_dual_quick_core: 'block',
        },
      },
    },
  };
  const userDiff = computeSectionPreviewDiff(
    [...dashKeysForDiff],
    opA,
    customSectionsConfig,
    draftOpARemoveQuick
  );
  assert.deepEqual(userDiff.removedKeys, ['dash_dual_quick_core']);
  assert.deepEqual(userDiff.addedKeys, []);
  assert.equal(userDiff.byKey['dash_dual_quick_core'].status, 'removed');
  assert.equal(userDiff.byKey['dash_dual_battery_airflow'].visible, true);
  assert.equal(userDiff.byKey['dash_gateway_section'].visible, false);

  assert.ok(
    customizerSrc.includes('SECTION_CATALOG') &&
      customizerSrc.includes('sectionRolePermissions') &&
      customizerSrc.includes('sectionUserOverrides') &&
      customizerSrc.includes('SuperAdminWindowPreview') &&
      customizerSrc.includes('showLivePreview') &&
      previewSrc.includes('computeSectionPreviewDiff') &&
      previewSrc.includes('Ver quitados') &&
      previewSrc.includes('Vista final') &&
      previewSrc.includes('isTabVisibleForUser') &&
      navbarUpdatedSrc.includes("id: 'superadmin_vistas'") &&
      appUpdatedSrc.includes("currentTab === 'superadmin_vistas' && currentUser.role === 'superadmin'") &&
      alertCfgUpdatedSrc.includes('isSectionVisibleForUser') &&
      reportsUpdatedSrc.includes('isSectionVisibleForUser') &&
      sectorsUpdatedSrc.includes('isSectionVisibleForUser') &&
      node3dUpdatedSrc.includes('showTelemetryPanel') &&
      gw3dUpdatedSrc.includes('showTelemetryPanel'),
    'SuperAdmin Vistas y Bloques window, Live Preview, and isSectionVisibleForUser are wired across Navbar, App, Dashboard, and all platform views'
  );

  console.log('✅ 28. SuperAdmin Vistas y Bloques + Live Preview (Per-Role & Per-User) passed');

  // ---------------------------------------------------------------------------
  // 29. RECONOCER ALARMA LA MUEVE A RESUELTAS SIN DESCRIPCIÓN (PERMITIENDO EDITAR BITÁCORA DESPUÉS)
  // ---------------------------------------------------------------------------
  assert.equal(
    isAlertDismissedOnAcknowledge({ eliminada_al_reconocer: true, resuelta: true, atendida: true }, {}),
    false,
    'Legacy acknowledged alerts are no longer hidden from Resueltas'
  );
  assert.equal(
    isAlertResolvedWithoutDescription({ eliminada_al_reconocer: true, resuelta: true, atendida: true }, {}),
    true,
    'Legacy alert flagged with eliminada_al_reconocer=true without description is classified as resolved without description'
  );
  assert.equal(
    isAlertResolvedWithoutDescription({ atendida: true, resuelta: false }, {}),
    true,
    'Acknowledged alert without description is classified as resolved without description'
  );
  assert.equal(
    isAlertResolvedWithoutDescription({ atendida: false, resuelta: false }, {}),
    false,
    'Active unresolved alert is not classified as resolved without description'
  );
  assert.equal(
    isAlertResolvedWithoutDescription(
      { atendida: true, resuelta: true, status: 'resuelta', descripcion_cierre: 'Resuelta formalmente' },
      { descripcion: 'Resuelta formalmente', tipoResolucion: 'emergencia_real' }
    ),
    false,
    'Formally documented resolved alert is classified as having a description'
  );

  const ackTargetAlert: SafetyAlert = {
    id: 'evt_device_38A839E81F84_mq2_1763500000000',
    code: 'EVT-MQ2-726118',
    organizationId: 'org-alpha',
    title: 'Umbral CRITICO: Gases Combustibles y Humos (MQ-2 ADC)',
    severity: 'critico',
    variableName: 'Gases Combustibles y Humos (MQ-2 ADC)',
    sensorId: 'device_38A839E81F84',
    sensorCode: 'Nodo Sensor & Gateway Principal (1F84)',
    sectorName: 'Mina Chuquicamata - Rampa Principal',
    recordedValue: '4095 ADC raw',
    safeLimit: '< 1200 ADC',
    timestamp: '18/11, 09:38:46 p. m.',
    timestampMs: 1763500000000,
    acknowledged: false,
    resolved: false,
    suggestedAction: 'Evacuar el área inmediata.',
  };

  const dismissUpdates = buildAtomicAlertAcknowledgeDismissUpdates(
    ackTargetAlert,
    'Manuel Crisostomo',
    ['evt_device_38A839E81F84_mq2_1763499000000'],
    1763501000000,
    {
      isExistingThresholdEvent: true,
      existingRelatedThresholdEventIds: ['evt_device_38A839E81F84_mq2_1763499000000'],
      clearEmergencyIfNone: true,
      organizationId: 'org-alpha',
    }
  );

  const mainAlertPayload = dismissUpdates[`alertas/${ackTargetAlert.id}`];
  assert.ok(mainAlertPayload, 'Includes canonical alert record update');
  assert.equal(mainAlertPayload.eliminada_al_reconocer, false);
  assert.equal(mainAlertPayload.atendida, true);
  assert.equal(mainAlertPayload.resuelta, true);
  assert.equal(mainAlertPayload.status, 'resuelta');
  assert.equal(mainAlertPayload.organizationId, 'org-alpha');
  assert.equal(mainAlertPayload.title, ackTargetAlert.title);
  assert.equal(mainAlertPayload.severity, 'critico');
  assert.equal(dismissUpdates[`eventos_umbrales/${ackTargetAlert.id}/estado`], 'recuperada');
  assert.equal(dismissUpdates['alertas/evt_device_38A839E81F84_mq2_1763499000000/eliminada_al_reconocer'], false);
  assert.equal(dismissUpdates['eventos_umbrales/evt_device_38A839E81F84_mq2_1763499000000/estado'], 'recuperada');
  assert.equal(dismissUpdates['emergencia/org-alpha/activa'], false);
  assert.equal(dismissUpdates[`bitacora_contingencias/${ackTargetAlert.id}`], undefined, 'Acknowledge does not fabricate a bitacora closure card');

  const mappedAckedAlert = mapRTDBAlertRecord(ackTargetAlert.id, mainAlertPayload, {});
  assert.equal(mappedAckedAlert.resolved, true, 'Recognized alert maps as resolved');
  assert.equal(mappedAckedAlert.acknowledged, true, 'Recognized alert maps as acknowledged');
  assert.equal(mappedAckedAlert.acknowledgedBy, 'Manuel Crisostomo');
  assert.equal(hasAlertDescription(mappedAckedAlert), false, 'Recognized alert starts without description');

  const laterDescUpdates = buildAtomicAlertResolutionUpdates(
    mappedAckedAlert,
    {
      resolutionType: 'prueba_operativa',
      closingTitle: 'Ventilación verificada tras reconocimiento',
      comment: 'Se revisó el sector después del reconocimiento inicial y los niveles volvieron a rango seguro.',
      correctiveActions: 'Verificación con monitor portátil.',
      resolvedBy: 'Manuel Crisostomo',
      resolvedAt: '18/11/2026 22:00',
    },
    1763502000000
  );
  const mappedWithLaterDesc = mapRTDBAlertRecord(
    ackTargetAlert.id,
    laterDescUpdates[`alertas/${ackTargetAlert.id}`],
    laterDescUpdates[`bitacora_contingencias/${ackTargetAlert.id}`]
  );
  assert.equal(mappedWithLaterDesc.resolved, true, 'Alert stays resolved after adding description');
  assert.equal(hasAlertDescription(mappedWithLaterDesc), true, 'Alert moves to with_description after adding description');

  const appAckUpdatedSrc = readRepoFile('src/App.tsx');
  const alertsViewAckSrc = readRepoFile('src/components/AlertsView.tsx');
  assert.ok(
    appAckUpdatedSrc.includes('resolved: true') &&
      appAckUpdatedSrc.includes('clearEmergencyIfNone: !hasOtherCriticalInOrg') &&
      appAckUpdatedSrc.includes('processedDismissedAlertIdsRef') &&
      alertsViewAckSrc.includes('resolved_no_description') &&
      alertsViewAckSrc.includes('with_description') &&
      alertsViewAckSrc.includes('No resueltas') &&
      alertsViewAckSrc.includes('Resueltas sin descripción') &&
      alertsViewAckSrc.includes('Alertas con descripción') &&
      alertsViewAckSrc.includes('Agregar Descripción'),
    'App.tsx keeps acknowledged alerts visible in Resueltas (without description) and AlertsView exposes all 4 lists + post-acknowledge description editing'
  );

  console.log('✅ 29. Acknowledge Alert Moves to Resueltas Without Description + 4 Alert Lists passed');

  // ---------------------------------------------------------------------------
  // 30. MineSafe Technical Audit Hardening (MS-01 through MS-09)
  // ---------------------------------------------------------------------------
  // MS-04: Unmarking crew leader never removes the worker; identity keys match 1:1
  const keyA = getCrewMemberIdentityKey({ userId: 'u-1', rut: '17.456.789-1', name: 'Carlos' });
  const keyB = getCrewMemberIdentityKey({ userId: 'u-1', rut: '174567891', name: 'Carlos Soto' });
  assert.equal(keyA, keyB, 'MS-04: Unified crew member identity key matches by userId');

  const crewForLeaderTest: MiningCrew = {
    id: 'crew-ms04',
    organizationId: 'org-alpha',
    name: 'Cuadrilla MS-04',
    code: 'CUA-04',
    shift: 'Turno Día',
    status: 'activa',
    members: [
      { id: 'm1', userId: 'u-1', name: 'Ana', rut: '17.456.789-1', role: 'Operador', isLeader: true, addedAt: 1 },
      { id: 'm2', userId: 'u-2', name: 'Luis', rut: '18.901.234-9', role: 'Operador', isLeader: false, addedAt: 2 },
    ],
    leaderName: 'Ana',
    createdAt: 1,
    updatedAt: 1,
  };
  const unmarkedLeaderCrew = assignWorkersToCrew(crewForLeaderTest, [
    { ...crewForLeaderTest.members[0], isLeader: false },
    { ...crewForLeaderTest.members[1], isLeader: false },
  ]);
  assert.equal(unmarkedLeaderCrew.members.length, 2, 'MS-04: Unmarking leader keeps all workers in crew');
  assert.equal(unmarkedLeaderCrew.leaderName, undefined, 'MS-04: Crew can cleanly have no leader');

  // MS-04 / MS-05: Emergency phone validation & live RUT formatting
  assert.equal(validateEmergencyPhone('Juan Perez').valid, false, 'MS-04: Rejects text-only emergency contact');
  assert.equal(validateEmergencyPhone('+56 9 8765 4321').valid, true, 'MS-04: Accepts valid Chilean mobile phone');
  assert.equal(formatRutLive('174567891'), '17.456.789-1', 'MS-05: Live formats RUT with dots and hyphen');
  assert.equal(formatRutLive('19333444k'), '19.333.444-K', 'MS-05: Live formats K verifier uppercase');

  // MS-08: Date range validation
  assert.equal(
    validateDateRange('2026-05-10', '2026-05-01', { maxDays: 90, allowFuture: false }).valid,
    false,
    'MS-08: Rejects inverted date range'
  );
  assert.equal(
    validateDateRange('2099-01-01', '2099-01-05', { maxDays: 90, allowFuture: false }).valid,
    false,
    'MS-08: Rejects future dates'
  );
  assert.equal(
    validateDateRange('2025-01-01', '2025-06-01', { maxDays: 90, allowFuture: false }).valid,
    false,
    'MS-08: Rejects ranges exceeding maxDays'
  );
  assert.equal(
    validateDateRange('2025-05-01', '2025-05-15', { maxDays: 90, allowFuture: false }).valid,
    true,
    'MS-08: Accepts valid past range within 90 days'
  );

  // Static audit of MS-01, MS-02, MS-03, MS-06, MS-07, MS-08, MS-09
  const msAlertConfigSrc = readRepoFile('src/components/AlertConfigurationView.tsx');
  const msDualCardsSrc = readRepoFile('src/components/DualReadingSensorCards.tsx');
  const msChangePwModalSrc = readRepoFile('src/components/ChangePasswordModal.tsx');
  const msNavbarSrc = readRepoFile('src/components/Navbar.tsx');
  const msHistReportsSrc = readRepoFile('src/components/HistoricalReportsView.tsx');
  const msAlertsViewSrc = readRepoFile('src/components/AlertsView.tsx');

  assert.ok(
    msAlertConfigSrc.includes('isDirty') && msAlertConfigSrc.includes('pendingSilenceAction'),
    'MS-01/MS-02: AlertConfigurationView protects dirty drafts and requires confirmation modal before silencing'
  );
  assert.ok(
    msDualCardsSrc.includes('Gateway Desconectado (Sin Transmisión)') && !msDualCardsSrc.includes('device.batteryPct ?? 95'),
    'MS-03: DualReadingSensorCards accurately reports offline DHT11 and removes fake 95% battery default'
  );
  assert.ok(
    msChangePwModalSrc.includes('changeAuthenticatedUserPassword') &&
      msNavbarSrc.includes('onOpenChangePassword') &&
      !bulkViewSrc.includes("'MineSafe2026*'"),
    'MS-06: Authenticated password change modal wired and hardcoded bulk password removed'
  );
  assert.ok(
    msNavbarSrc.includes('Mi Organización') &&
      devicesViewSrc.includes('isGlobalMineSafeAdmin') &&
      orgsPanelSrc.includes('isGlobalMineSafeAdmin'),
    'MS-07: Company admin UI labels and global subtabs strictly gated'
  );
  assert.ok(
    msHistReportsSrc.includes('validateDateRange') && msAlertsViewSrc.includes('validateDateRange'),
    'MS-08: Both HistoricalReportsView and AlertsView enforce dateRange validation'
  );
  assert.ok(
    appAckUpdatedSrc.includes('MODO SIMULACRO ACTIVO · NO ES UNA EMERGENCIA REAL') &&
      !appAckUpdatedSrc.includes('const mockById = new Map(INITIAL_ALERTS'),
    'MS-09: Mock alert enrichment removed and drill banner clearly distinguished'
  );

  console.log('✅ 30. MineSafe Technical Audit Hardening (MS-01 through MS-09) passed');

  // =========================================================================
  // 31. PII Masking: RUT (last 4 digits) & Email + RBAC Unlock Controls
  // =========================================================================
  const {
    canUnmaskRut,
    canUnmaskEmail,
    maskRut,
    maskEmail,
    formatRutForViewer,
    formatEmailForViewer,
  } = await import('../src/utils/privacyMask');

  // RUT masking preserves only the last 4 alphanumeric characters
  assert.equal(maskRut('20.776.701-8'), '**.***.701-8', 'Standard 9-digit RUT masks all but last 4 chars');
  assert.equal(maskRut('18.901.234-5'), '**.***.234-5', 'RUT 18.901.234-5 shows only last 4 digits');
  assert.equal(maskRut('7.654.321-K'), '*.***.321-K', '8-char RUT with K check digit shows last 4 chars');
  assert.equal(maskRut('189012345'), '*****2345', 'Unformatted RUT shows only last 4 digits');
  assert.equal(maskRut('No registrado'), 'No registrado', 'Placeholder RUT is not masked');

  // Email masking hides username prefix & domain body
  assert.equal(maskEmail('manuelcrisostomo2605@gmail.com'), '******2605@*****.com');
  assert.equal(maskEmail('lmunoz@empresa.cl'), '**unoz@*******.cl');
  assert.equal(maskEmail('a@aa.cl'), '*@**.cl');

  // RBAC: RUT unlock ONLY for superadmin & admin_minesafe
  assert.equal(canUnmaskRut('superadmin'), true);
  assert.equal(canUnmaskRut('admin_minesafe'), true);
  assert.equal(canUnmaskRut('admin'), false, 'Company admin MUST NOT unmask RUT');
  assert.equal(canUnmaskRut('supervisor'), false);
  assert.equal(canUnmaskRut('operador'), false);

  // RBAC: Email unlock for superadmin, admin_minesafe AND admin (company admin)
  assert.equal(canUnmaskEmail('superadmin'), true);
  assert.equal(canUnmaskEmail('admin_minesafe'), true);
  assert.equal(canUnmaskEmail('admin'), true, 'Company admin CAN unmask email');
  assert.equal(canUnmaskEmail('supervisor'), false);
  assert.equal(canUnmaskEmail('operador'), false);

  // formatRutForViewer & formatEmailForViewer enforce RBAC even when isUnlocked=true
  assert.equal(formatRutForViewer('18.901.234-5', 'superadmin', false), '**.***.234-5');
  assert.equal(formatRutForViewer('18.901.234-5', 'superadmin', true), '18.901.234-5');
  assert.equal(formatRutForViewer('18.901.234-5', 'admin_minesafe', true), '18.901.234-5');
  assert.equal(formatRutForViewer('18.901.234-5', 'admin', true), '**.***.234-5');
  assert.equal(formatRutForViewer('18.901.234-5', 'supervisor', true), '**.***.234-5');

  assert.equal(formatEmailForViewer('lmunoz@empresa.cl', 'admin', false), '**unoz@*******.cl');
  assert.equal(formatEmailForViewer('lmunoz@empresa.cl', 'admin', true), 'lmunoz@empresa.cl');
  assert.equal(formatEmailForViewer('lmunoz@empresa.cl', 'admin_minesafe', true), 'lmunoz@empresa.cl');
  assert.equal(formatEmailForViewer('lmunoz@empresa.cl', 'superadmin', true), 'lmunoz@empresa.cl');
  assert.equal(formatEmailForViewer('lmunoz@empresa.cl', 'supervisor', true), '**unoz@*******.cl');
  assert.equal(formatEmailForViewer('lmunoz@empresa.cl', 'operador', true), '**unoz@*******.cl');

  // Static audit of PII masking wiring in primary user views
  const maskedUsersViewSrc = readRepoFile('src/components/UsersManagementView.tsx');
  const maskedChartUsersSrc = readRepoFile('src/components/InteractiveDeviceChartAndUsers.tsx');
  const maskedCrewSrc = readRepoFile('src/components/CrewManagementSection.tsx');
  const maskedDevicesSrc = readRepoFile('src/components/DevicesAndRentalsView.tsx');
  assert.ok(
    maskedUsersViewSrc.includes('formatRutForViewer') &&
      maskedUsersViewSrc.includes('formatEmailForViewer') &&
      maskedUsersViewSrc.includes('Desbloquear RUTs') &&
      maskedUsersViewSrc.includes('Desbloquear Correos'),
    'UsersManagementView wires masked RUT/email display and RBAC unlock toggles'
  );
  assert.ok(
    maskedChartUsersSrc.includes('formatRutForViewer') &&
      maskedChartUsersSrc.includes('formatEmailForViewer') &&
      maskedCrewSrc.includes('formatRutForViewer') &&
      maskedDevicesSrc.includes('formatRutForViewer'),
    'Directory, Crews, and Device Assignments views wire PII masking'
  );

  console.log('✅ 31. PII Masking (RUT last 4 digits & Email + RBAC Unlock) passed');

  // -------------------------------------------------------------------------
  // 32. ENTITY BLOCK/DELETE (EMPRESAS, FAENAS, CUADRILLAS) + RTDB INDEX FALLBACK + CONSOLIDATED CHART
  // -------------------------------------------------------------------------
  const testOrgPrincipal: Organization = {
    id: DEFAULT_ORGANIZATION_ID,
    name: 'MineSafe Principal',
    status: 'activa',
    createdAt: 1000,
  };
  const testOrgClient: Organization = {
    id: 'org-cliente-demo',
    name: 'Minera Demo Norte',
    status: 'activa',
    createdAt: 2000,
  };
  const testSite = { id: 'site-demo-1', organizationId: 'org-cliente-demo' };

  // SuperAdmin & Admin MineSafe can block/delete client orgs, sites, and crews
  assert.equal(canBlockOrganization(sa, testOrgClient).allowed, true);
  assert.equal(canBlockOrganization(admMs, testOrgClient).allowed, true);
  assert.equal(canBlockOrganization(sa, testOrgPrincipal).allowed, false, 'Principal org cannot be blocked');
  assert.equal(canBlockOrganization(admMs, testOrgPrincipal).allowed, false, 'Principal org cannot be blocked');
  assert.equal(canDeleteOrganization(sa, testOrgClient).allowed, true);
  assert.equal(canDeleteOrganization(admMs, testOrgClient).allowed, true);
  assert.equal(canDeleteOrganization(sa, testOrgPrincipal).allowed, false);
  assert.equal(canDeleteOrganization(admMs, testOrgPrincipal).allowed, false);
  assert.equal(canBlockOrganization(admB, testOrgClient).allowed, false);
  assert.equal(canDeleteOrganization(admB, testOrgClient).allowed, false);

  assert.equal(canBlockOrDeleteSite(sa, testSite).allowed, true);
  assert.equal(canBlockOrDeleteSite(admMs, testSite).allowed, true);
  assert.equal(canBlockOrDeleteSite(admB, testSite).allowed, false);

  assert.equal(canBlockOrDeleteCrew(sa, 'org-cliente-demo', [testOrgPrincipal, testOrgClient]).allowed, true);
  assert.equal(canBlockOrDeleteCrew(admMs, 'org-cliente-demo', [testOrgPrincipal, testOrgClient]).allowed, true);

  // RTDB index-missing fallback returns real points with error: null
  const fallbackResult = await fetchPaginatedTelemetryHistory(
    'device_38A839E81F84',
    { startMs: 0, endMs: 1_900_000_000_000 },
    {
      fetchPage: async () => {
        throw new Error(
          'Index not defined, add ".indexOn": "timestamp", for path "/historial_telemetria/device_38A839E81F84", to the rules'
        );
      },
      fetchUnindexedFallback: async () => [
        { timestamp: 1795138248362, co: 45, pm25: 25, temperatura: 24.5, humedad: 41 },
        { timestamp: 1795138258362, co: 48, pm25: 28, temperatura: 24.8, humedad: 40.5 },
      ],
    }
  );
  assert.equal(fallbackResult.error, null, 'RTDB index error must recover silently via unindexed fallback');
  assert.equal(fallbackResult.points.length, 2);
  assert.equal(fallbackResult.points[0].temperatura, 24.5);

  // mapTelemetrySnapshotRaw parses both lowercase RTDB and uppercase ESP32 keys
  const mappedMixed = mapTelemetrySnapshotRaw(
    {
      a: { timestamp: 1795138248362, co: 45, pm25: 25, temperatura: 24.5, humedad: 41 },
      b: { timestamp_server: 1795138258362, CO: 52, PM2_5: 31, temp: 25.1, hum: 39.2 },
    },
    0,
    1_900_000_000_000
  );
  assert.equal(mappedMixed.length, 2);
  assert.equal(mappedMixed[1].co, 52);
  assert.equal(mappedMixed[1].pm25, 31);
  assert.equal(mappedMixed[1].temperatura, 25.1);
  assert.equal(mappedMixed[1].humedad, 39.2);

  // 'all' telemetry window + consolidated CSV export
  const allWin = computeTelemetryWindow('all', undefined, undefined, 1795138258362);
  assert.equal(allWin.key, 'all');
  assert.equal(allWin.startMs, 0);
  assert.ok(allWin.endMs >= 1795138258362);

  const consolidatedCsv = await buildConsolidatedCsvContentAsync({
    points: mappedMixed,
    deviceId: 'device_38A839E81F84',
    siteName: 'Faena Central',
    sectorName: 'Rampa Principal',
  });
  assert.ok(
    consolidatedCsv.includes('Temperatura_C,Humedad_Pct,Gas_MQ2_ADC,Polvo_PM25_ugm3') &&
      consolidatedCsv.includes('24.5,41,45,25'),
    'Consolidated CSV exports all 4 sensor variables chronologically'
  );

  // Static audit of UI controls for block/delete & consolidated chart
  const reportsConsolidatedSrc = readRepoFile('src/components/HistoricalReportsView.tsx');
  const sectorsViewSrc = readRepoFile('src/components/MiningSectorsView.tsx');
  const bulkBlockDeleteSrc = readRepoFile('src/components/CompanyBulkManagementView.tsx');
  assert.ok(
    reportsConsolidatedSrc.includes('Gráfico Consolidado') &&
      reportsConsolidatedSrc.includes('CONSOLIDATED_SERIES'),
    'HistoricalReportsView renders consolidated multi-variable historical chart'
  );
  assert.ok(
    sectorsViewSrc.includes('Bloquear Faena') && sectorsViewSrc.includes('Eliminar Faena'),
    'MiningSectorsView provides Block and Delete controls for mining sites'
  );
  assert.ok(
    bulkBlockDeleteSrc.includes('handleToggleOrganizationBlock') &&
      bulkBlockDeleteSrc.includes('handleToggleSiteBlock') &&
      bulkBlockDeleteSrc.includes('handleToggleCrewBlock'),
    'CompanyBulkManagementView provides Block and Delete controls for Empresas, Faenas, and Cuadrillas'
  );

  console.log('✅ 32. Entity Block/Delete (Empresas/Faenas/Cuadrillas) + RTDB History Fallback + Consolidated Chart passed');

  // ---------------------------------------------------------------------------
  // 33. SHARED NODE ASSIGNMENT TO ALL ORG USERS & DEVICE LIFECYCLE (BLOCK/EDIT/CHANGE/DELETE)
  // ---------------------------------------------------------------------------
  assert.equal(canBlockOrDeleteIoTDevice(sa).allowed, true, 'SuperAdmin can block/edit/change/delete IoT devices');
  assert.equal(canBlockOrDeleteIoTDevice(admMs).allowed, true, 'Admin MineSafe can block/edit/change/delete IoT devices');
  assert.equal(canBlockOrDeleteIoTDevice(admA).allowed, false, 'Company Admin cannot block/delete IoT devices');
  assert.equal(canBlockOrDeleteIoTDevice(monA).allowed, false, 'Supervisor cannot block/delete IoT devices');
  assert.equal(canBlockOrDeleteIoTDevice(opA).allowed, false, 'Operador cannot block/delete IoT devices');

  const sharedLiveNode = {
    id: 'device_38A839E81F84',
    organizationId: DEFAULT_ORGANIZATION_ID,
    enabled: true,
    active: true,
    blocked: false,
    sharedWithAllAssignedUsers: true,
    sharedOrganizationIds: [DEFAULT_ORGANIZATION_ID, 'org-b'],
    assignedUserIds: [opA.id, opB.id],
  };
  assert.equal(isDeviceBlocked(sharedLiveNode), false);
  assert.equal(
    isDeviceVisibleToUser(sharedLiveNode, opB, 'org-b'),
    true,
    'Shared live node assigned to org users is visible to user in org-b'
  );
  assert.equal(
    isDeviceVisibleToUser(sharedLiveNode, admA, 'org-a'),
    true,
    'Shared live node with sharedWithAllAssignedUsers=true is visible to user in org-a'
  );

  // Blocked device is hidden from operational telemetry
  const blockedLiveNode = { ...sharedLiveNode, blocked: true, enabled: false };
  assert.equal(isDeviceBlocked(blockedLiveNode), true);
  assert.equal(
    isDeviceVisibleToUser(blockedLiveNode, opB, 'org-b'),
    false,
    'Blocked IoT device is excluded from operational telemetry for org users'
  );
  assert.equal(
    isDeviceVisibleToUser(blockedLiveNode, sa, 'all'),
    false,
    'Blocked IoT device is excluded from active telemetry until unblocked in catalog'
  );

  // Unshared org-a device remains strictly isolated from org-b
  const privateOrgADevice = {
    id: 'NODO_PRIVATE_A',
    organizationId: 'org-a',
    enabled: true,
    blocked: false,
  };
  assert.equal(isDeviceVisibleToUser(privateOrgADevice, admA, 'org-a'), true);
  assert.equal(
    isDeviceVisibleToUser(privateOrgADevice, opB, 'org-b'),
    false,
    'Private unshared device in org-a stays invisible to org-b users'
  );

  // Explicit per-user assignedDeviceCode grants visibility to that user
  const userWithAssignedDev: UserProfile = {
    ...opB,
    assignedDeviceCode: 'NODO_PRIVATE_A',
  };
  assert.equal(
    isDeviceVisibleToUser(privateOrgADevice, userWithAssignedDev, 'org-b'),
    true,
    'User with explicit assignedDeviceCode sees their assigned active device'
  );

  // Static audit of UI controls & Firebase service functions
  const panelLifecycleSrc = readRepoFile('src/components/DeviceRegistryAndAssignmentPanel.tsx');
  const usersDeviceSrc = readRepoFile('src/components/UsersManagementView.tsx');
  const fbLifecycleSrc = readRepoFile('src/services/firebase.ts');
  assert.ok(
    fbLifecycleSrc.includes('export async function toggleIoTDeviceBlockInRTDB') &&
      fbLifecycleSrc.includes('export async function assignDeviceToAllOrgUsersInRTDB') &&
      fbLifecycleSrc.includes('export async function replaceDeviceForUsersInRTDB') &&
      fbLifecycleSrc.includes('export async function updateUserAssignedDeviceInRTDB'),
    'firebase.ts exports device block, mass org-user assignment, user swap, and per-user device assignment functions'
  );
  assert.ok(
    panelLifecycleSrc.includes('Asignar a usuarios con empresa') &&
      panelLifecycleSrc.includes('handleToggleBlockDevice') &&
      panelLifecycleSrc.includes('handleSwapUsersDevice') &&
      panelLifecycleSrc.includes('Bloquear') &&
      panelLifecycleSrc.includes('Desbloquear') &&
      panelLifecycleSrc.includes('Editar') &&
      panelLifecycleSrc.includes('Cambiar') &&
      panelLifecycleSrc.includes('Eliminar'),
    'DeviceRegistryAndAssignmentPanel exposes Assign-All, Edit, Change/Swap, Block/Unblock, and Delete controls'
  );
  assert.ok(
    usersDeviceSrc.includes('onUpdateUserDevice') &&
      usersDeviceSrc.includes('assignedDeviceCode'),
    'UsersManagementView exposes per-user assigned device display and swap dropdown'
  );

  console.log('✅ 33. Shared Node Assignment to Org Users & Device Lifecycle (Block/Edit/Change/Delete) passed');

  // ---------------------------------------------------------------------------
  // 34. SEGURIDAD Y CUMPLIMIENTO LEGAL INTEGRAL (7 PILARES: OWASP, ISO 27001, LEY 19.628/21.719, DS 132/594, LEY 21.663/21.459)
  // ---------------------------------------------------------------------------
  // 34.1 Constant-time token verification & sliding-window rate limiter (server hardening)
  assert.equal(verifyConstantTimeToken('secret-token-123', 'secret-token-123'), true);
  assert.equal(verifyConstantTimeToken('secret-token-124', 'secret-token-123'), false);
  assert.equal(verifyConstantTimeToken('short', 'secret-token-123'), false);
  assert.equal(verifyConstantTimeToken('', 'secret-token-123'), false);
  assert.equal(verifyConstantTimeToken('secret-token-123', ''), false);

  const limiter = createSlidingWindowRateLimiter({ maxRequests: 3, windowMs: 60_000 });
  const t0 = 1_760_000_000_000;
  assert.equal(limiter.check('10.0.0.1:devA', t0).allowed, true);
  assert.equal(limiter.check('10.0.0.1:devA', t0 + 1000).allowed, true);
  assert.equal(limiter.check('10.0.0.1:devA', t0 + 2000).allowed, true);
  const blockedCheck = limiter.check('10.0.0.1:devA', t0 + 3000);
  assert.equal(blockedCheck.allowed, false, '4th request within window is rate-limited');
  assert.ok(blockedCheck.retryAfterMs > 0);
  assert.equal(limiter.check('10.0.0.1:devA', t0 + 61_000).allowed, true, 'Window slides and allows again');

  assert.equal(validateTelemetryIngestPayload({ deviceId: 'device_38A839E81F84', CO: 120, PM2_5: 25, temperatura: 22, humedad: 50 }).valid, true);
  assert.equal(validateTelemetryIngestPayload({ deviceId: '../bad', CO: 10 }).valid, false);
  assert.equal(validateTelemetryIngestPayload({ deviceId: 'device_OK', temperatura: 999 }).valid, false);
  assert.equal(MINESAFE_SECURITY_HEADERS['X-Content-Type-Options'], 'nosniff');
  assert.equal('X-Frame-Options' in MINESAFE_SECURITY_HEADERS, false, 'Must not block AI Studio iframe embedding');

  // 34.2 Progressive login lockout (ISO 27001 anti-brute-force)
  const memMap = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => memMap.get(k) ?? null,
    setItem: (k: string, v: string) => { memMap.set(k, v); },
    removeItem: (k: string) => { memMap.delete(k); },
  };
  assert.equal(evaluateLoginLockout('operador@test.cl', t0, mockStorage).locked, false);
  assert.equal(recordFailedLoginAttempt('operador@test.cl', t0 + 100, mockStorage).locked, false);
  assert.equal(recordFailedLoginAttempt('operador@test.cl', t0 + 200, mockStorage).locked, false);
  const lock3 = recordFailedLoginAttempt('operador@test.cl', t0 + 300, mockStorage);
  assert.equal(lock3.locked, true, '3rd consecutive failure triggers 15s cooldown');
  assert.equal(lock3.remainingSeconds, 15);
  assert.equal(evaluateLoginLockout('operador@test.cl', t0 + 5_000, mockStorage).locked, true);
  assert.equal(evaluateLoginLockout('operador@test.cl', t0 + 20_000, mockStorage).locked, false);
  clearFailedLoginAttempts('operador@test.cl', mockStorage);
  assert.equal(evaluateLoginLockout('operador@test.cl', t0 + 20_500, mockStorage).failures, 0);
  assert.equal(INACTIVITY_TIMEOUT_MS, 15 * 60 * 1000, 'Inactivity timeout must be 15 minutes');

  // 34.3 SHA-256 verifiable integrity seal (DS 132 / DS 594)
  const sampleCsv = '\uFEFFDispositivo,Valor\ndevice_38A839E81F84,42\n';
  const signedA = await signCsvExportWithIntegritySeal({
    csvContent: sampleCsv,
    reportType: 'Telemetría CO',
    deviceId: 'device_38A839E81F84',
    actorName: 'Manuel Crisostomo',
    actorRole: 'superadmin',
    now: new Date('2026-11-25T12:00:00.000Z'),
  });
  const signedB = await signCsvExportWithIntegritySeal({
    csvContent: sampleCsv.replace('42', '43'),
    reportType: 'Telemetría CO',
    deviceId: 'device_38A839E81F84',
    actorName: 'Manuel Crisostomo',
    actorRole: 'superadmin',
    now: new Date('2026-11-25T12:00:00.000Z'),
  });
  assert.equal(signedA.seal.sha256.length, 64, 'SHA-256 hex digest must be 64 characters');
  assert.notEqual(signedA.seal.sha256, signedB.seal.sha256, 'Tampering changes SHA-256 integrity hash');
  assert.ok(signedA.seal.folio.startsWith('MS-DS132-20261125-'));
  assert.ok(signedA.signedCsv.includes('# === SELLO DE INTEGRIDAD CRIPTOGRÁFICA MINESAFE IOT ==='));
  assert.ok(signedA.signedCsv.includes(signedA.seal.sha256));
  const rawDigestCheck = await computeSha256Hex('Dispositivo,Valor\ndevice_38A839E81F84,42\n');
  assert.equal(rawDigestCheck, signedA.seal.sha256, 'Digest matches body without BOM');
  assert.ok(DS132_DS594_NORMATIVE_LIMITS.length >= 4, 'Normative DS 132/594 limits table populated');

  // 34.4 ARCOP (Ley 19.628 / Nueva Ley 21.719) & Security Audit RBAC
  const supSec: UserProfile = {
    ...opA,
    id: 'sup-sec-1',
    role: 'supervisor',
    roleLabel: 'Supervisor Ambiental',
  };
  assert.equal(canViewSecurityAuditTab(sa), true);
  assert.equal(canViewSecurityAuditTab(admMs), true);
  assert.equal(canViewSecurityAuditTab(admA), false);
  assert.equal(canViewSecurityAuditTab(supSec), false);
  assert.equal(canViewSecurityAuditTab(opA), false);
  assert.equal(isTabVisibleForUser('auditoria_seguridad', sa, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isTabVisibleForUser('auditoria_seguridad', admMs, DEFAULT_PLATFORM_CONFIG), true);
  assert.equal(isTabVisibleForUser('auditoria_seguridad', admA, DEFAULT_PLATFORM_CONFIG), false);
  assert.equal(isTabVisibleForUser('auditoria_seguridad', opA, DEFAULT_PLATFORM_CONFIG), false);

  assert.equal(canExportUserARCOPData(opA, opA).allowed, true, 'User can export own ARCOP data');
  assert.equal(canExportUserARCOPData(opA, admA).allowed, false, 'Operador cannot export another user ARCOP data');
  assert.equal(canExportUserARCOPData(admA, opA).allowed, true, 'Org admin can export same-org user ARCOP data');
  assert.equal(canExportUserARCOPData(admA, opB).allowed, false, 'Org admin cannot export cross-org user ARCOP data');

  assert.equal(canAnonymizeUserPII(sa, opA).allowed, true);
  assert.equal(canAnonymizeUserPII(admMs, opA).allowed, true);
  assert.equal(canAnonymizeUserPII(admMs, sa).allowed, false, 'Admin MineSafe cannot anonymize SuperAdmin');
  assert.equal(canAnonymizeUserPII(admA, opA).allowed, false, 'Org admin cannot anonymize PII');
  assert.equal(canAnonymizeUserPII(sa, sa).allowed, false, 'Cannot anonymize own active account');

  const arcopExport = buildUserPersonalDataExportJson({
    targetUser: opA,
    actingUser: sa,
    organizations: [],
  });
  assert.equal(arcopExport.schemaVersion, '1.0-ARCOP');
  assert.equal(arcopExport.dataSubject.id, opA.id);
  const anonPatch = buildAnonymizedUserData(opA, sa, t0);
  assert.equal(anonPatch.rut, 'ANONIMIZADO');
  assert.equal(anonPatch.status, 'inactivo');
  assert.ok(anonPatch.email.endsWith('@minesafe.invalid'));
  assert.ok(anonPatch.name.includes('Anonimizado'));

  // 34.5 Static verification of all 7 security & legal compliance integrations across codebase
  const serverSecSrc = readRepoFile('server.ts');
  const envExSrc = readRepoFile('.env.example');
  const loginViewSecSrc = readRepoFile('src/components/LoginView.tsx');
  const landingSecSrc = readRepoFile('src/components/PublicLanding.tsx');
  const legalModalSrc = readRepoFile('src/components/LegalComplianceModal.tsx');
  const secAuditSrc = readRepoFile('src/components/SecurityAuditView.tsx');
  const reportsSecSrc = readRepoFile('src/components/HistoricalReportsView.tsx');
  const alertsSecSrc = readRepoFile('src/components/AlertsView.tsx');
  const appSecSrc = readRepoFile('src/App.tsx');
  const usersSecSrc = readRepoFile('src/components/UsersManagementView.tsx');

  assert.ok(
    serverSecSrc.includes('MINESAFE_SECURITY_HEADERS') &&
      serverSecSrc.includes('verifyConstantTimeToken') &&
      serverSecSrc.includes('ingestRateLimiter') &&
      serverSecSrc.includes('INGEST_API_TOKEN') &&
      !serverSecSrc.includes('X-Frame-Options') &&
      envExSrc.includes('INGEST_API_TOKEN'),
    'server.ts applies iframe-safe security headers, constant-time bearer auth, and rate limiting'
  );
  assert.ok(
    loginViewSecSrc.includes('evaluateLoginLockout') &&
      loginViewSecSrc.includes('recordFailedLoginAttempt') &&
      loginViewSecSrc.includes('Ley 21.459') &&
      loginViewSecSrc.includes('Ley 21.663') &&
      loginViewSecSrc.includes('LegalComplianceModal'),
    'LoginView enforces progressive lockout, audit logging, and Ley 21.459/21.663 notice'
  );
  assert.ok(
    landingSecSrc.includes('LegalComplianceModal') &&
      !legalModalSrc.includes('firebase/'),
    'PublicLanding exposes legal compliance modal while keeping zero Firebase imports'
  );
  assert.ok(
    secAuditSrc.includes('Bitácora ISO 27001') &&
      secAuditSrc.includes('Incidentes Ley 21.663') &&
      secAuditSrc.includes('CSIRT') &&
      secAuditSrc.includes('signCsvExportWithIntegritySeal'),
    'SecurityAuditView provides ISO 27001 audit log, Ley 21.663 CSIRT incidents, and compliance dashboard'
  );
  assert.ok(
    reportsSecSrc.includes('signCsvExportWithIntegritySeal') &&
      reportsSecSrc.includes('DS132_DS594_NORMATIVE_LIMITS') &&
      alertsSecSrc.includes('signCsvExportWithIntegritySeal'),
    'HistoricalReportsView and AlertsView seal exported CSVs with SHA-256 and reference DS 132/594'
  );
  assert.ok(
    appSecSrc.includes('LegalConsentGateModal') &&
      appSecSrc.includes('InactivityWarningModal') &&
      appSecSrc.includes('INACTIVITY_TIMEOUT_MS') &&
      appSecSrc.includes('CURRENT_LEGAL_CONSENT_VERSION') &&
      appSecSrc.includes("currentTab === 'auditoria_seguridad'") &&
      usersSecSrc.includes('anonymizeUserPIIInRTDB') &&
      usersSecSrc.includes('handleExportARCOP') &&
      usersSecSrc.includes('acceso_pii_rut') &&
      usersSecSrc.includes('acceso_pii_email'),
    'App and UsersManagementView wire inactivity logout, mandatory legal consent, ARCOP export/anonymization, and PII unlock audit trail'
  );

  console.log(`✅ 34. Security & Legal Compliance (7 Pillars · v${CURRENT_LEGAL_CONSENT_VERSION}) passed`);

  console.log('\n🎉 ALL P031 COMPREHENSIVE TESTS PASSED!');
}

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ P031 suite failed:', err);
    process.exit(1);
  });
