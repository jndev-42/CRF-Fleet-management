'use client';

import VehicleAssignmentControl from '@/components/vehicle/VehicleAssignmentControl';
import type { Vehicle } from './types';

interface VehicleAssignmentCardProps {
    vehicle: Vehicle;
    /** Porteur DT (`hasDTRole`) de la DT du véhicule : contrôle « Attribution à une UL ». */
    canAssign: boolean;
    /** La session est l'UL attributaire du véhicule. */
    isAssignedUl: boolean;
    onAssigned: (assignedUlId: string | null, assignedUlName: string | null) => void;
}

/**
 * Attribution DT → UL d'un véhicule propre de DT sur sa fiche : contrôle pour le rôle DT, simple
 * mention pour les autres (« Attribué par la DT » côté UL attributaire). Rien hors véhicule de DT.
 */
export default function VehicleAssignmentCard({ vehicle, canAssign, isAssignedUl, onAssigned }: VehicleAssignmentCardProps) {
    if (!vehicle.isDtOwned) return null;
    if (!canAssign && !vehicle.assignedUlId) return null;

    return (
        <div className="detail-card" style={{ marginBottom: 24 }} data-testid="vehicle-assignment-card">
            {canAssign ? (
                <VehicleAssignmentControl
                    vehicleKey={vehicle.name}
                    assignedUlId={vehicle.assignedUlId ?? null}
                    assignedUlName={vehicle.assignedUlName ?? null}
                    onAssigned={onAssigned}
                />
            ) : (
                <div style={{ fontSize: 14, color: 'var(--text-primary)' }}>
                    {isAssignedUl
                        ? 'Attribué par la DT : ce véhicule de la DT est géré au quotidien par votre UL.'
                        : `Attribué à l'UL ${vehicle.assignedUlName ?? ''}`}
                </div>
            )}
        </div>
    );
}
