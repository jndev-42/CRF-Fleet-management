'use client';

import { useState } from 'react';
import { CircleCheck, Send, TriangleAlert } from 'lucide-react';
import styles from './MailCounts.module.css';

interface TestMailResponse {
    address?: string;
    /** Mode démo : rien n'est parti. */
    simulated?: boolean;
    error?: string;
}

interface TestMailButtonProps {
    /** Appelé quand le serveur a répondu : le compteur a pu changer. */
    onDone: () => void;
}

/** Envoie un mail de test à la personne connectée et affiche la réponse de Gmail. */
export default function TestMailButton({ onDone }: TestMailButtonProps) {
    const [sending, setSending] = useState(false);
    const [outcome, setOutcome] = useState<{ tone: 'succes' | 'danger' | 'info'; message: string } | null>(null);

    const handleClick = async () => {
        setSending(true);
        setOutcome(null);
        try {
            const res = await fetch('/api/audit-logs/test-mail', { method: 'POST' });
            const data = (await res.json().catch(() => null)) as TestMailResponse | null;
            if (data?.simulated) {
                setOutcome({ tone: 'info', message: 'Mode démo : aucun mail n’a été envoyé.' });
            } else if (res.ok && data?.address) {
                setOutcome({ tone: 'succes', message: `Gmail a accepté le mail pour ${data.address}. Vérifiez qu’il est bien arrivé, y compris dans les spams.` });
            } else {
                setOutcome({ tone: 'danger', message: data?.error ?? 'Le serveur n’a pas répondu correctement. Réessayez dans quelques minutes.' });
            }
            onDone();
        } catch {
            setOutcome({ tone: 'danger', message: 'Pas de réponse du serveur. Vérifiez votre connexion et réessayez.' });
        } finally {
            setSending(false);
        }
    };

    const Icon = outcome?.tone === 'succes' ? CircleCheck : TriangleAlert;

    return (
        <>
            <button type="button" className={`btn btn-secondary ${styles.testButton}`} onClick={handleClick} disabled={sending}>
                <Send size={16} aria-hidden="true" />
                {sending ? 'Envoi en cours…' : 'M’envoyer un mail de test'}
            </button>
            {outcome && (
                <div role={outcome.tone === 'danger' ? 'alert' : 'status'} className={`alerte ${outcome.tone}`}>
                    <Icon size={18} aria-hidden="true" />
                    <span>{outcome.message}</span>
                </div>
            )}
        </>
    );
}
