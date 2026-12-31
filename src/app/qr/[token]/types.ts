import type { VehicleDocumentMeta } from '@/lib/vehicleDocuments/types';
import type { MechanicalCheckMonthStatus, MechanicalCheckRecord } from '@/lib/mechanicalCheck';

export interface ActiveTrip {
    id: string;
    vehicleId: string;
    driverId: string;
    secondDriverId: string | null;
    driverName: string | null;
    driverEmail: string | null;
    secondDriverName: string | null;
    secondDriverEmail: string | null;
    missionType: string;
    missionName: string | null;
    missionLeadName?: string | null;
    checkOutAt: string;
    mileageOut: number;
    fuelOut: number;
    conditionOut: string;
    mechanicalCheck?: MechanicalCheckRecord | null;
}

export interface QRVehicle {
    id: string;
    name: string;
    plate: string;
    type: string;
    status: string;
    fuelLevel: number;
    mileage: number;
    fuelType: string | null;
    hasDSA: boolean;
    desinfTracking: boolean;
    /** VPSP : lot et type demandés à chaque retour (en plus de la désinfection périodique). */
    desinfOnReturn?: boolean;
    /** Vérification mécanique mensuelle activée sur ce véhicule. */
    mechanicalCheckEnabled?: boolean;
    /** Statut mensuel (Europe/Paris) de la vérification mécanique. */
    mechanicalCheckStatus?: MechanicalCheckMonthStatus;
    /** Suivi du contrôle pollution (case « Contrôle pollution » au retour d'un passage au garage). */
    pollutionTracking?: boolean;
    parkingSpot: string | null;
    /**
     * Statut de connexion seul — le parcours QR n'expose ni `lastError` (message Gigya
     * contenant typiquement le login), ni `brand`, ni `connectedAt`, ni `credentialId`.
     */
    connection: { status: string } | null;
    maxFuelCapacity: number | null;
    /** Seuil de carburant au retour de l'UL du véhicule, en % (défaut 25) */
    minFuelReturnPercent?: number;
    /** Documents PDF liés au véhicule (métadonnées seulement) — vide s'il n'y en a pas. */
    documents?: VehicleDocumentMeta[];
    /** Date ISO du dernier dépôt de la photo — `null` si le véhicule n'en a pas. */
    photoUpdatedAt?: string | null;
    activeTrip: ActiveTrip | null;
}

export function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleString('fr-FR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });
}
