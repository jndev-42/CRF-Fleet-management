import styles from './modals.module.css';

interface PollutionTrackingFieldProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
}

/** Case « Suivi du contrôle pollution » des modales Ajouter / Éditer un véhicule. */
export default function PollutionTrackingField({ checked, onChange }: PollutionTrackingFieldProps) {
    return (
        <div className="form-group">
            <label className={styles.case}>
                <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => onChange(e.target.checked)}
                />
                <div>
                    <span className={styles.caseTitre}>Suivi du contrôle pollution</span>
                    <div className={styles.caseAide}>L&apos;échéance apparaît sur la carte Entretien et dans Suivi technique › Contrôles.</div>
                </div>
            </label>
        </div>
    );
}
