import type { ReactNode } from 'react';
import { CircleCheck, CircleX, Smartphone, type LucideIcon } from 'lucide-react';
import styles from './qr.module.css';

/**
 * Cadre commun des pages ouvertes par QR code, pensées pour le téléphone.
 * Le logo est déjà dans l'en-tête de l'appli : seul l'intitulé est rappelé ici.
 */
export function QrScreen({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
    return (
        <div className={styles.page}>
            <p className={styles.label}>{label}</p>
            <div className={`${styles.container}${wide ? ` ${styles.wide}` : ''}`}>{children}</div>
        </div>
    );
}

export function QrLoading() {
    return (
        <div role="status" aria-live="polite" className={styles.loading}>
            <div className="loading-spinner" aria-hidden="true" />
            Chargement...
        </div>
    );
}

export function QrAccessError({ message }: { message: string }) {
    return (
        <div role="alert" className={`${styles.outcome} ${styles.outcomeError}`}>
            <CircleX size={32} aria-hidden="true" />
            <h1 className={styles.outcomeTitle}>Accès impossible</h1>
            <p className={styles.outcomeText}>{message}</p>
        </div>
    );
}

/** Fin d'un parcours : ce qui a été fait, puis la suite possible. */
export function QrDone({ icon: Icon = CircleCheck, title, children }: {
    icon?: LucideIcon;
    title: string;
    children: ReactNode;
}) {
    return (
        <div className={styles.outcome}>
            <Icon size={32} aria-hidden="true" />
            <h1 className={styles.outcomeTitle}>{title}</h1>
            {children}
        </div>
    );
}

/** Rappel du périmètre fermé de la page. */
export function QrScopeNotice({ children }: { children: ReactNode }) {
    return (
        <div className={`alerte info ${styles.notice}`}>
            <Smartphone size={18} aria-hidden="true" />
            <span>{children}</span>
        </div>
    );
}
