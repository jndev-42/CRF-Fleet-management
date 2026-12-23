import type { LogbookIncident } from '@/lib/logbook/types';
import { incidentDate, incidentLabel, incidentMention } from './format';
import styles from './carnet.module.css';

function PdfLink({ id }: { id: string }) {
    return <a href={`/api/incidents/${encodeURIComponent(id)}/pdf`} className={`btn btn-secondary ${styles.action}`}>Rapport PDF</a>;
}

function Facts({ incident }: { incident: LogbookIncident }) {
    return (
        <p className={styles.summary}>
            {incidentDate(incident)}{incident.location && ` · ${incident.location}`}<br />
            Déclaré par {incident.authorName ?? 'une personne inconnue'}
        </p>
    );
}

function Status({ incident }: { incident: LogbookIncident }) {
    const submitted = incident.status === 'SUBMITTED';
    return <span className={`status-badge ${submitted ? 'available' : 'inuse'}`}>{submitted ? 'Validé' : 'Brouillon'}</span>;
}

/** Rapport lié, dans le détail de sa sortie. */
export function LinkedIncident({ incident }: { incident: LogbookIncident }) {
    return (
        <div className={styles.incidentBox}>
            <div className={styles.detailHead}><strong>{incidentLabel(incident.type)}</strong><Status incident={incident} /></div>
            <Facts incident={incident} />
            {incident.status === 'SUBMITTED' && <PdfLink id={incident.id} />}
        </div>
    );
}

/** Détail d'un incident sans sortie liée. */
export default function IncidentDetail({ incident, onOpenTrip }: { incident: LogbookIncident; onOpenTrip: (tripId: string) => void }) {
    const { gap } = incident;
    return (
        <>
            <div className={styles.detailHead}><h2 className={styles.detailTitle}>{incidentLabel(incident.type)}</h2><Status incident={incident} /></div>
            <Facts incident={incident} />
            <section className={styles.section}>
                <h3 className="trip-detail-label">Sortie la plus proche</h3>
                <p>{incidentMention(incident)}</p>
                {gap && <button type="button" className={`btn btn-secondary ${styles.action}`} onClick={() => onOpenTrip(gap.tripId)}>Voir cette sortie</button>}
            </section>
            {incident.status === 'SUBMITTED' && <div className={styles.section}><PdfLink id={incident.id} /></div>}
        </>
    );
}
