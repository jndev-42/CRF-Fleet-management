'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import MissionWizard from '@/components/missions/MissionWizard';
import { QrAccessError, QrDone, QrLoading, QrScreen } from '../../qr/QrScreen';
import styles from '../../qr/qr.module.css';

interface QRUnitLocale {
    id: string;
    name: string;
}

/**
 * Page de dépôt d'un compte rendu de mission par scan du QR code d'une UL.
 *
 * Hors app shell, mobile d'abord : elle est utilisée debout sur un poste, par
 * un bénévole qui n'a pas forcément accès à `/missions`. D'où la carte de
 * confirmation locale après envoi — PAS de redirection vers `/missions/[id]`,
 * dont la page est gardée par rôle et renverrait le scanneur à l'accueil.
 */
export default function QRUnitLocalePage() {
    const params = useParams();
    const token = params.token as string;
    const router = useRouter();
    const { data: session } = useSession();

    const [ul, setUl] = useState<QRUnitLocale | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);
    /** Remonte le wizard pour repartir d'un formulaire vierge (« Nouveau rapport »). */
    const [wizardKey, setWizardKey] = useState(0);

    const fetchAbortRef = useRef<AbortController | null>(null);

    const fetchUl = useCallback(async () => {
        fetchAbortRef.current?.abort();
        const controller = new AbortController();
        fetchAbortRef.current = controller;
        setLoading(true);
        try {
            // `encodeURIComponent` : `useParams()` rend le segment DÉCODÉ — un lien
            // forgé renverrait sinon une requête same-origin vers un endpoint
            // arbitraire, cookie de session compris.
            const res = await fetch(`/api/qr-ul/${encodeURIComponent(token)}`, { signal: controller.signal });
            if (res.status === 401) {
                router.push(`/login?callbackUrl=${encodeURIComponent(`/qr-ul/${token}`)}`);
                return;
            }
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                setError(data.error || 'Erreur de chargement');
                setUl(null);
                return;
            }
            setError(null);
            setUl(await res.json());
        } catch (e) {
            if (e instanceof Error && e.name === 'AbortError') return;
            setError('Erreur de connexion');
        } finally {
            if (fetchAbortRef.current === controller) setLoading(false);
        }
    }, [token, router]);

    useEffect(() => {
        fetchUl();
        return () => fetchAbortRef.current?.abort();
    }, [fetchUl]);

    return (
        <QrScreen label="Accès QR Code" wide>
            {loading && <QrLoading />}

            {!loading && error && <QrAccessError message={error} />}

            {!loading && !error && ul && done && (
                <QrDone title="Compte rendu envoyé !">
                    <p className={styles.outcomeText}>
                        Merci — votre compte rendu est bien rattaché à {ul.name}.
                    </p>
                    <button
                        className="btn btn-secondary"
                        onClick={() => { setDone(false); setWizardKey(k => k + 1); }}
                    >
                        Nouveau rapport
                    </button>
                </QrDone>
            )}

            {!loading && !error && ul && !done && (
                <div className="page-header">
                    <h1 className="page-title">Compte rendu de mission</h1>
                </div>
            )}

            {!loading && !error && ul && !done && (
                <MissionWizard
                    key={wizardKey}
                    currentUserId={session?.user?.id}
                    currentUserName={session?.user?.name ?? undefined}
                    currentUserUlName={ul.name}
                    lockedUlId={ul.id}
                    lockedUlName={ul.name}
                    submitEndpoint={`/api/qr-ul/${encodeURIComponent(token)}/mission-report`}
                    crewEndpoints={{
                        vehicles: `/api/qr-ul/${encodeURIComponent(token)}/vehicles`,
                        drivers: `/api/qr-ul/${encodeURIComponent(token)}/drivers`,
                    }}
                    onSuccess={() => setDone(true)}
                />
            )}
        </QrScreen>
    );
}
