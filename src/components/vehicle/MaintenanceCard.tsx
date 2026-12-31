import { Wrench } from 'lucide-react';
import DetailCard, { deadlineTone } from '@/components/vehicle/DetailCard';
import { Vehicle, MaintenanceRecord } from '@/app/vehicles/[id]/types';
import { getCtSchedule, getPollutionSchedule, getRevisionDisplay, formatDuration } from '@/lib/maintenanceUtils';

interface MaintenanceCardProps {
    vehicle: Vehicle;
    records: MaintenanceRecord[];
    onClick: () => void;
    onEdit?: () => void;
}

function diffDays(target: Date): number {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const t = new Date(target);
    t.setHours(0, 0, 0, 0);
    return Math.round((t.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

/** Échéance formatée : « dans 9 mois », « En retard (2 mois) », « Aujourd'hui ». */
function dueLabel(days: number): string {
    if (days < 0) return `En retard (${formatDuration(Math.abs(days))})`;
    if (days === 0) return "Aujourd'hui";
    return `dans ${formatDuration(days)}`;
}

function lower(label: string): string {
    return label.replace(/^En retard/, 'en retard').replace(/^Aujourd'hui/, "aujourd'hui");
}

/** Mention discrète d'une échéance saisie à la main (surcharge du calcul automatique). */
function ManualMark() {
    return (
        <span
            style={{ fontSize: 12, marginLeft: 6 }}
            title="Date saisie par un gestionnaire, prioritaire sur le calcul automatique jusqu'au prochain passage enregistré"
        >
            (ajustée manuellement)
        </span>
    );
}

export default function MaintenanceCard({ vehicle, records, onClick, onEdit }: MaintenanceCardProps) {
    const ct = getCtSchedule(vehicle, records);
    const pollution = getPollutionSchedule(vehicle, records);
    const revision = getRevisionDisplay(vehicle, records);

    const ctDays = ct.date ? diffDays(ct.date) : null;
    const pollutionDays = pollution.date ? diffDays(pollution.date) : null;
    const revDays = revision?.nextDate ? diffDays(revision.nextDate) : null;

    const remainingKm = revision?.remainingKm ?? null;
    const kmOverdue = remainingKm !== null && remainingKm < 0;
    const kmLabel = remainingKm !== null ? Math.abs(remainingKm).toLocaleString('fr-FR') : '';

    // Valeur de la carte : l'échéance la plus proche, nommée. Une révision dépassée en km est en retard.
    let nearest: { text: string; days: number } | null = null;
    if (ctDays !== null) nearest = { text: `CT ${lower(dueLabel(ctDays))}`, days: ctDays };
    if (pollutionDays !== null && (nearest === null || pollutionDays < nearest.days)) {
        nearest = { text: `Contrôle pollution ${lower(dueLabel(pollutionDays))}`, days: pollutionDays };
    }
    if (kmOverdue) {
        nearest = { text: `Révision dépassée de ${kmLabel} km`, days: -1 };
    } else if (revDays !== null && (nearest === null || revDays < nearest.days)) {
        nearest = { text: `Révision ${lower(dueLabel(revDays))}`, days: revDays };
    }

    const value = nearest ? nearest.text : '—';

    let revisionText: string | null = null;
    if (kmOverdue) {
        revisionText = `dépassée de ${kmLabel} km`;
    } else if (revision) {
        const dateOverdue = revDays !== null && revDays < 0;
        const parts: string[] = [];
        if (revDays !== null) parts.push(dueLabel(revDays));
        if (remainingKm !== null && !dateOverdue) {
            parts.push(`${revDays !== null ? 'ou' : 'dans'} ${kmLabel} km`);
        }
        revisionText = parts.join(' ');
    }

    return (
        <DetailCard
            title="Entretien"
            icon={Wrench}
            value={value}
            tone={nearest ? deadlineTone(nearest.days, 30) : undefined}
            subtitle="Voir l'historique"
            onEdit={onEdit}
            onClick={onClick}
        >
            <div style={{ display: 'grid', gap: 2, fontSize: 14, lineHeight: '20px', color: 'var(--gris)', marginTop: 12 }}>
                <div>
                    Contrôle technique : {ctDays !== null ? dueLabel(ctDays) : '—'}
                    {ct.isManualOverride && <ManualMark />}
                </div>
                {pollutionDays !== null && (
                    <div>
                        Contrôle pollution : {dueLabel(pollutionDays)}
                        {pollution.isManualOverride && <ManualMark />}
                    </div>
                )}
                {revisionText !== null && <div>Révision : {revisionText}</div>}
            </div>
        </DetailCard>
    );
}
