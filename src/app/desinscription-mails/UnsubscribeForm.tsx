'use client';

import { useState } from 'react';
import { CircleCheck, TriangleAlert } from 'lucide-react';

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
            <div role="status" className="alerte succes">
                <CircleCheck size={18} aria-hidden="true" />
                <div>
                    <p style={{ marginBottom: 8, fontWeight: 600 }}>
                        {scope === 'all'
                            ? 'C’est fait : vous ne recevrez plus aucun mail de Martine.'
                            : `C’est fait : vous ne recevrez plus les mails « ${categoryLabel} ».`}
                    </p>
                    <p>
                        Vos notifications restent visibles dans l’appli. Pour recevoir de nouveau ces mails, ouvrez la
                        cloche dans Martine, puis « Réglages des mails ».
                    </p>
                </div>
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
                            style={{ width: 18, height: 18, flex: 'none', accentColor: 'var(--encre)' }}
                        />
                        {label}
                    </label>
                ))}
            </fieldset>
            {error && (
                <div role="alert" className="alerte danger" style={{ marginBottom: 16 }}>
                    <TriangleAlert size={18} aria-hidden="true" />
                    <span>{error}</span>
                </div>
            )}
            <button type="submit" className="btn btn-primary" disabled={status === 'sending'}>
                {status === 'sending' ? 'Enregistrement…' : 'Confirmer'}
            </button>
        </form>
    );
}
