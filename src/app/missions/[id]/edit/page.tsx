'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Info, Lock } from 'lucide-react';
import MissionWizard from '@/components/missions/MissionWizard';
import { reportToWizardState, type MissionReportForEdit } from '@/lib/missions/edit-form';
import styles from './edit.module.css';

interface ReportForEditPage extends MissionReportForEdit {
    id: string;
    ulName: string | null;
    can_edit: boolean;
    vehicle_name: string | null;
    vehicle_type?: string | null;
    driver_name: string | null;
    driver_email: string | null;
    vehicles?: Array<{ id: string; name: string; type: string | null }>;
    drivers?: Array<{ id: string; name: string | null; email: string | null }>;
    signed_report_drive_id: string | null;
}

/** Échec du chargement : refus (403 ou pas de droit), introuvable (404), autre erreur. */
type LoadError = 'forbidden' | 'not_found' | 'error';

const LOAD_ERRORS: Record<LoadError, { title: string; message: string }> = {
    forbidden: { title: 'Modification impossible', message: 'Vous n\'avez pas le droit de modifier ce compte rendu.' },
    not_found: { title: 'Compte rendu introuvable', message: 'Ce compte rendu n\'existe pas ou a été supprimé.' },
    error: { title: 'Chargement impossible', message: 'Le compte rendu n\'a pas pu être chargé. Réessayez dans un instant.' },
};

/** /missions/[id]/edit — modification d'un compte rendu déjà envoyé (wizard en mode édition). */
export default function EditMissionPage() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const pathname = usePathname();
    const params = useParams<{ id: string }>();

    const [report, setReport] = useState<ReportForEditPage | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<LoadError | null>(null);

    useEffect(() => {
        if (status === 'unauthenticated') router.push('/login');
    }, [status, router]);

    useEffect(() => {
        if (status === 'authenticated') fetchReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- params.id est stable pour la page
    }, [status]);

    async function fetchReport() {
        // Redirection vers la connexion : reste sur « Chargement… » plutôt que d'afficher une erreur.
        let redirecting = false;
        try {
            const res = await fetch(`/api/missions/${params.id}`);
            if (res.status === 401) {
                redirecting = true;
                router.push(`/login?callbackUrl=${encodeURIComponent(pathname)}`);
                return;
            }
            if (!res.ok) {
                setLoadError(res.status === 403 ? 'forbidden' : res.status === 404 ? 'not_found' : 'error');
                return;
            }
            const data: ReportForEditPage = await res.json();
            if (!data.can_edit) setLoadError('forbidden');
            else setReport(data);
        } catch (e) {
            console.error('Erreur chargement compte rendu', e);
            setLoadError('error');
        } finally {
            if (!redirecting) setLoading(false);
        }
    }

    if (status === 'unauthenticated') return null;
    if (status === 'loading' || loading) return <div className="loading-container">Chargement...</div>;

    if (loadError || !report) {
        const { title, message } = LOAD_ERRORS[loadError ?? 'error'];
        return (
            <main id="main-content" className="page-container">
                <div className="page-header">
                    <h1 className="page-title">{title}</h1>
                </div>
                <div className="alerte neutre" role="alert">
                    <Lock size={18} aria-hidden="true" />
                    <p>{message}</p>
                </div>
                <Link href={loadError === 'not_found' ? '/missions' : `/missions/${params.id}`} className="back-link">
                    <ArrowLeft size={18} aria-hidden="true" />
                    {loadError === 'not_found' ? 'Retour aux comptes rendus' : 'Retour au compte rendu'}
                </Link>
            </main>
        );
    }

    const initial = reportToWizardState(report);
    const storedVehicles = report.vehicles && report.vehicles.length > 0
        ? report.vehicles.map(v => ({ id: v.id, name: v.name, type: v.type }))
        : (report.vehicle_id ? [{ id: report.vehicle_id, name: report.vehicle_name ?? report.vehicle_id, type: report.vehicle_type ?? null }] : []);
    const storedDrivers = report.drivers && report.drivers.length > 0
        ? report.drivers.map(d => ({ id: d.id, name: d.name ?? d.email ?? d.id }))
        : (report.driver_id ? [{ id: report.driver_id, name: report.driver_name ?? report.driver_email ?? report.driver_id }] : []);

    return (
        <main id="main-content" className="page-container">
            <div className="page-header">
                <h1 className="page-title">Modifier le compte rendu</h1>
            </div>
            <div className={`alerte info ${styles.intro}`}>
                <Info size={18} aria-hidden="true" />
                <p>
                    Le rattachement, les photos et le rapport signé (PDF compris) ne sont pas modifiables.
                    Chaque enregistrement est conservé dans l&apos;historique des modifications.
                </p>
            </div>

            <MissionWizard
                currentUserId={session?.user?.id}
                currentUserName={session?.user?.name ?? undefined}
                currentUserUlName={report.ulName ?? undefined}
                edit={{
                    reportId: report.id,
                    ...initial,
                    storedVehicles,
                    storedDrivers,
                }}
                onSuccess={id => router.push(`/missions/${id}`)}
            />
        </main>
    );
}
