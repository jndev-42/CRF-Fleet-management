import type { ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import styles from './fleetTracking.module.css';

/** Message d'erreur du suivi technique, annoncé aux lecteurs d'écran. */
export default function ErrorAlert({ children }: { children: ReactNode }) {
    return (
        <div role="alert" className={`alerte danger ${styles.errorAlert}`}>
            <TriangleAlert size={18} aria-hidden="true" />
            <span>{children}</span>
        </div>
    );
}
