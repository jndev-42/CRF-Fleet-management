interface PollutionTrackingFieldProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
}

/** Case « Suivi du contrôle pollution » des modales Ajouter / Éditer un véhicule. */
export default function PollutionTrackingField({ checked, onChange }: PollutionTrackingFieldProps) {
    return (
        <div className="form-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '10px 14px', background: 'var(--bg-card)', borderRadius: 'var(--radius-sm)', border: `1px solid ${checked ? 'rgba(16, 185, 129, 0.4)' : 'var(--border-primary)'}` }}>
                <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => onChange(e.target.checked)}
                    style={{ width: 18, height: 18, accentColor: 'var(--status-available)' }}
                />
                <div>
                    <span style={{ fontSize: 14, fontWeight: 500 }}>Suivi du contrôle pollution</span>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>L&apos;échéance apparaît sur la carte Entretien et dans Suivi technique › Contrôles.</div>
                </div>
            </label>
        </div>
    );
}
