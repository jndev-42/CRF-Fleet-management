import Link from 'next/link';
import { ChevronRight, CircleQuestionMark, CircleX, Clock, Siren, type LucideIcon } from 'lucide-react';
import StatusBadge, { type StatusTone } from '@/components/ui/StatusBadge';
import { incidentTypeLabel, type AttentionPoint, type AttentionUl, type AttentionVehicle } from '@/lib/fleetTracking/attention';
import { CONTROL_TYPE_LABELS, dueLabel, formatControlDay } from '@/lib/fleetTracking/controls';
import { DOSSIER_STATUS_LABELS } from '@/lib/fleetTracking/dossiers';
import styles from './attention.module.css';

const LEVELS: Record<AttentionPoint['level'], { label: string; tone: StatusTone; icon: LucideIcon }> = {
    1: { label: 'Dépassé', tone: 'danger', icon: CircleX },
    2: { label: 'Incident', tone: 'danger', icon: Siren },
    3: { label: 'À venir', tone: 'attention', icon: Clock },
    4: { label: 'Date inconnue', tone: 'neutre', icon: CircleQuestionMark },
};

function remainingKmLabel(km: number): string {
    if (km === 0) return 'kilométrage atteint';
    return km < 0 ? `${(-km).toLocaleString('fr-FR')} km de trop` : `${km.toLocaleString('fr-FR')} km restants`;
}

function pointTitle(point: AttentionPoint): string {
    return point.kind === 'INCIDENT' ? incidentTypeLabel(point.type) : CONTROL_TYPE_LABELS[point.controlType];
}

function pointDetail(point: AttentionPoint): string {
    if (point.kind === 'UNKNOWN') return 'aucune date enregistrée';
    if (point.kind === 'CONTROL') {
        return [dueLabel(point), point.remainingKm !== null && remainingKmLabel(point.remainingKm)].filter(Boolean).join(' · ');
    }
    const day = point.day && formatControlDay(point.day);
    return [
        !day ? 'date inconnue' : point.dayIsDeclaration ? `déclaré le ${day}, date de l'incident non renseignée` : day,
        point.location,
        `dossier ${DOSSIER_STATUS_LABELS[point.dossierStatus]}`,
    ].filter(Boolean).join(' · ');
}

function PointAside({ point, vehicleName }: { point: AttentionPoint; vehicleName: string }) {
    if (point.kind !== 'INCIDENT') {
        return point.appointmentDate && <span className={styles.appointment}>RDV le {formatControlDay(point.appointmentDate)}</span>;
    }
    const day = point.day ? ` du ${formatControlDay(point.day)}` : '';
    return (
        <a
            className={styles.pdf}
            href={`/api/incidents/${encodeURIComponent(point.id)}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Rapport PDF : ${incidentTypeLabel(point.type)}${day}, ${vehicleName} (nouvel onglet)`}
        >
            Rapport PDF
        </a>
    );
}

function ownerLabel(owner: NonNullable<AttentionVehicle['owner']>, uls: AttentionUl[]): { name: string; assignedTo: string | null } {
    const nameOf = (id: string) => uls.find(u => u.id === id)?.name ?? 'UL inconnue';
    return {
        name: owner.ulId === null ? 'Véhicules de la DT' : nameOf(owner.ulId),
        assignedTo: owner.assignedUlId && nameOf(owner.assignedUlId),
    };
}

/** Un véhicule et ses points d'attention ; l'en-tête entier ouvre sa fiche (jamais en lecture seule). */
export default function AttentionVehicleBlock({ vehicle, uls }: { vehicle: AttentionVehicle; uls: AttentionUl[] }) {
    const owner = vehicle.owner && ownerLabel(vehicle.owner, uls);
    return (
        <section className={styles.block}>
            <div className={styles.head}>
                <div className={styles.headText}>
                    <h3 className={styles.name}>
                        <Link href={`/vehicles/${encodeURIComponent(vehicle.name)}`} className={styles.link}>{vehicle.name}</Link>
                    </h3>
                    <span className={styles.meta}>{[vehicle.plate, vehicle.type].filter(Boolean).join(' · ')}</span>
                    {owner && (
                        <span className={styles.meta}><b>{owner.name}</b>{owner.assignedTo && ` · attribué à ${owner.assignedTo}`}</span>
                    )}
                </div>
                <ChevronRight size={18} aria-hidden="true" />
            </div>
            <ul className={styles.points}>
                {vehicle.points.map(point => (
                    <li key={point.kind === 'INCIDENT' ? point.id : point.controlType} className={styles.point}>
                        <span><StatusBadge tone={LEVELS[point.level].tone} icon={LEVELS[point.level].icon}>{LEVELS[point.level].label}</StatusBadge></span>
                        <b>{pointTitle(point)}</b>
                        <span className={styles.detail}>{pointDetail(point)}</span>
                        <span className={styles.aside}><PointAside point={point} vehicleName={vehicle.name} /></span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
