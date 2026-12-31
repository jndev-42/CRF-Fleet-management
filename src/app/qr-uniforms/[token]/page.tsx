'use client';

import { useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { TriangleAlert } from 'lucide-react';
import UniformCatalog from '@/components/uniforms/UniformCatalog';
import UniformMyLoansCard from '@/components/uniforms/UniformMyLoansCard';
import LaundryList from '@/components/uniforms/LaundryList';
import { useUniformCatalog } from '@/components/uniforms/useUniformCatalog';
import { QrLoading, QrScopeNotice, QrScreen } from '../../qr/QrScreen';
import styles from './page.module.css';

/**
 * Page du QR « Uniformes » d'une UL — mobile d'abord, ouverte à tout compte
 * connecté non INACTIF, sans filtre de rôle ni d'UL.
 *
 * Périmètre fermé : emprunter dans le catalogue de l'UL du token et marquer
 * lavées ses pièces sales. Le rendu se fait depuis la card « Mes pièces empruntées », au nom de
 * l'emprunteur.
 */
export default function QRUniformsPage() {
    const params = useParams();
    const token = params.token as string;
    const router = useRouter();

    // `encodeURIComponent` : `useParams()` rend le segment DÉCODÉ. Un token
    // forgé (`..%2F..%2F…`) deviendrait sinon une requête same-origin vers un
    // endpoint arbitraire, cookie de session compris (cf. `qr-stock`).
    const base = `/api/qr-uniforms/${encodeURIComponent(token)}`;

    const onUnauthorized = useCallback(() => {
        router.push(`/login?callbackUrl=${encodeURIComponent(`/qr-uniforms/${token}`)}`);
    }, [router, token]);
    const markUrl = useCallback((loanId: string) => `${base}/laundry/${encodeURIComponent(loanId)}`, [base]);

    const { data, loading, error, refresh } = useUniformCatalog(`${base}/catalog`, onUnauthorized);

    return (
        <QrScreen label="Uniformes — Accès QR Code">
            {loading && <QrLoading />}
            {error && (
                <div className="alerte danger" role="alert">
                    <TriangleAlert size={18} aria-hidden="true" />
                    <div>{error}</div>
                </div>
            )}

            {!loading && data?.ul && (
                <div className={styles.content}>
                    <h1 className="page-title">{`UL ${data.ul.name}`}</h1>
                    <QrScopeNotice>
                        Accès via QR Code — l&apos;emprunt est enregistré à votre nom. Rendez les pièces
                        depuis « Mes pièces empruntées » ci-dessous.
                    </QrScopeNotice>

                    <UniformMyLoansCard />

                    <section className={styles.section}>
                        <h2 className="section-title">Emprunter</h2>
                        <UniformCatalog items={data.items} submitUrl={`${base}/loans`} onSubmitted={refresh} />
                    </section>

                    <section className={styles.section}>
                        <h2 className="section-title">À laver</h2>
                        <LaundryList listUrl={`${base}/laundry`} markUrl={markUrl} />
                    </section>
                </div>
            )}
        </QrScreen>
    );
}
