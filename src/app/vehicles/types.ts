import type { DtAvailability } from '@/lib/dtAvailability';
import type { VehicleDueDates } from '@/lib/fleetTracking/controls';

/** Champs de pilotage renvoyés par `GET /api/vehicles` aux rôles de la vue tableau. */
export interface FleetTableData extends VehicleDueDates {
    brand: string | null;
    model: string | null;
    firstRegistrationDate: string | null;
    seats: number | null;
    insurance: string | null;
    /** VPSP uniquement, `null` sinon. */
    bausSerialNumber: string | null;
    /** Date (YYYY-MM-DD, Europe/Paris) de la dernière vérification mécanique effectuée, ou `null`. */
    lastMechanicalCheckDate: string | null;
}

/**
 * Forme réellement renvoyée par `GET /api/vehicles` pour la liste du dashboard.
 *
 * Volontairement distinct du `Vehicle` de `@/app/vehicles/[id]/types` : la route de
 * liste ne joint que le trip **actif** projeté sur 7 champs (`api/vehicles/route.ts:79-80,136-143`)
 * et n'expose ni `desinfTracking`, ni `activeMaintenance`, ni les dates de révision.
 * Typer la liste avec le `Vehicle` complet serait un mensonge de typage : `CheckOutModal`
 * prérempli depuis un tel objet ne trouverait jamais son dernier trajet terminé.
 * Le véhicule sélectionné est donc hydraté par `GET /api/vehicles/{name}` avant d'ouvrir
 * le modal, et c'est seulement ce payload-là qui porte le type `Vehicle`.
 */
export interface DashboardVehicle {
    id: string;
    name: string;
    type: string;
    plate: string;
    status: string;
    /** Maintenance active en cours, indépendante de `status` (un véhicule IN_USE peut la porter). */
    hasActiveMaintenance: boolean;
    parkingSpot: string | null;
    fuelLevel: number;
    mileage: number;
    hasDSA: boolean;
    /** VPSP : lot et type demandés à chaque retour, en plus de la désinfection périodique (`false` sinon). */
    desinfOnReturn?: boolean;
    notes: string | null;
    vin: string | null;
    /**
     * Connexion marque du véhicule, `null` s'il n'est pas connecté.
     * Remplace le prédicat historique « connecté = `vin` non nul ».
     */
    connection: { status: string; lastError?: string | null; brand?: string; connectedAt?: string } | null;
    fuelType: string | null;
    transmission: string | null;
    ulId?: string | null;
    ulName?: string | null;
    /** Véhicule propre d'une DT : réservable et empruntable par tout chauffeur éligible, même depuis la vue globale. */
    isDtOwned?: boolean;
    /** Véhicule de DT attribué à une UL : son id (`null` sinon). */
    assignedUlId?: string | null;
    /** Nom de l'UL attributaire (badge « Attribué à l'UL … »). */
    assignedUlName?: string | null;
    /** La session est l'UL attributaire : badge « Attribué par la DT ». */
    assignedByDt?: boolean;
    /** Date de dépôt de la photo, `null` sans photo : versionne l'URL de la vignette (`vehiclePhotoUrl`). */
    photoUpdatedAt: string | null;
    /**
     * Données de la vue tableau, présentes seulement pour `canUseFleetTable`
     * (gestionnaires véhicules et rôle DT). Dates `YYYY-MM-DD`, `null` si inconnue ou non suivie.
     */
    fleetTable?: FleetTableData;
    /** Vue DT uniquement : disponibilité calculée par le serveur sur la fenêtre demandée. */
    availability?: DtAvailability;
    trips: {
        id: string;
        driverName: string;
        /** Email du conducteur principal — seul moyen, côté dashboard, de reconnaître SON trajet. */
        driverEmail: string | null;
        secondDriverName?: string | null;
        /** Email du second conducteur, `null` s'il n'y en a pas. */
        secondDriverEmail: string | null;
        missionType: string;
        checkOutAt: string;
    }[];
}
