import {
    Bus,
    CalendarDays,
    Car,
    CircleCheck,
    Clock,
    Motorbike,
    Route,
    Truck,
    Wrench,
    createLucideIcon,
    type LucideIcon,
    type LucideProps,
} from 'lucide-react';
import { canonicalVehicleType, type VehicleType } from '@/lib/vehicleTypes';

/**
 * Icônes de Martine.
 *
 * La famille est Lucide : trait de 2 px, couleur du texte. On importe directement depuis
 * `lucide-react` ce qui y existe ; ne figurent ici que les huit icônes dessinées sur la même
 * grille faute d'équivalent, et les correspondances partagées (type de véhicule, statut).
 * Aucune icône ne montre de croix : l'emblème est protégé.
 */

export const VpspIcon = createLucideIcon('vpsp', [
    ['path', { d: 'M5 17H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h11v10H9', key: 'caisse' }],
    ['path', { d: 'M14 10h4l4 4v3h-3', key: 'cabine' }],
    ['circle', { cx: '7', cy: '17', r: '2', key: 'roue-ar' }],
    ['circle', { cx: '17', cy: '17', r: '2', key: 'roue-av' }],
    ['path', { d: 'M7 4h4', key: 'gyrophare' }],
    ['path', { d: 'M5 11h5', key: 'bande' }],
]);

export const PcmIcon = createLucideIcon('pcm', [
    ['path', { d: 'M5 18H3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h12v8H9', key: 'caisse' }],
    ['path', { d: 'M15 12h4l3 3v3h-3', key: 'cabine' }],
    ['circle', { cx: '7', cy: '18', r: '2', key: 'roue-ar' }],
    ['circle', { cx: '17', cy: '18', r: '2', key: 'roue-av' }],
    ['path', { d: 'M8 10V6', key: 'antenne' }],
    ['path', { d: 'M5 6a4 4 0 0 1 0-4', key: 'onde-g' }],
    ['path', { d: 'M11 2a4 4 0 0 1 0 4', key: 'onde-d' }],
]);

export const RemorqueIcon = createLucideIcon('remorque', [
    ['path', { d: 'M5 16H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v9h-5', key: 'caisse' }],
    ['circle', { cx: '8', cy: '17', r: '3', key: 'roue' }],
    ['path', { d: 'M16 14h6', key: 'timon' }],
    ['path', { d: 'M20 14v4', key: 'bequille' }],
]);

export const QuadIcon = createLucideIcon('quad', [
    ['circle', { cx: '6', cy: '16', r: '4', key: 'roue-ar' }],
    ['circle', { cx: '18', cy: '16', r: '4', key: 'roue-av' }],
    ['path', { d: 'M10 16h4', key: 'chassis' }],
    ['path', { d: 'M4 9h7l2 3h3l-2-6h3', key: 'selle' }],
]);

export const DsaIcon = createLucideIcon('dsa', [
    ['path', { d: 'M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5', key: 'coeur' }],
    ['path', { d: 'm13 8-3 4h4l-3 4', key: 'eclair' }],
]);

export const DesinfectionIcon = createLucideIcon('desinfection', [
    ['path', { d: 'M7 11h6a2 2 0 0 1 2 2v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a2 2 0 0 1 2-2', key: 'flacon' }],
    ['path', { d: 'M8 11V7h4v4', key: 'col' }],
    ['path', { d: 'M6 3h8v4H8', key: 'tete' }],
    ['path', { d: 'M5 16h10', key: 'niveau' }],
    ['path', { d: 'M18 3h.01', key: 'goutte-1' }],
    ['path', { d: 'M18 7h.01', key: 'goutte-2' }],
    ['path', { d: 'M21 5h.01', key: 'goutte-3' }],
]);

export const BoiteManuelleIcon = createLucideIcon('boite-manuelle', [
    ['path', { d: 'M5 6v12', key: 'grille-1' }],
    ['path', { d: 'M12 6v12', key: 'grille-2' }],
    ['path', { d: 'M19 6v6H5', key: 'grille-3' }],
    ['circle', { cx: '5', cy: '4', r: '1', key: 'v1' }],
    ['circle', { cx: '12', cy: '4', r: '1', key: 'v3' }],
    ['circle', { cx: '19', cy: '4', r: '1', key: 'v5' }],
    ['circle', { cx: '5', cy: '20', r: '1', key: 'v2' }],
    ['circle', { cx: '12', cy: '20', r: '1', key: 'v4' }],
]);

export const BoiteAutoIcon = createLucideIcon('boite-auto', [
    ['circle', { cx: '12', cy: '12', r: '10', key: 'cercle' }],
    ['path', { d: 'm8.5 16 3.5-8 3.5 8', key: 'a' }],
    ['path', { d: 'M9.8 13h4.4', key: 'barre' }],
]);

const VEHICLE_TYPE_ICONS: Record<VehicleType, LucideIcon> = {
    VPSP: VpspIcon,
    VL: Car,
    Utilitaire: Truck,
    Moto: Motorbike,
    Minibus: Bus,
    Remorque: RemorqueIcon,
    PCM: PcmIcon,
    Quad: QuadIcon,
};

/** Icône du type de véhicule ; une voiture pour un type inconnu. */
export function VehicleTypeIcon({ type, ...props }: Omit<LucideProps, 'type'> & { type: string | null | undefined }) {
    const canonical = canonicalVehicleType(type);
    const Icon = canonical ? VEHICLE_TYPE_ICONS[canonical] : Car;
    return <Icon {...props} />;
}

/** Icône de chaque statut de véhicule, vue UL et vue DT confondues. */
export const VEHICLE_STATUS_ICONS: Record<string, LucideIcon> = {
    AVAILABLE: CircleCheck,
    POTENTIAL: Clock,
    RESERVED: CalendarDays,
    IN_USE: Route,
    MAINTENANCE: Wrench,
};
