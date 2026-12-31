import React, { useCallback, useEffect, useState } from 'react';
import { CircleX, Link2, Loader2, TriangleAlert, X } from 'lucide-react';
import type { RenaultVehicleData } from '@/lib/renault';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';

/** Charge utile de connexion renvoyée par `POST`/`PATCH /api/vehicles/[id]/connection`. */
export interface VehicleConnectionState {
    brand: string;
    vin: string;
    status: string;
    connectedAt: string;
}

/**
 * Table des marques : le rendu du formulaire est piloté par cette table, jamais par un
 * `if (brand === 'RENAULT')`. Renault est la seule marque implémentée, mais l'architecture
 * est multi-marques par conception — une marque supplémentaire s'ajoute ici, pas dans le JSX.
 */
const BRAND_FORMS: Record<string, {
    label: string;
    accountLabel: string;
    vinPlaceholder: string;
    loginLabel: string;
}> = {
    RENAULT: {
        label: 'Renault',
        accountLabel: 'Compte MyRenault',
        vinPlaceholder: 'ex: VF1AB123456789012',
        loginLabel: 'Identifiant MyRenault (e-mail)',
    },
};

interface ConnectVehicleModalProps {
    /** UUID du véhicule — `vehicle.id`, JAMAIS `params.id` qui vaut le nom du véhicule. */
    vehicleId: string;
    initialVin?: string | null;
    mode: 'connect' | 'edit';
    onClose: () => void;
    onConnected: (p: { connection: VehicleConnectionState; data: RenaultVehicleData }) => void;
}

/**
 * Connecte un véhicule au compte constructeur de son UL.
 *
 * Le mot de passe ne transite qu'une fois, à la soumission : il est chiffré côté serveur et
 * n'est jamais renvoyé. Quand l'UL possède déjà un compte, le formulaire se réduit au VIN.
 */
export default function ConnectVehicleModal({
    vehicleId,
    initialVin,
    mode,
    onClose,
    onConnected,
}: ConnectVehicleModalProps) {
    useEscapeKey(onClose);

    const [brand, setBrand] = useState('RENAULT');
    const [vin, setVin] = useState(initialVin || '');
    const [login, setLogin] = useState('');
    const [password, setPassword] = useState('');
    const [existingLogin, setExistingLogin] = useState<string | null>(null);
    const [loadingCredential, setLoadingCredential] = useState(true);
    const [useOtherAccount, setUseOtherAccount] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const form = BRAND_FORMS[brand];

    const loadCredential = useCallback(async () => {
        setLoadingCredential(true);
        try {
            const res = await fetch(`/api/brand-credentials?brand=${encodeURIComponent(brand)}`);
            if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`);
            const data = await res.json();
            setExistingLogin(data.credential?.login ?? null);
        } catch (e) {
            // Absence de compte connu : le formulaire complet reste la bonne dégradation.
            console.error('[vehicle-connection] lecture du compte de l\'UL impossible', e);
            setExistingLogin(null);
        } finally {
            setLoadingCredential(false);
        }
    }, [brand]);

    useEffect(() => {
        loadCredential();
    }, [loadCredential]);

    /** Compte de l'UL réutilisable : formulaire réduit au VIN. */
    const reuseAccount = existingLogin !== null && !useOtherAccount;

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        // Aucun retry, aucune soumission concurrente : chaque tentative coûte un login Gigya
        // sur un compte constructeur unique et verrouillable (pré-mortem P3).
        if (submitting) return;
        setSubmitting(true);
        setError(null);

        const payload: Record<string, string> = { brand, vin: vin.trim().toUpperCase() };
        if (!reuseAccount) {
            payload.login = login.trim();
            payload.password = password;
        }

        try {
            const res = await fetch(`/api/vehicles/${vehicleId}/connection`, {
                method: mode === 'edit' ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (!res.ok) {
                // Message serveur affiché tel quel, modale ouverte, saisie conservée.
                throw new Error(data.error || 'Erreur lors de la connexion du véhicule');
            }
            onConnected({ connection: data.connection, data: data.data });
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Erreur lors de la connexion du véhicule');
            setSubmitting(false);
        }
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="connect-vehicle-title"
                onClick={(e) => e.stopPropagation()}
                style={{ maxWidth: 480 }}
            >
                <div className="modal-header">
                    <h2 id="connect-vehicle-title" className="modal-title">
                        <Link2 size={18} aria-hidden="true" />
                        {mode === 'edit' ? 'Modifier la connexion' : 'Connecter le véhicule'}
                    </h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer la modale"><X size={20} aria-hidden="true" /></button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className={`modal-body ${styles.corps}`}>
                        {error && (
                            <div role="alert" className={`alerte danger ${styles.message}`}>
                                <CircleX size={18} aria-hidden="true" />
                                <span>{error}</span>
                            </div>
                        )}

                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label" htmlFor="connect-brand">Marque *</label>
                                <select
                                    id="connect-brand"
                                    className="form-select"
                                    value={brand}
                                    onChange={(e) => setBrand(e.target.value)}
                                >
                                    {Object.entries(BRAND_FORMS).map(([value, def]) => (
                                        <option key={value} value={value}>{def.label}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label" htmlFor="connect-vin">Numéro de châssis / VIN *</label>
                                <input
                                    id="connect-vin"
                                    className="form-input"
                                    placeholder={form.vinPlaceholder}
                                    value={vin}
                                    onChange={(e) => setVin(e.target.value.toUpperCase())}
                                    required
                                />
                            </div>
                        </div>

                        {loadingCredential ? (
                            <div className={styles.texteSourd}>
                                Recherche du compte de l&apos;UL…
                            </div>
                        ) : reuseAccount ? (
                            <div className={styles.encart}>
                                <div>{form.accountLabel} de l&apos;UL : <strong>{existingLogin}</strong></div>
                                <button
                                    type="button"
                                    onClick={() => setUseOtherAccount(true)}
                                    className={styles.lien}
                                >
                                    Utiliser un autre compte
                                </button>
                            </div>
                        ) : (
                            <>
                                {existingLogin !== null && (
                                    <div role="alert" className={`alerte attention ${styles.message}`}>
                                        <TriangleAlert size={18} aria-hidden="true" />
                                        <div>
                                            Ces identifiants remplaceront le {form.accountLabel.toLowerCase()} enregistré
                                            pour l&apos;UL (<strong>{existingLogin}</strong>) sur tous ses véhicules connectés.
                                        </div>
                                    </div>
                                )}
                                <div className="form-row">
                                    <div className="form-group">
                                        <label className="form-label" htmlFor="connect-login">{form.loginLabel} *</label>
                                        <input
                                            id="connect-login"
                                            type="email"
                                            className="form-input"
                                            value={login}
                                            onChange={(e) => setLogin(e.target.value)}
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="form-row">
                                    <div className="form-group">
                                        <label className="form-label" htmlFor="connect-password">Mot de passe *</label>
                                        <input
                                            id="connect-password"
                                            type="password"
                                            className="form-input"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            required
                                        />
                                    </div>
                                </div>
                            </>
                        )}
                    </div>

                    <div className="modal-footer">
                        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
                            Annuler
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={submitting || loadingCredential}>
                            {submitting
                                ? <><Loader2 size={16} className={styles.rotation} aria-hidden="true" />Connexion…</>
                                : (mode === 'edit' ? 'Enregistrer' : 'Connecter')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
