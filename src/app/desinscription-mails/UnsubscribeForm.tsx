'use client';

import { useState } from 'react';

type Scope = 'category' | 'all';

/** Confirmation de la désinscription : rien n'est envoyé avant le bouton « Confirmer ». */
export default function UnsubscribeForm({ token, categoryLabel }: { token: string; categoryLabel: string }) {
    const [scope, setScope] = useState<Scope>('category');
    const [status, setStatus] = useState<'idle' | 'sending' | 'done'>('idle');
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        setStatus('sending');
        setError(null);
        try {
            const res = await fetch('/api/mail-unsubscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, scope }),
            });
            if (res.ok) {
                setStatus('done');
                return;
            }
            setError(res.status === 400
                ? 'Ce lien n’est pas valable. Réglez vos mails dans Martine, depuis la cloche.'
                : 'La demande n’a pas été enregistrée. Réessayez dans un moment.');
        } catch {
            setError('Connexion impossible. Vérifiez votre réseau, puis réessayez.');
        }
        setStatus('idle');
    };

    if (status === 'done') {
        return (
            <div role="status" style={{ lineHeight: 1.6 }}>
                <p style={{ margin: '0 0 12px', fontWeight: 600 }}>
                    {scope === 'all'
                        ? 'C’est fait : vous ne recevrez plus aucun mail de Martine.'
                        : `C’est fait : vous ne recevrez plus les mails « ${categoryLabel} ».`}
                </p>
                <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                    Vos notifications restent visibles dans l’appli. Pour recevoir de nouveau ces mails, ouvrez la
                    cloche dans Martine, puis « Réglages des mails ».
                </p>
            </div>
        );
    }

    const choices: { value: Scope; label: string }[] = [
        { value: 'category', label: `Seulement les mails « ${categoryLabel} »` },
        { value: 'all', label: 'Tous les mails de Martine' },
    ];

    return (
        <form onSubmit={handleSubmit}>
            <fieldset disabled={status === 'sending'} style={{ border: 'none', padding: 0, margin: '0 0 20px' }}>
                <legend style={{ padding: 0, marginBottom: 8, fontWeight: 600 }}>Que voulez-vous arrêter ?</legend>
                {choices.map(({ value, label }) => (
                    <label key={value} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, cursor: 'pointer' }}>
                        <input
                            type="radio"
                            name="scope"
                            value={value}
                            checked={scope === value}
                            onChange={() => setScope(value)}
                            style={{ width: 18, height: 18, flex: 'none', accentColor: 'var(--crf-red)' }}
                        />
                        {label}
                    </label>
                ))}
            </fieldset>
            {error && <p role="alert" style={{ margin: '0 0 12px', color: 'var(--text-accent)' }}>{error}</p>}
            <button type="submit" className="btn btn-primary" disabled={status === 'sending'} style={{ minHeight: 44 }}>
                {status === 'sending' ? 'Enregistrement…' : 'Confirmer'}
            </button>
        </form>
    );
}
