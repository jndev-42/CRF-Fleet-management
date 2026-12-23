'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useMenuSettings } from '@/lib/contexts/MenuSettingsContext';
import { canSeeFeatureMenu } from '@/lib/menuVisibility';
import { featureForPagePath } from '@/lib/ul-features';

/**
 * Garde SPA : redirige vers `/vehicles` si l'utilisateur bascule d'UL (ou si un
 * administrateur désactive le module en direct) alors qu'il se trouve sur une page
 * appartenant à une fonctionnalité désactivée ou restreinte.
 */
export default function UlFeatureRouteGuard() {
    const pathname = usePathname();
    const router = useRouter();
    const { data: session, status } = useSession();
    const { loading, getVisibility, isFeatureEnabled } = useMenuSettings();

    useEffect(() => {
        if (status !== 'authenticated' || loading) return;
        const feature = featureForPagePath(pathname ?? '');
        if (!feature) return;

        const roles = (session?.user?.roles || []) as string[];
        const allowedByUl = isFeatureEnabled ? isFeatureEnabled(feature) : true;
        const allowedByGlobal = canSeeFeatureMenu(feature, getVisibility(feature), roles);

        if (!allowedByUl || !allowedByGlobal) {
            router.replace('/vehicles');
        }
    }, [pathname, status, loading, session, getVisibility, isFeatureEnabled, router]);

    return null;
}
