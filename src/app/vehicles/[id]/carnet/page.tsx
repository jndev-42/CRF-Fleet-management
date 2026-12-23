'use client';

import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Skeleton } from '@/components/ui/Skeleton';
import Logbook from './Logbook';

function LogbookSkeleton() {
    return (
        <div aria-busy="true" aria-label="Chargement du carnet de bord" style={{ display: 'grid', gap: 12, padding: '24px 0' }}>
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} variant="rounded" height={52} />)}
        </div>
    );
}

function LogbookPageContent() {
    const { id } = useParams<{ id: string }>();
    const { status } = useSession();
    const router = useRouter();

    useEffect(() => {
        if (status === 'unauthenticated') router.push(`/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`);
    }, [status, router]);

    if (status === 'unauthenticated') return null;
    if (status === 'loading') return <LogbookSkeleton />;
    return <Logbook vehicleRef={id} skeleton={<LogbookSkeleton />} notFound={(
        <div className="empty-state">
            <div className="empty-state-title">Véhicule non trouvé</div>
            <Link href="/vehicles" className="btn btn-primary" style={{ marginTop: 16 }}>Retour aux véhicules</Link>
        </div>
    )} />;
}

/** Carnet de bord d'un véhicule : tout ce qui lui est arrivé, en lecture seule. */
export default function LogbookPage() {
    return (
        <Suspense fallback={<LogbookSkeleton />}>
            <LogbookPageContent />
        </Suspense>
    );
}
