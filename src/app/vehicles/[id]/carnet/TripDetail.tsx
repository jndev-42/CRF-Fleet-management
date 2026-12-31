import { useState, type ReactNode } from 'react';
import { Camera, CameraOff, Check, CircleCheck, Hourglass, Route, X } from 'lucide-react';
import PhotoViewer from '@/components/PhotoViewer';
import MechanicalCheckDetails from '@/components/vehicle/MechanicalCheckDetails';
import StatusBadge from '@/components/ui/StatusBadge';
import type { LogbookTripDetail, LogbookTripSide } from '@/lib/logbook/types';
import { desinfLabel, duration, longDay, number, plural, shortDay, time } from './format';
import { LinkedIncident } from './IncidentDetail';
import styles from './carnet.module.css';

const PROBLEM = 'Problème signalé';

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className={styles.section}>
            <h3 className="detail-card-title">{title}</h3>
            {children}
        </section>
    );
}

/** Détail d'une sortie, en lecture seule. Une section vide est masquée, sauf la checklist. */
export default function TripDetail({ trip }: { trip: LogbookTripDetail }) {
    const [showPhotos, setShowPhotos] = useState(false);
    const ongoing = !trip.in.at;
    const mission = [trip.missionType, trip.missionName].filter(Boolean).join(', ') || '—';
    const facts = [mission, duration(trip.out.at, trip.in.at), trip.distanceKm !== null ? `${number(trip.distanceKm)} km` : null];
    const pending = trip.pendingValidation && <span className={styles.sub}><Hourglass className="icone-texte" aria-hidden="true" />Vérification…</span>;
    const percent = (v: number | null) => (v === null ? '—' : `${v} %`);
    const condition = (side: LogbookTripSide) =>
        side.condition === PROBLEM ? <span className={styles.problem}>{PROBLEM}</span> : side.condition ?? '—';

    const rows: [string, ReactNode, ReactNode][] = [
        ['Date', shortDay(trip.out.at), shortDay(trip.in.at)],
        ['Heure', time(trip.out.at), time(trip.in.at)],
        ['Km', number(trip.out.mileage), <>{number(trip.in.mileage)}{pending}</>],
        [trip.fuelLabel, percent(trip.out.fuel), <>{percent(trip.in.fuel)}{pending}</>],
        ['État', condition(trip.out), condition(trip.in)],
        ['Propreté', trip.out.cleanliness ?? '—', trip.in.cleanliness ?? '—'],
        ['Place', trip.out.parking ?? '—', trip.in.parking ?? '—'],
    ];

    return (
        <>
            <div className={styles.detailHead}>
                <h2 className={styles.detailTitle}>{longDay(trip.out.at)}</h2>
                <StatusBadge tone={ongoing ? 'attente' : 'succes'} icon={ongoing ? Route : CircleCheck}>{ongoing ? 'En cours' : 'Terminé'}</StatusBadge>
            </div>
            <p className={styles.summary}>
                {facts.filter(Boolean).join(' · ')}<br />
                {trip.driverName ?? 'Conducteur inconnu'}{trip.secondDriverName && ` & ${trip.secondDriverName}`}
                {trip.missionLeadName && ` · Responsable de la mission : ${trip.missionLeadName}`}
            </p>

            <table className={styles.compare}>
                <thead>
                    <tr><td /><th scope="col" className="trip-detail-label">Départ</th><th scope="col" className="trip-detail-label">Retour</th></tr>
                </thead>
                <tbody>
                    {rows.map(([label, out, back]) => <tr key={label}><th scope="row">{label}</th><td>{out}</td><td>{back}</td></tr>)}
                    {trip.dsaChecked !== null && (
                        <tr><th scope="row">DSA vérifié</th><td>{trip.dsaChecked ? 'Oui' : 'Non'}</td><td>—</td></tr>
                    )}
                </tbody>
            </table>

            {(trip.incidents.length > 0 || trip.incidentText) && (
                <Section title="Incidents">
                    {trip.incidents.map(incident => <LinkedIncident key={incident.id} incident={incident} />)}
                    {trip.incidentText && <div className={styles.incidentBox}><strong>Saisi au retour :</strong> {trip.incidentText}</div>}
                </Section>
            )}

            <ChecklistSection trip={trip} />

            {trip.mechanicalCheck && (
                <Section title="Vérification mécanique">
                    <MechanicalCheckDetails check={trip.mechanicalCheck} />
                </Section>
            )}

            {trip.desinfection && (
                <Section title="Désinfection">
                    <p>{[
                        trip.desinfection.type ? desinfLabel(trip.desinfection.type) : 'Effectuée',
                        trip.desinfection.lot && `lot ${trip.desinfection.lot}`,
                        trip.desinfection.responsable && `par ${trip.desinfection.responsable}`,
                    ].filter(Boolean).join(' · ')}</p>
                </Section>
            )}

            {(trip.out.comments || trip.in.comments) && (
                <Section title="Commentaires">
                    {trip.out.comments && <p className={styles.comment}>Départ : {trip.out.comments}</p>}
                    {trip.in.comments && <p className={styles.comment}>Retour : {trip.in.comments}</p>}
                </Section>
            )}

            {(trip.photosRef || trip.parkingPhoto || trip.out.withoutPhoto || trip.in.withoutPhoto) && (
                <Section title="Photos">
                    {trip.out.withoutPhoto && <p><CameraOff className="icone-texte" aria-hidden="true" />Départ sans photo</p>}
                    {trip.in.withoutPhoto && <p><CameraOff className="icone-texte" aria-hidden="true" />Retour sans photo</p>}
                    {trip.photosRef && (
                        <button type="button" className={`btn btn-secondary btn-sm ${styles.action}`} onClick={() => setShowPhotos(true)}><Camera size={16} aria-hidden="true" />Voir les photos</button>
                    )}
                    {trip.parkingPhoto && (
                        // eslint-disable-next-line @next/next/no-img-element -- ancienne photo en data URL, non optimisable par next/image
                        <img src={trip.parkingPhoto} alt="Stationnement au retour" className={styles.parkingPhoto} />
                    )}
                </Section>
            )}

            {showPhotos && trip.photosRef && <PhotoViewer driveFolderId={trip.photosRef} onClose={() => setShowPhotos(false)} />}
        </>
    );
}

function ChecklistSection({ trip }: { trip: LogbookTripDetail }) {
    const points = [
        ...(trip.out.checklist ?? []).map(p => ({ ...p, side: 'Départ' })),
        ...(trip.in.checklist ?? []).map(p => ({ ...p, side: 'Retour' })),
    ];
    const missing = points.filter(p => !p.checked);
    const ordered = [...missing, ...points.filter(p => p.checked)];
    return (
        <Section title={missing.length > 0 ? `Checklist · ${plural(missing.length, 'point non coché', 'points non cochés')}` : 'Checklist'}>
            {ordered.length === 0 ? <p>Pas de checklist enregistrée</p> : (
                <ul className={styles.checklist}>
                    {ordered.map(p => (
                        <li key={`${p.side}-${p.id}`} className={p.checked ? undefined : styles.problem}>
                            {p.checked ? <Check className="icone-texte" aria-hidden="true" /> : <X className="icone-texte" aria-hidden="true" />}
                            {p.side} : {p.label}
                            <span className={styles.srOnly}>{p.checked ? ' (coché)' : ' (non coché)'}</span>
                        </li>
                    ))}
                </ul>
            )}
        </Section>
    );
}
