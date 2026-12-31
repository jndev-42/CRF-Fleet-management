'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { TriangleAlert } from 'lucide-react';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <div className="empty-state">
            <div className="empty-state-icon"><TriangleAlert size={32} aria-hidden="true" /></div>
            <h1 className="empty-state-title">Une erreur est survenue</h1>
            <p style={{ maxWidth: 480, margin: '0 auto' }}>
                Quelque chose s&apos;est mal passé. Vous pouvez réessayer ou revenir au tableau de bord.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 16 }}>
                <button className="btn btn-primary" onClick={() => reset()}>
                    Réessayer
                </button>
                <Link href="/" className="btn btn-secondary">
                    Retour au dashboard
                </Link>
            </div>
        </div>
    );
}
