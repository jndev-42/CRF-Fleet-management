'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import MissionWizard from '@/components/missions/MissionWizard';

import { isAdminOrAbove } from '@/lib/roles';

export default function NewMissionPage() {
    const { data: session, status } = useSession();
    const router = useRouter();

    const roles = (session?.user?.roles || ['GUEST']) as string[];
    const canAccess = isAdminOrAbove(roles) || roles.includes('CI/RPAPS');

    const availableULs = session?.user?.availableULs ?? [];
    const currentUserUlName = availableULs.find(ul => ul.isHome)?.name
        ?? availableULs.find(ul => ul.id === session?.user?.ulId)?.name;

    useEffect(() => {
        if (status === 'unauthenticated' || (status === 'authenticated' && !canAccess)) {
            router.push('/');
        }
    }, [status, canAccess, router]);

    function handleSuccess(id: string) {
        // id vide : réponse simulée du mode démo, aucun compte rendu créé
        router.push(id ? `/missions/${id}` : '/missions');
    }

    if (status === 'loading' || !canAccess) {
        return <div className="loading-container">Chargement...</div>;
    }

    return (
        <main id="main-content" className="page-container">
            <div className="page-header">
                <h1 className="page-title">Nouveau compte rendu de mission</h1>
            </div>

            <MissionWizard
                currentUserId={session?.user?.id}
                currentUserName={session?.user?.name ?? undefined}
                currentUserUlName={currentUserUlName}
                onSuccess={handleSuccess}
            />
        </main>
    );
}
