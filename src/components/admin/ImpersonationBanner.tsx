'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { UserCheck } from 'lucide-react';
import styles from './ImpersonationBanner.module.css';

export default function ImpersonationBanner() {
    const { data: session, update } = useSession();
    const router = useRouter();

    if (!session?.user?.impersonatedEmail) return null;

    const handleStopImpersonation = async () => {
        try {
            await update({ impersonateEmail: null });
            router.push('/users');
            router.refresh();
        } catch (error) {
            console.error("Erreur lors de l'arrêt de l'impersonnalisation:", error);
        }
    };

    return (
        <div className={styles.bandeau}>
            <div className={styles.texte}>
                <UserCheck size={18} aria-hidden="true" />
                <span>
                    Vous êtes connecté en tant que <strong>{session.user.email}</strong> (Compte original : {session.user.originalEmail})
                </span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleStopImpersonation}>
                Retourner à mon compte
            </button>
        </div>
    );
}
