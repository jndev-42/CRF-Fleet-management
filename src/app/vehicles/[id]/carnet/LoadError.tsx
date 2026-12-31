import { TriangleAlert } from 'lucide-react';
import styles from './carnet.module.css';

/** Erreur de chargement avec « Réessayer ». */
export default function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
    return (
        <div role="alert" className={`alerte danger ${styles.error}`}>
            <TriangleAlert size={18} aria-hidden="true" />
            <span>{message}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>Réessayer</button>
        </div>
    );
}
