'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, CalendarDays, Camera, FileText, Landmark, MapPin, Pencil, Trash2, TriangleAlert, UserRound, ZoomIn } from 'lucide-react';
import { SUPPLIES_BY_CATEGORY, MISSION_TYPE_LABELS, TEAM_DYNAMICS_LABELS } from '@/lib/mission-supplies';
import type { SupplyCategory } from '@/lib/mission-supplies';
import {
    INTERVENTION_MODE_CATEGORIES,
    INTERVENTION_NATURE_CATEGORIES,
    INTERVENTION_MODE_LABELS,
    INTERVENTION_NATURE_LABELS,
} from '@/lib/mission-interventions';
import MissionPhotosModal from '@/components/missions/MissionPhotosModal';
import MissionEditHistory, { type MissionEdit } from '@/components/missions/MissionEditHistory';
import { isAdminOrAbove } from '@/lib/roles';
import SignedReportLightbox from '@/components/missions/SignedReportLightbox';
import { mediaFileUrl } from '@/lib/imageCompression';
import { isR2Ref } from '@/lib/media/refs';
import styles from './mission-detail.module.css';
import { formatIsoDayFr } from '@/lib/utils/date';

interface SupplyEntry {
    id: string;
    item_name: string;
    quantity_used: number;
}

interface MissionDetail {
    id: string;
    submitted_by: string;
    submitted_at: string;
    submitter_name: string | null;
    submitter_email: string | null;
    mission_type: string;
    mission_name: string;
    mission_date: string;
    location: string;
    volunteers: string;
    pegass_ok: boolean;
    vehicle_id: string | null;
    vehicle_name: string | null;
    vehicle_type: string | null;
    driver_id: string | null;
    driver_name: string | null;
    driver_email: string | null;
    vehicles?: Array<{ id: string; name: string; type: string | null }>;
    drivers?: Array<{ id: string; name: string | null; email: string | null }>;
    victim_count: number;
    presence_ul: boolean | null;
    team_dynamics: string | null;
    all_found_place: boolean | null;
    member_difficulties: boolean | null;
    free_comment: string | null;
    mission_comment: string | null;
    had_acr: boolean;
    had_hemorrhage: boolean;
    had_complex_care: boolean;
    needs_followup: boolean;
    volunteer_accident: boolean;
    volunteer_accident_details: string | null;
    drive_folder_id: string | null;
    signed_report_drive_id: string | null;
    /** DPS / PAPS : PHOTO, APP ou NONE — `null` pour Réseaux et les rapports antérieurs. */
    signed_report_mode?: 'PHOTO' | 'APP' | 'NONE' | null;
    start_time?: string | null;
    end_time?: string | null;
    arrival_time?: string | null;
    departure_time?: string | null;
    mission_lead_name?: string | null;
    mission_lead_phone?: string | null;
    crf_observations?: string | null;
    organizer_observations?: string | null;
    organizer_name?: string | null;
    organizer_function?: string | null;
    /** Name of the UL the report belongs to (mr.ulId) — null if the report is attached to a DT */
    ulName: string | null;
    /** DT code the report belongs to (mr.dt_code) — null if the report is attached to a UL */
    dtCode: string | null;
    supplies: Record<string, SupplyEntry[]>;
    /** Répartition du total d'interventions — vide pour les rapports antérieurs à la fonctionnalité. */
    interventions: { mode: Record<string, number>; nature: Record<string, number> };
    /** L'utilisateur courant peut-il modifier ce rapport (règle `canEditMissionReport`). */
    can_edit?: boolean;
    /** Historique des modifications, du plus récent au plus ancien. */
    edits?: MissionEdit[];
}

const SIGNED_REPORT_MODE_LABELS: Record<'PHOTO' | 'APP' | 'NONE', string> = {
    PHOTO: 'Photo du rapport papier signé',
    APP: 'Signé dans l\u2019appli (PDF)',
    NONE: 'Aucun rapport fourni',
};

type DetailTab = 'report' | 'history';

function boolLabel(val: boolean | null): string {
    if (val === null) return '—';
    return val ? 'Oui' : 'Non';
}

/** Une des deux grilles de répartition — n'affiche que les catégories à quantité > 0. */
function InterventionCard({
    title,
    categories,
    labels,
    values,
}: {
    title: string;
    categories: readonly string[];
    labels: Record<string, string>;
    values: Record<string, number>;
}) {
    const rows = categories.filter(cat => (values[cat] ?? 0) > 0);
    if (rows.length === 0) return null;

    return (
        <div className="detail-card">
            <h3 className="detail-card-title">{title}</h3>
            <table className={styles.supplyTable}>
                <tbody>
                    {rows.map(cat => (
                        <tr key={cat}>
                            <td>{labels[cat] ?? cat}</td>
                            <td className={styles.qtyCell}>{values[cat]}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default function MissionDetailPage() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const params = useParams<{ id: string }>();

    const [report, setReport] = useState<MissionDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [deleting, setDeleting] = useState(false);
    const [photosOpen, setPhotosOpen] = useState(false);
    const [signedReportOpen, setSignedReportOpen] = useState(false);
    const [signedReportIsPdf, setSignedReportIsPdf] = useState(false);
    const [tab, setTab] = useState<DetailTab>('report');

    const roles = (session?.user?.roles || ['GUEST']) as string[];
    // Même règle que DELETE /api/missions/[id] (SUPER_ADMIN compris, INACTIF exclu).
    const canDelete = isAdminOrAbove(roles);

    useEffect(() => {
        if (status === 'unauthenticated') { router.push('/'); return; }
        if (status === 'authenticated') fetchReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- params.id is stable
    }, [status]);

    async function fetchReport() {
        try {
            const res = await fetch(`/api/missions/${params.id}`);
            if (res.status === 404 || res.status === 403) { router.push('/missions'); return; }
            if (res.ok) setReport(await res.json());
        } catch (e) {
            console.error('Erreur chargement compte rendu', e);
        } finally {
            setLoading(false);
        }
    }

    async function handleDelete() {
        if (!confirm('Supprimer définitivement ce compte rendu ?')) return;
        setDeleting(true);
        try {
            const res = await fetch(`/api/missions/${params.id}`, { method: 'DELETE' });
            if (res.ok) router.push('/missions');
            else alert('Erreur lors de la suppression.');
        } catch {
            alert('Erreur réseau.');
        } finally {
            setDeleting(false);
        }
    }

    if (status === 'loading' || loading) return <div className="loading-container">Chargement...</div>;
    if (!report) return null;

    const hasIncidents = report.had_acr || report.had_hemorrhage || report.had_complex_care;
    const edits = report.edits ?? [];
    // L'onglet n'existe que s'il y a au moins une modification.
    const showHistoryTab = edits.length > 0;
    const activeTab: DetailTab = showHistoryTab ? tab : 'report';
    const supplyCategories = Object.keys(report.supplies) as SupplyCategory[];
    // Répartition : absente des rapports créés avant la fonctionnalité — on n'affiche
    // alors que le total, sans section ni message d'erreur.
    const interventionModes = report.interventions?.mode ?? {};
    const interventionNatures = report.interventions?.nature ?? {};
    const hasInterventionBreakdown =
        report.victim_count > 0
        && (Object.keys(interventionModes).length > 0 || Object.keys(interventionNatures).length > 0);
    // Rattachement du rapport : UL réelle ou entité DT — jamais les deux.
    // Mode du rapport signé : seulement pour DPS / PAPS (un rapport repassé en Réseaux garde l'ancien mode en base).
    const isDpsOrPaps = report.mission_type === 'DPS' || report.mission_type === 'PAPS';
    const attachmentLabel = report.ulName ? `UL ${report.ulName}` : report.dtCode;
    // Référence non R2 (id Drive résiduel) : ni carte ni visionneuse.
    const signedReportUrl = mediaFileUrl(report.signed_report_drive_id);

    const vehicleLabels = report.vehicles && report.vehicles.length > 0
        ? report.vehicles.map(v => v.name)
        : (report.vehicle_name ? [report.vehicle_name] : []);
    const driverLabels = report.drivers && report.drivers.length > 0
        ? report.drivers.map(d => d.name || d.email || d.id)
        : (report.driver_name ? [report.driver_name] : []);

    return (
        <main id="main-content" className="page-container">
            <Link href="/missions" className="back-link">
                <ArrowLeft size={18} aria-hidden="true" />
                Retour
            </Link>
            <div className={`page-header ${styles.header}`}>
                <h1 className="page-title">{report.mission_name}</h1>
                <div className={styles.headerActions}>
                    {isR2Ref(report.drive_folder_id) && (
                        <button
                            className="btn btn-secondary"
                            onClick={() => setPhotosOpen(true)}
                            aria-label="Voir les photos de communication"
                        >
                            <Camera size={16} aria-hidden="true" />
                            Photos
                        </button>
                    )}
                    {report.can_edit && (
                        <Link
                            href={`/missions/${report.id}/edit`}
                            className="btn btn-secondary"
                            aria-label="Modifier ce compte rendu"
                        >
                            <Pencil size={16} aria-hidden="true" />
                            Modifier
                        </Link>
                    )}
                    {canDelete && (
                        <button
                            className="btn btn-danger"
                            onClick={handleDelete}
                            disabled={deleting}
                            aria-label="Supprimer ce compte rendu"
                        >
                            <Trash2 size={16} aria-hidden="true" />
                            {deleting ? 'Suppression...' : 'Supprimer'}
                        </button>
                    )}
                </div>
            </div>

            {/* Meta info */}
            <div className={`vehicle-facts ${styles.metaBar}`}>
                <span className="vehicle-type-badge">
                    {MISSION_TYPE_LABELS[report.mission_type] ?? report.mission_type}
                </span>
                <span>
                    <CalendarDays size={16} aria-hidden="true" />
                    <span>{formatIsoDayFr(report.mission_date)}</span>
                </span>
                <span>
                    <MapPin size={16} aria-hidden="true" />
                    <span>{report.location}</span>
                </span>
                {attachmentLabel && (
                    <span>
                        <Landmark size={16} aria-hidden="true" />
                        <span>{attachmentLabel}</span>
                    </span>
                )}
                {report.submitter_name && (
                    <span>
                        <UserRound size={16} aria-hidden="true" />
                        <span>{`Par ${report.submitter_name}`}</span>
                    </span>
                )}
            </div>

            {showHistoryTab && (
                <div className="tab-bar" role="tablist" aria-label="Sections du compte rendu">
                    <button
                        type="button"
                        role="tab"
                        id="mission-tab-report"
                        aria-controls="mission-panel-report"
                        aria-selected={activeTab === 'report'}
                        className={`tab-btn${activeTab === 'report' ? ' active' : ''}`}
                        onClick={() => setTab('report')}
                    >
                        Rapport
                    </button>
                    <button
                        type="button"
                        role="tab"
                        id="mission-tab-history"
                        aria-controls="mission-panel-history"
                        aria-selected={activeTab === 'history'}
                        className={`tab-btn${activeTab === 'history' ? ' active' : ''}`}
                        onClick={() => setTab('history')}
                    >
                        Historique des modifications ({edits.length})
                    </button>
                </div>
            )}

            {activeTab === 'history' && (
                <div role="tabpanel" id="mission-panel-history" aria-labelledby="mission-tab-history">
                    <MissionEditHistory edits={edits} />
                </div>
            )}

            {activeTab === 'report' && (
            <div
                role={showHistoryTab ? 'tabpanel' : undefined}
                id={showHistoryTab ? 'mission-panel-report' : undefined}
                aria-labelledby={showHistoryTab ? 'mission-tab-report' : undefined}
            >
            <div className={styles.grid}>
                {/* Section 1 — Infos mission */}
                <div className="detail-card">
                    <h2 className="detail-card-title">Informations mission</h2>
                    <dl className={styles.dl}>
                        <dt>Type</dt><dd>{MISSION_TYPE_LABELS[report.mission_type] ?? report.mission_type}</dd>
                        <dt>Date</dt><dd>{formatIsoDayFr(report.mission_date)}</dd>
                        <dt>Lieu</dt><dd>{report.location}</dd>
                        <dt>Nombre d&apos;intervention</dt><dd>{report.victim_count}</dd>
                        <dt>Inscriptions Pegass</dt><dd>{boolLabel(report.pegass_ok)}</dd>
                        {vehicleLabels.length > 0 && (
                            <>
                                <dt>{vehicleLabels.length > 1 ? 'Véhicules' : 'Véhicule'}</dt>
                                <dd>{vehicleLabels.join(', ')}</dd>
                            </>
                        )}
                        {driverLabels.length > 0 && (
                            <>
                                <dt>{driverLabels.length > 1 ? 'Chauffeurs' : 'Chauffeur'}</dt>
                                <dd>{driverLabels.join(', ')}</dd>
                            </>
                        )}
                        <dt>Bénévoles</dt><dd>{report.volunteers || 'Voir Pegass'}</dd>
                        {report.start_time && <><dt>Heure de début</dt><dd>{report.start_time}</dd></>}
                        {report.end_time && <><dt>Heure de fin</dt><dd>{report.end_time}</dd></>}
                        {report.arrival_time && <><dt>Arrivée sur place</dt><dd>{report.arrival_time}</dd></>}
                        {report.departure_time && <><dt>Départ des lieux</dt><dd>{report.departure_time}</dd></>}
                        {report.mission_lead_name && (
                            <><dt>Responsable de la mission</dt><dd>{report.mission_lead_name}{report.mission_lead_phone ? ` — ${report.mission_lead_phone}` : ''}</dd></>
                        )}
                        {report.organizer_name && (
                            <><dt>Organisateur</dt><dd>{report.organizer_name}{report.organizer_function ? ` (${report.organizer_function})` : ''}</dd></>
                        )}
                        {isDpsOrPaps && report.signed_report_mode && <><dt>Rapport signé</dt><dd>{SIGNED_REPORT_MODE_LABELS[report.signed_report_mode]}</dd></>}
                    </dl>
                    {isDpsOrPaps && report.signed_report_mode === 'NONE' && (
                        <div className={`alerte attention ${styles.cardNote}`}>
                            <TriangleAlert size={18} aria-hidden="true" />
                            <p>L&apos;UL est responsable de l&apos;absence de rapport de mission signé.</p>
                        </div>
                    )}
                </div>

                {/* Incidents */}
                {hasIncidents && (
                    <div className={`detail-card ${styles.incidentCard}`}>
                        <h2 className="detail-card-title">
                            <AlertCircle size={18} aria-hidden="true" />
                            Incidents critiques
                        </h2>
                        <ul className={styles.incidentList}>
                            {report.had_acr && <li>Arrêt cardio-respiratoire (ACR)</li>}
                            {report.had_hemorrhage && <li>Hémorragie grave</li>}
                            {report.had_complex_care && <li>Prise en charge complexe</li>}
                        </ul>
                        {report.needs_followup && (
                            <p className={styles.followupNote}>Suivi nécessaire signalé.</p>
                        )}
                    </div>
                )}

                {/* Accident bénévole */}
                {report.volunteer_accident && (
                    <div className={`detail-card ${styles.incidentCard}`}>
                        <h2 className="detail-card-title">
                            <AlertCircle size={18} aria-hidden="true" />
                            Accident bénévole
                        </h2>
                        <p className={styles.freeText}>{report.volunteer_accident_details || '—'}</p>
                    </div>
                )}

                {/* Rapport signé */}
                {signedReportUrl && (
                    <div
                        className={`detail-card ${styles.signedReport}`}
                        onClick={() => setSignedReportOpen(true)}
                        title="Cliquer pour agrandir"
                    >
                        <h2 className="detail-card-title">
                            Rapport signé
                            <ZoomIn size={16} aria-hidden="true" className={styles.zoomIcon} />
                        </h2>
                        {signedReportIsPdf ? (
                            <div className={styles.signedReportPdf}>
                                <FileText size={32} aria-hidden="true" />
                                <span>Document PDF — cliquer pour ouvrir</span>
                            </div>
                        ) : (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                                src={signedReportUrl}
                                alt="Rapport de mission signé"
                                onError={() => setSignedReportIsPdf(true)}
                                className={styles.signedReportImage}
                            />
                        )}
                    </div>
                )}

                {/* Dynamique équipe */}
                {report.presence_ul === true && (
                    <div className="detail-card">
                        <h2 className="detail-card-title">Dynamique d&apos;équipe</h2>
                        <dl className={styles.dl}>
                            <dt>{report.ulName ? `Présence UL ${report.ulName}` : 'Présence UL'}</dt><dd>Oui</dd>
                            {report.team_dynamics && <><dt>Dynamique</dt><dd>{TEAM_DYNAMICS_LABELS[report.team_dynamics] ?? report.team_dynamics}</dd></>}
                            <dt>Chacun a trouvé sa place</dt><dd>{boolLabel(report.all_found_place)}</dd>
                            <dt>Membres en difficulté</dt><dd>{boolLabel(report.member_difficulties)}</dd>
                            {report.free_comment && <><dt>Commentaire</dt><dd>{report.free_comment}</dd></>}
                        </dl>
                    </div>
                )}

                {/* Commentaire libre mission */}
                {report.mission_comment && (
                    <div className="detail-card">
                        <h2 className="detail-card-title">Commentaire</h2>
                        <p className={styles.freeText}>{report.mission_comment}</p>
                    </div>
                )}

                {/* Observations du rapport DPS / PAPS */}
                {report.crf_observations && (
                    <div className="detail-card">
                        <h2 className="detail-card-title">Observations Croix-Rouge</h2>
                        <p className={styles.freeText}>{report.crf_observations}</p>
                    </div>
                )}
                {report.organizer_observations && (
                    <div className="detail-card">
                        <h2 className="detail-card-title">Observations organisateur</h2>
                        <p className={styles.freeText}>{report.organizer_observations}</p>
                    </div>
                )}
            </div>

            {/* Répartition des interventions */}
            {hasInterventionBreakdown && (
                <section className={styles.suppliesSection}>
                    <h2 className="section-title">Répartition des interventions</h2>
                    <div className={styles.suppliesGrid}>
                        <InterventionCard
                            title="Par type de prise en charge"
                            categories={INTERVENTION_MODE_CATEGORIES}
                            labels={INTERVENTION_MODE_LABELS}
                            values={interventionModes}
                        />
                        <InterventionCard
                            title="Par nature de l'intervention"
                            categories={INTERVENTION_NATURE_CATEGORIES}
                            labels={INTERVENTION_NATURE_LABELS}
                            values={interventionNatures}
                        />
                    </div>
                </section>
            )}

            {/* Matériel utilisé */}
            {supplyCategories.length > 0 && (
                <section className={styles.suppliesSection}>
                    <h2 className="section-title">Matériel consommé</h2>
                    <div className={styles.suppliesGrid}>
                        {supplyCategories.map(cat => {
                            const def = SUPPLIES_BY_CATEGORY[cat];
                            const items = report.supplies[cat] ?? [];
                            return (
                                <div key={cat} className="detail-card">
                                    <h3 className="detail-card-title">{def?.label ?? cat}</h3>
                                    <table className={styles.supplyTable}>
                                        <tbody>
                                            {items.map(item => (
                                                <tr key={item.id}>
                                                    <td>{item.item_name}</td>
                                                    <td className={styles.qtyCell}>{item.quantity_used}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            </div>
            )}

            {photosOpen && isR2Ref(report.drive_folder_id) && (
                <MissionPhotosModal folderId={report.drive_folder_id} onClose={() => setPhotosOpen(false)} />
            )}
            {signedReportOpen && signedReportUrl && report.signed_report_drive_id && (
                <SignedReportLightbox driveId={report.signed_report_drive_id} onClose={() => setSignedReportOpen(false)} />
            )}
        </main>
    );
}
