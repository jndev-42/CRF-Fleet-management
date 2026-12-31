'use client';

import { useState } from 'react';
import { Check, Copy, KeyRound, TriangleAlert } from 'lucide-react';
import styles from './McpTokensTab.module.css';

interface McpTokenRevealProps {
    token: string;
    onDismiss: () => void;
}

/** Jeton complet, affiché une seule fois juste après sa création. */
export default function McpTokenReveal({ token, onDismiss }: McpTokenRevealProps) {
    const [copied, setCopied] = useState(false);
    const [copyFailed, setCopyFailed] = useState(false);

    async function copy() {
        try {
            await navigator.clipboard.writeText(token);
            setCopied(true);
            setCopyFailed(false);
        } catch {
            setCopied(false);
            setCopyFailed(true);
        }
    }

    return (
        <div className="alerte succes" role="status">
            <KeyRound size={18} aria-hidden="true" />
            <div className={styles.reveal}>
                <strong>Copiez ce jeton maintenant : il ne sera plus jamais affiché.</strong>
                <div className={styles.tokenRow}>
                    <code className={styles.tokenValue} aria-label="Jeton d'accès">{token}</code>
                    <button type="button" className={`btn btn-secondary ${styles.inlineButton}`} onClick={() => void copy()}>
                        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                        {copied ? 'Copié' : 'Copier'}
                    </button>
                </div>
                {copyFailed && (
                    <div className="alerte danger" role="alert">
                        <TriangleAlert size={18} aria-hidden="true" />
                        <span>Copie impossible : sélectionnez le jeton et copiez-le manuellement.</span>
                    </div>
                )}
                <button type="button" className={`btn btn-secondary ${styles.inlineButton}`} onClick={onDismiss}>J&apos;ai copié le jeton</button>
            </div>
        </div>
    );
}
