'use client';

import Link from 'next/link';
import { CalendarDays, CircleParking, Clock, Fuel, Gauge, UserRound, Wrench, Zap } from 'lucide-react';
import { BoiteAutoIcon, BoiteManuelleIcon, DsaIcon, VEHICLE_STATUS_ICONS, VehicleTypeIcon } from '@/components/icons';
import VehiclePhoto from '@/components/vehicle/VehiclePhoto';
import VehicleAssignmentControl from '@/components/vehicle/VehicleAssignmentControl';
import { vehiclePhotoUrl } from '@/lib/vehiclePhoto';
import type { RenaultVehicleData } from '@/lib/renault';
import { DT_STATUS_META, formatDtDateTime, formatDtDay } from './dtFilters';
import type { DashboardVehicle } from './types';
import { assignmentBadgeLabel } from './assignment';
import VehicleFuelGauge from './VehicleFuelGauge';

const statusLabels: Record<string, string> = {
  AVAILABLE: 'Disponible',
  IN_USE: 'En mission',
  MAINTENANCE: 'Maintenance',
};

const statusClass: Record<string, string> = {
  AVAILABLE: 'available',
  IN_USE: 'inuse',
  MAINTENANCE: 'maintenance',
};

/** Badge d'un nom d'UL : une ligne, coupée par des points de suspension. */
const TRUNCATED = { display: 'inline-block', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' } as const;

interface VehicleCardProps {
  vehicle: DashboardVehicle;
  isDtView: boolean;
  renaultData: RenaultVehicleData | undefined;
  /** Porte l'ancre `data-tour="fuel-bar"` du tour guidé (première carte seulement). */
  isFirst: boolean;
  /** Porteur DT sur sa DT active : la fiche s'ouvre en gestion (pas de `?dtView=true`). */
  manageable?: boolean;
  /**
   * Porteur DT (`hasDTRole`) de la DT du véhicule : affiche, sous la carte d'un véhicule propre
   * de DT, le contrôle « Attribution à une UL ». `onAssigned` rafraîchit la liste.
   */
  canAssign?: boolean;
  onAssigned?: () => void;
}


/**
 * Carte véhicule du dashboard. En Vue DT, le badge suit `availability` (calculée par le
 * serveur sur la fenêtre choisie) et la carte détaille les réservations ; en Vue UL,
 * rendu historique inchangé.
 *
 * La vignette est la SŒUR du lien, posée dessus en CSS : un `<button>` ne peut pas vivre
 * dans un `<a>`. Le conteneur `.vehicle-card-slot` est donc l'enfant direct de la grille.
 */
export default function VehicleCard({ vehicle, isDtView, renaultData: rData, isFirst, manageable = false, canAssign = false, onAssigned }: VehicleCardProps) {
  const availability = isDtView ? vehicle.availability : undefined;
  const dtMeta = availability ? DT_STATUS_META[availability.status] : null;
  const showDriver = availability ? availability.status === 'IN_USE' : vehicle.status === 'IN_USE';
  const photoSrc = vehiclePhotoUrl(`/api/vehicles/${encodeURIComponent(vehicle.name)}/photo`, vehicle.photoUpdatedAt);
  const assignmentBadge = assignmentBadgeLabel(vehicle);
  const StatusIcon = VEHICLE_STATUS_ICONS[vehicle.status];
  const showAssignment = canAssign && Boolean(vehicle.isDtOwned);

  return (
    <div className="vehicle-card-slot" style={showAssignment ? { display: 'flex', flexDirection: 'column' } : undefined}>
      {photoSrc && (
        <div className="vehicle-card-photo">
          <VehiclePhoto src={photoSrc} vehicleName={vehicle.name} />
        </div>
      )}
      <Link
        href={`/vehicles/${vehicle.name}${isDtView && !manageable ? '?dtView=true' : ''}`}
        className="vehicle-card"
        style={showAssignment ? { height: 'auto', flex: 1, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 } : undefined}
        // Un préchargement par carte affichée = une fonction serveur réveillée par véhicule de la liste
        prefetch={false}
      >
        <div className="vehicle-card-header">
          <span className={`vehicle-icon ${dtMeta?.className ?? statusClass[vehicle.status] ?? ''}`}>
            <VehicleTypeIcon type={vehicle.type} size={28} aria-hidden="true" />
          </span>
          {/* Le nom revient à la ligne entre ses mots ; le badge d'UL, insécable, passe sous le nom
              quand la place manque au lieu d'être écrasé à côté (statut long, nom long). */}
          <div className="vehicle-card-identity">
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <span className="vehicle-name" style={{ overflowWrap: 'anywhere' }}>{vehicle.name}</span>
              {isDtView && vehicle.ulName && (
                <span className="vehicle-type-badge" title={`UL ${vehicle.ulName}`} style={TRUNCATED}>
                  UL {vehicle.ulName}
                </span>
              )}
            </div>
            <div className="vehicle-plate">{vehicle.plate}</div>
            {assignmentBadge && (
              <span
                data-testid="vehicle-assignment-badge"
                className="vehicle-type-badge"
                title={assignmentBadge}
                style={{ ...TRUNCATED, marginTop: 6 }}
              >
                {assignmentBadge}
              </span>
            )}
          </div>
          <div className="vehicle-card-badges">
            {dtMeta ? (
              <span className={`status-badge ${dtMeta.className}`} aria-label={`Statut : ${dtMeta.badge}`}>
                <dtMeta.icon size={14} aria-hidden="true" />
                {dtMeta.badge}
              </span>
            ) : (
              <span
                className={`status-badge ${statusClass[vehicle.status]}`}
                aria-label={`Statut : ${statusLabels[vehicle.status]}`}
              >
                {StatusIcon && <StatusIcon size={14} aria-hidden="true" />}
                {statusLabels[vehicle.status]}
              </span>
            )}
            {!availability && vehicle.hasActiveMaintenance && vehicle.status !== 'MAINTENANCE' && (
              <span className="status-badge maintenance" aria-label="Statut : Maintenance en cours">
                <Wrench size={14} aria-hidden="true" />
                Maintenance
              </span>
            )}
          </div>
        </div>

        {showDriver && vehicle.trips[0] && (
          <div style={{ display: 'flex', gap: 8, fontSize: 14, lineHeight: '20px' }}>
            <UserRound size={18} aria-hidden="true" />
            <span>
              {vehicle.trips[0].driverName}{vehicle.trips[0].secondDriverName ? ` & ${vehicle.trips[0].secondDriverName}` : ''} — {vehicle.trips[0].missionType}
            </span>
          </div>
        )}

        {availability?.status === 'POTENTIAL' && availability.missionSince && (
          <div style={{ display: 'flex', gap: 8, fontSize: 14, lineHeight: '20px', color: 'var(--gris)' }}>
            <Clock size={18} aria-hidden="true" />
            <span>En mission depuis le {formatDtDay(availability.missionSince)}</span>
          </div>
        )}

        {availability && availability.reservations.length > 0 && (
          <ul
            aria-label="Réservations sur la période"
            style={{
              listStyle: 'none',
              padding: '8px 12px',
              background: 'var(--fond-sourd)',
              border: '1px solid var(--trait)',
              borderRadius: 'var(--radius-sm)',
              fontSize: 13,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            {availability.reservations.map((r) => (
              <li key={r.id}>
                <strong className="avec-icone" style={{ fontWeight: 600 }}>
                  <CalendarDays size={16} aria-hidden="true" />
                  <span>{formatDtDateTime(r.startTime)} → {formatDtDateTime(r.endTime)}</span>
                </strong>
                <div style={{ color: 'var(--gris)' }}>
                  {r.userName || 'Réservant inconnu'} · {r.status === 'PENDING' ? 'en attente' : 'validée'}
                  {r.reason ? ` · ${r.reason}` : ''}
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="vehicle-facts">
          <span title="Type de véhicule">
            <VehicleTypeIcon type={vehicle.type} size={16} aria-hidden="true" />
            {vehicle.type}
          </span>
          <span title="Kilométrage">
            <Gauge size={16} aria-hidden="true" />
            <span className="sr-only">Kilométrage : </span>
            {(rData?.totalMileage || vehicle.mileage).toLocaleString('fr-FR')} km
          </span>
          {vehicle.parkingSpot && (
            <span title="Stationnement">
              <CircleParking size={16} aria-hidden="true" />
              <span className="sr-only">Stationnement : </span>
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{vehicle.parkingSpot}</span>
            </span>
          )}
          {vehicle.fuelType && (
            <span title="Énergie">
              {vehicle.fuelType === 'Électrique' ? <Zap size={16} aria-hidden="true" /> : <Fuel size={16} aria-hidden="true" />}
              {vehicle.fuelType}
            </span>
          )}
          {vehicle.transmission && (
            <span title="Boîte de vitesses">
              {vehicle.transmission === 'Automatique' ? <BoiteAutoIcon size={16} aria-hidden="true" /> : <BoiteManuelleIcon size={16} aria-hidden="true" />}
              {vehicle.transmission}
            </span>
          )}
          {vehicle.hasDSA && (
            <span title="Défibrillateur à bord">
              <DsaIcon size={16} aria-hidden="true" />
              DSA
            </span>
          )}
        </div>

        <VehicleFuelGauge vehicle={vehicle} renaultData={rData} tourAnchor={isFirst} />
      </Link>
      {showAssignment && (
        <div style={{
          padding: '12px 16px 16px',
          background: 'var(--fond)',
          border: '1px solid var(--trait)',
          borderTop: 'none',
          borderRadius: '0 0 var(--radius-lg) var(--radius-lg)',
        }}>
          <VehicleAssignmentControl
            vehicleKey={vehicle.name}
            assignedUlId={vehicle.assignedUlId ?? null}
            assignedUlName={vehicle.assignedUlName ?? null}
            onAssigned={() => onAssigned?.()}
            compact
          />
        </div>
      )}
    </div>
  );
}
