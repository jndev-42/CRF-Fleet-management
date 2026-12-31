import styles from './ThemePreview.module.css';

/** Ce qu'un thème change, et rien d'autre : fond de page, marqueur, filet et guirlande, décor des marges. */
export default function ThemePreview({ themeKey }: { themeKey: string }) {
    return (
        <div className={`${styles.apercu} ${styles[themeKey] ?? ''}`} aria-hidden="true" data-theme-preview={themeKey}>
            <div className={styles.entete}>Martine</div>
            <div className={`${styles.scene} ${styles.gauche}`} />
            <div className={`${styles.scene} ${styles.droite}`} />
            <div className={styles.contenu}>
                <div className={styles.titre}>Véhicules</div>
                <div className={styles.carte}>
                    <div className={styles.intertitre}>Disponibles</div>
                    <div className={styles.trait} />
                </div>
            </div>
        </div>
    );
}
