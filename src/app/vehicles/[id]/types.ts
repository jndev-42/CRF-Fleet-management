import type { VehicleDocumentMeta } from '@/lib/vehicleDocuments/types';
import type { MechanicalCheckMonthStatus, MechanicalCheckRecord } from '@/lib/mechanicalCheck';

export interface Trip {
    id: string;
    /** FK to User.id — the primary driver */
    driverId: string;
    /** FK to User.id — optional second driver */
    secondDriverId: string | null;
    /** Computed from JOIN User — present in API responses */
    driverName: string | null;
    driverEmail: string | null;
    /** Computed from JOIN User — present in API responses */
    secondDriverName: string | null;
    secondDriverEmail: string | null;
    missionType: string;
    missionName: string | null;
    /** Responsable de la mission (CI, CDPE…), texte libre optionnel */
    missionLeadName?: string | null;
    /** Prise validée sans photo malgré l'obligation de l'UL */
    photosSkipped?: boolean;
    /** Retour validé sans photo malgré l'obligation de l'UL */
    photosSkippedIn?: boolean;
    checkOutAt: string;
    checkInAt: string | null;
    mileageOut: number;
    mileageIn: number | null;
    fuelOut: number;
    fuelIn: number | null;
    parkingOut: string | null;
    parkingIn: string | null;
    conditionOut: string;
    conditionIn: string | null;
    cleanlinessOut: string | null;
    cleanlinessIn: string | null;
    dsaChecked: boolean;
    commentsOut: string | null;
    commentsIn: string | null;
    incident: string | null;
    parkingPhoto: string | null;
    driveFolderId: string | null;
    renaultDataValidated: number | null;
    renaultLastCheckedAt: string | null;
    /** Nom du responsable de la désinfection (renseigné au check-in pour les missions Désinfection) */
    desinfResponsable: string | null;
    /** Numéro de lot du produit désinfectant (renseigné au check-in pour les missions Désinfection) */
    desinfLotNumber: string | null;
    /** Type de désinfection saisi au retour : 'simple', 'complète' ou 'aucune' (« Pas de désinf », sans lot) */
    desinfType: string | null;
    /** ID de l'utilisateur pré-renseigné comme responsable désinf. (avant check-in) */
    desinfResponsableId: string | null;
    /** Vérification mécanique mensuelle réalisée ou esquivée sur cette sortie */
    mechanicalCheck?: MechanicalCheckRecord | null;
}

export interface DesinfectionRecord {
    id: string;
    checkOutAt: string;
    checkInAt: string;
    desinfResponsable: string | null;
    desinfLotNumber: string | null;
    /** Type de désinfection saisi au retour : 'simple' ou 'complète' (NULL pour une mission « Désinfection ») */
    desinfType: string | null;
    /** Type de mission du trajet : « Désinfection » = désinfection périodique (affichée « Trimestrielle », cf. displayDesinfType) */
    missionType?: string | null;
    driverName: string | null;
}

export interface Vehicle {
    id: string;
    name: string;
    type: string;
    plate: string;
    status: string;
    parkingSpot: string | null;
    fuelLevel: number;
    mileage: number;
    hasDSA: boolean;
    /** Suivi de désinfection à chaque retour (véhicules non-VPSP) */
    desinfTracking: boolean;
    /** VPSP : lot et type demandés à chaque retour, en plus de la désinfection périodique */
    desinfOnReturn?: boolean;
    /** Périodicité de désinfection en mois (1, 2 ou 3 — défaut 3), utilisée pour les VPSP */
    desinfIntervalMonths: number;
    /** Vérification mécanique mensuelle activée sur ce véhicule */
    mechanicalCheckEnabled?: boolean;
    /** Statut mensuel (Europe/Paris) et compteurs de vérifications mécaniques */
    mechanicalCheckStatus?: MechanicalCheckMonthStatus;
    /** Seuil de carburant au retour de l'UL du véhicule, en % (défaut 25) */
    minFuelReturnPercent?: number;
    /** Photos de départ obligatoires dans l'UL du véhicule (dérogation possible) */
    checkoutPhotosRequired?: boolean;
    notes: string | null;
    vin: string | null;
    /**
     * Connexion marque du véhicule, `null` s'il n'est pas connecté.
     * Remplace le prédicat historique « connecté = `vin` non nul ».
     */
    connection: { status: string; lastError?: string | null; brand?: string; connectedAt?: string } | null;
    fuelType: string | null;
    /** Type de boîte de vitesses : 'Manuelle' | 'Automatique' */
    transmission: string | null;
    maxFuelCapacity: number | null;
    maxBatteryCapacityKwh: number | null;
    /** Date (YYYY-MM-DD) de la dernière désinfection — uniquement pour les VPSP */
    lastDesinfDate: string | null;
    /** Date (YYYY-MM-DD) max avant la prochaine désinfection = lastDesinfDate + desinfIntervalMonths mois */
    nextDesinfMaxDate: string | null;
    /** Date (YYYY-MM-DD) de la première immatriculation */
    firstRegistrationDate: string | null;
    /** Intervalle en km entre deux révisions */
    revisionKmInterval: number | null;
    /** Intervalle en années entre deux révisions */
    revisionYearInterval: number | null;
    /** Marque (ex. Renault) */
    brand?: string | null;
    /** Modèle (ex. Master) */
    model?: string | null;
    /** Nombre de places (0 pour une remorque) */
    seats?: number | null;
    /** Assurance : 'Tous risques' | 'Tiers' */
    insurance?: string | null;
    /** N° Série BAUS — VPSP uniquement, `null` pour les autres types */
    bausSerialNumber?: string | null;
    /** Suivi du contrôle pollution activé */
    pollutionTracking?: boolean;
    /** Date (YYYY-MM-DD) du prochain CT saisie manuellement, prioritaire sur le calcul */
    nextCtDateOverride?: string | null;
    /** Date (YYYY-MM-DD) du prochain contrôle pollution saisie manuellement */
    nextPollutionDateOverride?: string | null;
    /** UL attributaire d'un véhicule propre de la DT */
    assignedUlId?: string | null;
    /** Nom de l'UL attributaire */
    assignedUlName?: string | null;
    /** Documents PDF liés au véhicule (métadonnées seulement) — vide s'il n'y en a pas */
    documents?: VehicleDocumentMeta[];
    /** Date ISO du dernier dépôt de la photo — `null` si le véhicule n'en a pas */
    photoUpdatedAt?: string | null;
    ulId?: string | null;
    /** Véhicule propre d'une DT : réservable et empruntable par tout chauffeur éligible. */
    isDtOwned?: boolean;
    activeMaintenance?: {
        id: string;
        startDate: string;
        endDate: string | null;
        reason: string;
    } | null;
    trips: Trip[];
}

export interface MaintenanceRecord {
    id: string;
    vehicleId: string;
    /** Date de l'opération — format YYYY-MM-DD */
    date: string;
    type: 'CT' | 'REVISION' | 'CT_REVISION' | 'POLLUTION';
    mileage: number | null;
    createdAt: string;
}
