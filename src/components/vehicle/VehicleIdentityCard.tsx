import DetailCard from '@/components/vehicle/DetailCard';
import { isVpspVehicleType } from '@/lib/mission-types';
import type { Vehicle } from '@/app/vehicles/[id]/types';
import styles from './VehicleIdentityCard.module.css';

interface VehicleIdentityCardProps {
    vehicle: Vehicle;
}

/** `YYYY-MM-DD` → `JJ/MM/AAAA` (sans passer par `Date`, pas de décalage de fuseau). */
function formatDay(day: string | null | undefined): string | null {
    if (!day) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : day;
}

/**
 * Carte « Identification » de la fiche véhicule : marque, modèle, date de MEC, places,
 * assurance et, pour un VPSP seulement, le N° Série BAUS.
 */
export default function VehicleIdentityCard({ vehicle }: VehicleIdentityCardProps) {
    const isVpsp = isVpspVehicleType(vehicle.type);
    const title = [vehicle.brand, vehicle.model].filter(Boolean).join(' ') || '—';
    const rows: Array<[string, string]> = [
        ['Marque', vehicle.brand || '—'],
        ['Modèle', vehicle.model || '—'],
        ['Date de MEC (1ère immatriculation)', formatDay(vehicle.firstRegistrationDate) ?? '—'],
        ['Nombre de places', vehicle.seats !== null && vehicle.seats !== undefined ? String(vehicle.seats) : '—'],
        ['Assurance', vehicle.insurance || '—'],
    ];
    if (isVpsp) rows.push(['N° Série BAUS', vehicle.bausSerialNumber || '—']);

    return (
        <DetailCard title="Identification" value={title} valueStyle={{ fontSize: 18 }}>
            <dl className={styles.list}>
                {rows.map(([label, value]) => (
                    <div key={label} style={{ display: 'contents' }}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>
        </DetailCard>
    );
}
