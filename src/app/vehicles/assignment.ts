import type { DashboardVehicle } from './types';

/** Badge d'attribution DT → UL : « Attribué par la DT » côté UL attributaire, « Attribué à l'UL … » sinon. */
export function assignmentBadgeLabel(vehicle: Pick<DashboardVehicle, 'assignedUlId' | 'assignedUlName' | 'assignedByDt'>): string | null {
  if (!vehicle.assignedUlId) return null;
  if (vehicle.assignedByDt) return 'Attribué par la DT';
  return vehicle.assignedUlName ? `Attribué à l'UL ${vehicle.assignedUlName}` : null;
}
