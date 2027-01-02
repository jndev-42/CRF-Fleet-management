import { ClipboardCheck } from 'lucide-react';
import DetailCard, { type DeadlineTone } from '@/components/vehicle/DetailCard';
import type { MechanicalCheckMonthStatus } from '@/lib/mechanicalCheck';

interface MechanicalCheckCardProps {
    status: MechanicalCheckMonthStatus;
    onClick: () => void;
}

function formatDay(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('fr-FR', {
        timeZone: 'Europe/Paris',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
    });
}

export default function MechanicalCheckCard({ status, onClick }: MechanicalCheckCardProps) {
    let value: string;
    let tone: DeadlineTone | undefined;
    let detail: string | null = null;

    if (status.completedAt) {
        if (status.hasUnresolvedIssues) {
            value = 'Problème non corrigé';
            tone = 'danger';
        } else if (status.hasIssues) {
            value = 'Problème corrigé';
            tone = 'attention';
        } else {
            value = 'Effectuée ce mois-ci';
            tone = 'succes';
        }
        detail = `Réalisée le ${formatDay(status.completedAt)}`;
    } else if (status.due) {
        value = 'À effectuer ce mois-ci';
        tone = 'attention';
        detail = 'Attendue au prochain emprunt';
    } else {
        value = 'Option désactivée';
        detail = `${status.totalCount} vérification${status.totalCount > 1 ? 's' : ''} enregistrée${status.totalCount > 1 ? 's' : ''}`;
    }

    return (
        <DetailCard
            title="Vérification mécanique"
            icon={ClipboardCheck}
            value={value}
            tone={tone}
            subtitle="Voir l'historique"
            onClick={onClick}
        >
            {detail && (
                <div style={{ fontSize: 14, lineHeight: '20px', color: 'var(--gris)', marginTop: 12 }}>
                    {detail}
                </div>
            )}
        </DetailCard>
    );
}
