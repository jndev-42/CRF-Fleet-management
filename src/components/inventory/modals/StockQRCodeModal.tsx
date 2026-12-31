'use client';

import { useState, useEffect } from 'react';
import { Check, Copy, Download, Hourglass, RefreshCw, TriangleAlert, X } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { canAccessAdminPanel, canManageInventory } from '@/lib/roles';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import styles from '@/components/missions/QRPoster.module.css';

interface StockQRCodeModalProps {
    onClose: () => void;
    stockName: string;
    /** Identifiant du stock — sert à obtenir ou créer le token. */
    stockId: string;
    /** Rôles de l'utilisateur — pilotent la visibilité du bouton « Régénérer ». */
    userRoles: string[];
}

/**
 * QR Code d'un stock d'inventaire, à imprimer et coller sur l'armoire.
 *
 * Adapté de `src/components/vehicle/modals/QRCodeModal.tsx`, avec deux écarts
 * délibérés :
 *  - l'id du canvas est `qr-stock-code-canvas`, DISTINCT de `qr-code-canvas` :
 *    `downloadQRCode` fait un `getElementById` global, et deux modales partageant
 *    le même id téléchargeraient le QR de l'autre ;
 *  - les erreurs de régénération s'affichent dans un encart inline au lieu d'un
 *    `alert()`.
 */
export default function StockQRCodeModal({ onClose, stockName, stockId, userRoles }: StockQRCodeModalProps) {
    useEscapeKey(onClose);
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [regenerating, setRegenerating] = useState(false);
    const [copied, setCopied] = useState(false);

    const qrUrl = token
        ? `${typeof window !== 'undefined' ? window.location.origin : ''}/qr-stock/${token}`
        : '';

    async function fetchToken() {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch(`/api/inventory/stocks/${stockId}/qr-token`, { method: 'POST' });
            const data = await res.json();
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
            'Régénérer le QR Code ?\n\nL\'ancien QR Code déjà imprimé et collé sur l\'armoire sera immédiatement invalidé.\n\nConfirmer ?'
        )) return;
        setRegenerating(true);
        setError(null);
        try {
            const res = await fetch(`/api/inventory/stocks/${stockId}/qr-token`, { method: 'DELETE' });
            const data = await res.json();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchToken est redéfinie à chaque rendu ; seul stockId doit déclencher un refetch
    }, [stockId]);

    const downloadQRCode = () => {
        const originalCanvas = document.getElementById('qr-stock-code-canvas') as HTMLCanvasElement;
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
        ctx.fillText(stockName, canvas.width / 2, canvas.height - padding / 2 - 10);

        const pngFile = canvas.toDataURL('image/png');
        const downloadLink = document.createElement('a');
        downloadLink.download = `qrcode_stock_${stockName.replace(/\s+/g, '_')}.png`;
        downloadLink.href = pngFile;
        downloadLink.click();
    };

    return (
        <div className={`modal-overlay ${styles.overlay}`} onClick={onClose}>
            <div
                className={`modal-content ${styles.dialog}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby="stock-qr-title"
                onClick={e => e.stopPropagation()}
            >
                <div className={styles.head}>
                    <h3 id="stock-qr-title" className="modal-title">{`QR Code — ${stockName}`}</h3>
                    <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer la fenêtre">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <p className={styles.intro}>
                    Ce QR Code permet à n&apos;importe quel utilisateur Croix-Rouge connecté de déclarer
                    des entrées et des sorties sur <strong>{stockName}</strong>, sans restriction d&apos;UL
                    ni de rôle. Chaque mouvement est enregistré à son nom.
                    <br />
                    Imprimez-le et collez-le sur l&apos;armoire.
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
                                id="qr-stock-code-canvas"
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

                    {(canAccessAdminPanel(userRoles) || canManageInventory(userRoles)) && (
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
