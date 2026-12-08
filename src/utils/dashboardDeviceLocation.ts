import type { MiningSite, SensorDevice } from '../types';

const normalizeLocation = (value: string) => value.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

export function resolveCordonNorteDeviceLocation(
  device: SensorDevice, sites: MiningSite[], currentSite: MiningSite,
): SensorDevice {
  const isCordonNorte = (site: MiningSite) => /^(?:faena )?cordon norte$/.test(normalizeLocation(site.name));
  const candidates = sites.filter(isCordonNorte);
  const site = candidates.find(item => item.id === currentSite.id) ??
    (candidates.length === 1 ? candidates[0] : undefined);
  if (!site) return device;

  const sector = site.activeSectors.find(item => item.id === device.sectorId) ??
    (device.siteId === site.id ? site.activeSectors.find(item =>
      normalizeLocation(item.name) === normalizeLocation(device.sectorName)
    ) : undefined);
  return {
    ...device, siteId: site.id, siteName: site.name,
    sectorId: sector?.id ?? '', sectorName: sector?.name ?? '',
    crewId: device.siteId === site.id ? device.crewId : undefined,
    crewName: device.siteId === site.id ? device.crewName : undefined,
  };
}
