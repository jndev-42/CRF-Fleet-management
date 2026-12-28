import styles from './carnet.module.css';

/** Erreur de chargement avec « Réessayer ». */
export default function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
    return (
        <div role="alert" className={styles.error}>
            <span>{message}</span>
            <button type="button" className={`btn btn-secondary ${styles.action}`} onClick={onRetry}>Réessayer</button>
        </div>
    );
}
