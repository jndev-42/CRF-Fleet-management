'use client';

import { useState, useEffect } from 'react';
import { Check, Copy, Download, Hourglass, RefreshCw, TriangleAlert, X } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import styles from '@/components/missions/QRPoster.module.css';

interface UniformQRCodeModalProps {
    onClose: () => void;
    /** Libellé affiché — déjà préfixé « Unité Locale » par l'appelant. */
    ulName: string;
    /**
     * Identifiant de l'UL active. L'API ne le reçoit pas (elle ne sert que le
     * token de l'UL de session) : il ne sert qu'à relancer la lecture quand
     * l'utilisateur change d'UL dans la Navbar.
     */
    ulId: string;
    /** Droit de régénérer le token, calculé par l'appelant (typiquement `canAccessAdminPanel` ou `canManageUniforms`). */
    canRegenerate: boolean;
}

/**
 * QR Code « Uniformes » d'une Unité Locale, à imprimer et afficher au vestiaire.
 * Ouvert depuis l'onglet Gestion de `/uniforms`.
 *
 * Adapté de `src/components/missions/ULQRCodeModal.tsx` — mais un token
 * DISTINCT (`UniteLocale.uniformQrToken`) : ce QR n'ouvre pas le rapport de
 * mission, et inversement. Deux écarts délibérés avec le modèle véhicule :
 *  - l'id du canvas est `qr-uniforms-code-canvas`, DISTINCT de `qr-code-canvas` :
 *    `downloadQRCode` fait un `getElementById` global, et deux modales partageant
 *    le même id téléchargeraient le QR de l'autre ;
 *  - la visibilité du bouton « Régénérer » vient de la prop `canRegenerate`,
 *    calculée par l'appelant, plutôt que d'être déduite des rôles ici.
 */
export default function UniformQRCodeModal({ onClose, ulName, ulId, canRegenerate }: UniformQRCodeModalProps) {
    useEscapeKey(onClose);
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [regenerating, setRegenerating] = useState(false);
    const [copied, setCopied] = useState(false);

    const qrUrl = token
        ? `${typeof window !== 'undefined' ? window.location.origin : ''}/qr-uniforms/${token}`
        : '';

    async function fetchToken() {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch('/api/uniforms/qr-token', { method: 'POST' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Erreur serveur');
            setToken(data.token);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Impossible de générer le QR Code');
        } finally {
            setLoading(false);
        }
    }

    async function handleRegenerate() {
        if (!confirm(
            'Régénérer le QR Code ?\n\nL\'ancien QR Code déjà imprimé et affiché au vestiaire sera immédiatement invalidé.\n\nConfirmer ?'
        )) return;
        setRegenerating(true);
        setError(null);
        try {
            const res = await fetch('/api/uniforms/qr-token', { method: 'DELETE' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Erreur serveur');
            setToken(data.token);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Erreur lors de la régénération');
        } finally {
            setRegenerating(false);
        }
    }

    useEffect(() => {
        fetchToken();
    // Seul un changement d'UL active doit relancer la lecture du token.
    }, [ulId]);

    const downloadQRCode = () => {
        const originalCanvas = document.getElementById('qr-uniforms-code-canvas') as HTMLCanvasElement;
        if (!originalCanvas) return;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const padding = 24;
        const textHeight = 36;

        canvas.width = originalCanvas.width + padding * 2;
        canvas.height = originalCanvas.height + padding * 2 + textHeight;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.drawImage(originalCanvas, padding, padding);

        ctx.fillStyle = '#000000';
        ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ulName, canvas.width / 2, canvas.height - padding / 2 - 10);

        const pngFile = canvas.toDataURL('image/png');
        const downloadLink = document.createElement('a');
        downloadLink.download = `qrcode_uniformes_${ulName.replace(/\s+/g, '_')}.png`;
        downloadLink.href = pngFile;
        downloadLink.click();
    };

    return (
        <div className={`modal-overlay ${styles.overlay}`} onClick={onClose}>
            <div
                className={`modal-content ${styles.dialog}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby="uniforms-qr-title"
                onClick={e => e.stopPropagation()}
            >
                <div className={styles.head}>
                    <h3 id="uniforms-qr-title" className="modal-title">{`QR Code — ${ulName}`}</h3>
                    <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer la fenêtre">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <p className={styles.intro}>
                    Ce QR Code permet à n&apos;importe quel utilisateur Croix-Rouge connecté d&apos;emprunter
                    les uniformes de <strong>{ulName}</strong> et de marquer lavées les pièces rendues sales,
                    sans restriction d&apos;UL ni de rôle. Chaque emprunt est enregistré à son nom.
                    <br />
                    Imprimez-le et affichez-le au vestiaire.
                </p>

                {loading && (
                    <div className={styles.loading} role="status">
                        <Hourglass size={16} aria-hidden="true" />
                        <span>Génération du QR Code...</span>
                    </div>
                )}

                {error && (
                    <div className={`alerte danger ${styles.error}`} role="alert">
                        <TriangleAlert size={18} aria-hidden="true" />
                        <div>
                            <p>{error}</p>
                            <button type="button" className={styles.retry} onClick={fetchToken}>Réessayer</button>
                        </div>
                    </div>
                )}

                {!loading && token && (
                    <>
                        <div className={styles.frame}>
                            <QRCodeCanvas
                                id="qr-uniforms-code-canvas"
                                value={qrUrl}
                                size={200}
                                bgColor="#ffffff"
                                fgColor="#000000"
                                level="H"
                                includeMargin={false}
                                imageSettings={{
                                    // Proportions du logo officiel (1806 × 390) : la surface masquée reste
                                    // inférieure à celle que la correction d'erreur « H » récupère.
                                    src: '/logo-croix-rouge-francaise.png',
                                    width: 88,
                                    height: 19,
                                    excavate: true,
                                }}
                            />
                        </div>

                        <div className={styles.url}>{qrUrl}</div>
                    </>
                )}

                <div className={styles.actions}>
                    {!loading && token && (
                        <button
                            className={`btn ${copied ? 'btn-success' : 'btn-secondary'}`}
                            onClick={() => {
                                navigator.clipboard.writeText(qrUrl).then(() => {
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 2500);
                                });
                            }}
                            disabled={!token}
                        >
                            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                            {copied ? 'Lien copié !' : 'Copier le lien du QR Code'}
                        </button>
                    )}
                    <div className={styles.actionsRow}>
                        <button className="btn btn-primary" onClick={downloadQRCode} disabled={loading || !token}>
                            <Download size={16} aria-hidden="true" />
                            Télécharger
                        </button>
                        <button className="btn btn-secondary" onClick={onClose}>Fermer</button>
                    </div>

                    {canRegenerate && (
                        <button
                            className="btn"
                            onClick={handleRegenerate}
                            disabled={loading || regenerating}
                            title="Invalide l'ancien QR Code et génère un nouveau lien"
                        >
                            {regenerating ? <Hourglass size={16} aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}
                            {regenerating ? 'Régénération...' : 'Régénérer le QR Code'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
