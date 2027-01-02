/**
 * Carnet de bord d'un véhicule : formes échangées entre l'API et la page.
 * Module sans import serveur, partagé avec le navigateur.
 */
import type { ChecklistEntry } from '@/lib/checklistLabels';
import type { MechanicalCheckRecord, MechanicalCheckSummary } from '@/lib/mechanicalCheck';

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
    /** Résumé de la vérification mécanique mensuelle associée à la sortie, si présente. */
    mechanicalCheck?: MechanicalCheckSummary | null;
}

/** Écart entre un incident et une sortie. */
export interface IncidentGap {
    tripId: string;
    relation: 'before' | 'during' | 'after';
    /** Minutes jusqu'à la borne la plus proche ; 0 pendant la sortie. */
    minutes: number;
    /** Borne la plus proche : départ (`before`, `during`) ou retour (`after`) de la sortie. */
    tripAt: string;
}

export interface LogbookIncident {
    kind: 'incident';
    id: string;
    type: string | null;
    status: 'DRAFT' | 'SUBMITTED';
    at: string;
    /** Sans date d'incident : `at` est la date de déclaration. */
    atIsDeclaration: boolean;
    location: string | null;
    /** `null` : déclarant sans compte ou masqué. */
    authorName: string | null;
    /** Rattaché à une sortie existante du véhicule ; sinon seulement placé à côté. */
    linked: boolean;
    /** Sortie liée, ou la plus proche ; `null` sans aucune sortie. */
    gap: IncidentGap | null;
}

/** Passage d'entretien : un jour, sans heure. */
export interface LogbookMaintenance {
    kind: 'maintenance';
    id: string;
    /** `CT`, `REVISION`, `CT_REVISION` ou `POLLUTION`. */
    type: string;
    /** `AAAA-MM-JJ` */
    day: string;
    mileage: number | null;
}

/** Immobilisation, en jours ; `endDay` `null` : en cours. */
export interface LogbookImmobilisation {
    kind: 'immobilisation';
    id: string;
    reason: string;
    day: string;
    endDay: string | null;
}

export type LogbookUpkeep = LogbookMaintenance | LogbookImmobilisation;
export type LogbookEntry = LogbookTripRow | LogbookIncident | LogbookUpkeep;

export interface LogbookResponse {
    vehicle: LogbookVehicle;
    entries: LogbookEntry[];
    page: number;
    totalPages: number;
    /** Le véhicule n'a aucune entrée, quels que soient la période et le filtre. */
    empty: boolean;
    /** Entrées retenues, toutes pages confondues. */
    totals: { trips: number; incidents: number; upkeep: number };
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
    /** Vérification mécanique mensuelle réalisée ou esquivée sur cette sortie. */
    mechanicalCheck?: MechanicalCheckRecord | null;
    /** Rapports liés à cette sortie. */
    incidents: LogbookIncident[];
    /** Texte saisi au retour. */
    incidentText: string | null;
    photosRef: string | null;
    parkingPhoto: string | null;
}
