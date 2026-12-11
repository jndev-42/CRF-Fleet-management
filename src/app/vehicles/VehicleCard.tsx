'use client';

import Link from 'next/link';
import VehiclePhoto from '@/components/vehicle/VehiclePhoto';
import VehicleAssignmentControl from '@/components/vehicle/VehicleAssignmentControl';
import { vehiclePhotoUrl } from '@/lib/vehiclePhoto';
import type { RenaultVehicleData } from '@/lib/renault';
import { DT_STATUS_META, formatDtDateTime, formatDtDay } from './dtFilters';
import type { DashboardVehicle } from './types';
import { assignmentBadgeLabel } from './assignment';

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

function getFuelClass(level: number) {
  if (level >= 50) return 'full';
  if (level >= 25) return 'mid';
  return 'low';
}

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
        <div className="vehicle-card-header" style={{ gap: 12 }}>
          {/* Le nom revient à la ligne entre ses mots ; le badge d'UL, insécable, passe sous le nom
              quand la place manque au lieu d'être écrasé à côté (statut long, nom long). */}
          <div className="vehicle-card-identity">
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <span className="vehicle-name" style={{ overflowWrap: 'anywhere' }}>{vehicle.name}</span>
              {isDtView && vehicle.ulName && (
                <span title={`UL ${vehicle.ulName}`} style={{
                  whiteSpace: 'nowrap',
                  maxWidth: '100%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  fontSize: 10,
                  fontWeight: 600,
                  padding: '1px 6px',
                  borderRadius: 4,
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid var(--border-primary)',
                  color: 'var(--text-secondary)'
                }}>
                  UL {vehicle.ulName}
                </span>
              )}
            </div>
            <div className="vehicle-plate">{vehicle.plate}</div>
            {assignmentBadge && (
              <span
                data-testid="vehicle-assignment-badge"
                title={assignmentBadge}
                style={{
                  display: 'inline-block',
                  marginTop: 6,
                  maxWidth: '100%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: 4,
                  background: 'rgba(139, 92, 246, 0.12)',
                  border: '1px solid rgba(139, 92, 246, 0.3)',
                  color: 'var(--text-primary)',
                }}
              >
                {assignmentBadge}
              </span>
            )}
          </div>
          <div className="vehicle-card-badges">
            <span className="vehicle-type-badge">{vehicle.type}</span>
            {dtMeta ? (
              <span className={`status-badge ${dtMeta.className}`} style={{ textAlign: 'right' }} aria-label={`Statut : ${dtMeta.badge}`}>
                <span aria-hidden="true">{dtMeta.icon}</span>
                {dtMeta.badge}
              </span>
            ) : (
              <span
                className={`status-badge ${statusClass[vehicle.status]}`}
                aria-label={`Statut : ${statusLabels[vehicle.status]}`}
              >
                <span className="status-dot" aria-hidden="true" />
                {statusLabels[vehicle.status]}
              </span>
            )}
            {!availability && vehicle.hasActiveMaintenance && vehicle.status !== 'MAINTENANCE' && (
              <span className="status-badge maintenance" aria-label="Statut : Maintenance en cours">
                <span className="status-dot" aria-hidden="true" />
                🔧 Maintenance
              </span>
            )}
          </div>
        </div>

        {showDriver && vehicle.trips[0] && (
          <div style={{
            padding: '8px 12px',
            background: 'var(--status-inuse-bg)',
            borderRadius: 'var(--radius-sm)',
            fontSize: 13,
            color: 'var(--status-inuse)',
            marginBottom: 12,
          }}>
            🧑‍✈️ {vehicle.trips[0].driverName} {vehicle.trips[0].secondDriverName ? ` & ${vehicle.trips[0].secondDriverName}` : ''} — {vehicle.trips[0].missionType}
          </div>
        )}

        {availability?.status === 'POTENTIAL' && availability.missionSince && (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
            🕓 En mission depuis le {formatDtDay(availability.missionSince)}
          </div>
        )}

        {availability && availability.reservations.length > 0 && (
          <ul
            aria-label="Réservations sur la période"
            style={{
              listStyle: 'none',
              padding: '8px 12px',
              margin: '0 0 12px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-primary)',
              borderRadius: 'var(--radius-sm)',
              fontSize: 13,
              color: 'var(--text-primary)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            {availability.reservations.map((r) => (
              <li key={r.id}>
                <strong>📅 {formatDtDateTime(r.startTime)} → {formatDtDateTime(r.endTime)}</strong>
                <div style={{ color: 'var(--text-secondary)' }}>
                  {r.userName || 'Réservant inconnu'} · {r.status === 'PENDING' ? 'en attente' : 'validée'}
                  {r.reason ? ` · ${r.reason}` : ''}
                </div>
              </li>
            ))}
          </ul>
        )}

        {vehicle.hasDSA && (
          <div style={{ fontSize: 12, color: 'var(--status-available)', marginBottom: 8, fontWeight: 600 }}>🫀 DSA</div>
        )}

        {vehicle.fuelType === 'Électrique' ? (
          <div style={{ fontSize: 12, color: '#3B82F6', marginBottom: 8, fontWeight: 600 }}>⚡ Électrique</div>
        ) : vehicle.fuelType === 'Diesel' ? (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8, fontWeight: 600 }}>⛽ Diesel</div>
        ) : vehicle.fuelType === 'Essence' ? (
          <div style={{ fontSize: 12, color: 'var(--status-inuse)', marginBottom: 8, fontWeight: 600 }}>⛽ Essence</div>
        ) : null}

        {vehicle.transmission === 'Automatique' ? (
          <div style={{ fontSize: 12, color: '#14B8A6', marginBottom: 8, fontWeight: 600 }}>⚙️ Automatique</div>
        ) : vehicle.transmission === 'Manuelle' ? (
          <div style={{ fontSize: 12, color: '#8B5CF6', marginBottom: 8, fontWeight: 600 }}>⚙️ Manuelle</div>
        ) : null}

        <div className="vehicle-meta">
          <div className="meta-item">
            <span className="meta-label">Kilométrage</span>
            <span className="meta-value">
              {rData?.totalMileage
                ? <span>{rData.totalMileage?.toLocaleString('fr-FR')} km</span>
                : `${vehicle.mileage.toLocaleString('fr-FR')} km`
              }
            </span>
          </div>
          <div className="meta-item">
            <span className="meta-label">Stationnement</span>
            <span className="meta-value">
              {vehicle.parkingSpot || '—'}
            </span>
          </div>
        </div>

        {(() => {
          // Display Live Renault Data if available
          if (rData) {
            const isElec = rData.isElectric;
            const val = isElec ? rData.batteryLevel : rData.fuelQuantity;
            const label = isElec ? '🔋 Batterie (live)' : (vehicle.fuelType === 'Diesel' ? '⛽ Diesel (live)' : '⛽ Essence (live)');
            const displayVal = isElec ? `${val}%` : `${val} L`;
            const fillPct = isElec ? (val || 0) : Math.min(((val || 0) / 50) * 100, 100);

            return (
              <div className="fuel-bar-container" {...(isFirst ? { 'data-tour': 'fuel-bar' } : {})}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="meta-label" style={{ color: isElec ? '#2563EB' : 'var(--status-inuse)', fontWeight: 600 }}>{label}</span>
                  <span className="meta-label" style={{ fontWeight: 600 }}>{displayVal}</span>
                </div>
                <div className="fuel-bar">
                  <div
                    className={`fuel-bar-fill ${getFuelClass(fillPct)}`}
                    style={{ width: `${fillPct}%` }}
                  />
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4, textAlign: 'right' }}>
                  Autonomie: {rData.batteryAutonomy || rData.fuelAutonomy || '—'} km
                </div>
              </div>
            );
          }

          // Fallback to manual manual data
          return (
            <div className="fuel-bar-container" {...(isFirst ? { 'data-tour': 'fuel-bar' } : {})}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="meta-label">{vehicle.fuelType === 'Électrique' ? 'Batterie' : (vehicle.fuelType === 'Diesel' ? 'Diesel' : 'Essence')}</span>
                <span className="meta-label">{vehicle.fuelLevel}%</span>
              </div>
              <div className="fuel-bar">
                <div
                  className={`fuel-bar-fill ${getFuelClass(vehicle.fuelLevel)}`}
                  style={{ width: `${vehicle.fuelLevel}%` }}
                />
              </div>
            </div>
          );
        })()}
      </Link>
      {showAssignment && (
        <div style={{
          padding: '12px 24px 16px',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-primary)',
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
