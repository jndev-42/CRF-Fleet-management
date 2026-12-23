/**
 * Carnet de bord d'un véhicule : formes échangées entre l'API et la page.
 * Module sans import serveur, partagé avec le navigateur.
 */
import type { ChecklistEntry } from '@/lib/checklistLabels';

export interface LogbookVehicle {
    id: string;
    name: string;
    plate: string | null;
    type: string | null;
    ulName: string | null;
}

/** Ligne de sortie du registre : léger, sans photo ni commentaire. */
export interface LogbookTripRow {
    kind: 'trip';
    id: string;
    checkOutAt: string;
    checkInAt: string | null;
    /** `null` : le compte n'existe plus. */
    driverName: string | null;
    secondDriverName: string | null;
    missionType: string | null;
    missionName: string | null;
    distanceKm: number | null;
    /** Départ et retour additionnés ; `null` sans aucune réponse enregistrée. */
    checklist: { checked: number; total: number } | null;
    /** Type affiché (`displayDesinfType`), seulement une fois le véhicule rendu. */
    desinfType: string | null;
}

export type LogbookEntry = LogbookTripRow;

export interface LogbookResponse {
    vehicle: LogbookVehicle;
    entries: LogbookEntry[];
    page: number;
    totalPages: number;
    totals: { trips: number };
}

/** Un côté de la sortie (départ ou retour). */
export interface LogbookTripSide {
    at: string | null;
    mileage: number | null;
    fuel: number | null;
    condition: string | null;
    cleanliness: string | null;
    parking: string | null;
    comments: string | null;
    withoutPhoto: boolean;
    checklist: ChecklistEntry[] | null;
}

export interface LogbookTripDetail {
    id: string;
    driverName: string | null;
    secondDriverName: string | null;
    missionType: string | null;
    missionName: string | null;
    missionLeadName: string | null;
    fuelLabel: 'Batterie' | 'Carburant';
    out: LogbookTripSide;
    in: LogbookTripSide;
    distanceKm: number | null;
    /** Km et carburant de retour pas encore confirmés par le constructeur. */
    pendingValidation: boolean;
    /** `null` : véhicule sans DSA. */
    dsaChecked: boolean | null;
    desinfection: { type: string | null; lot: string | null; responsable: string | null } | null;
    incidentText: string | null;
    photosRef: string | null;
    parkingPhoto: string | null;
}
