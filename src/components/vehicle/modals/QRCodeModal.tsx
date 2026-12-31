'use client';

import { useState, useEffect, useRef } from 'react';
import { Check, CircleX, Copy, Download, RefreshCw } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { canSuperviseVehicles } from '@/lib/roles';
import styles from './modals.module.css';
import LogoCrf from '@/components/LogoCrf';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';

interface QRCodeModalProps {
    onClose: () => void;
    vehicleName: string;
    /** Internal vehicle UUID — used to fetch/create the QR bypass token */
    vehicleId: string;
    /** Current user roles — controls visibility of the Regenerate button */
    userRoles: string[];
}

export default function QRCodeModal({ onClose, vehicleName, vehicleId, userRoles }: QRCodeModalProps) {
    useEscapeKey(onClose);
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [regenerating, setRegenerating] = useState(false);
    const [copied, setCopied] = useState(false);
    /** Logo chargé d'avance : l'image à imprimer est dessinée au clic, sans attendre le réseau. */
    const logoRef = useRef<HTMLImageElement | null>(null);

    const qrUrl = token
        ? `${typeof window !== 'undefined' ? window.location.origin : ''}/qr/${token}`
        : '';

    async function fetchToken() {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch(`/api/vehicles/${vehicleId}/qr-token`, { method: 'POST' });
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
            'Régénérer le QR Code ?\n\nL\'ancien QR Code déjà imprimé et collé dans le véhicule sera immédiatement invalidé.\n\nConfirmer ?'
        )) return;
        setRegenerating(true);
        try {
            const res = await fetch(`/api/vehicles/${vehicleId}/qr-token`, { method: 'DELETE' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erreur serveur');
            setToken(data.token);
        } catch (e) {
            alert(e instanceof Error ? e.message : 'Erreur lors de la régénération');
        } finally {
            setRegenerating(false);
        }
    }

    useEffect(() => {
        fetchToken();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchToken est redéfinie à chaque rendu ; seul vehicleId doit déclencher un refetch
    }, [vehicleId]);

    useEffect(() => {
        const logo = new window.Image();
        logo.src = '/logo-croix-rouge-francaise.png';
        logoRef.current = logo;
    }, []);

    const downloadQRCode = () => {
        const originalCanvas = document.getElementById('qr-code-canvas') as HTMLCanvasElement;
        if (!originalCanvas) return;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const padding = 24;
        const textHeight = 36;

        // Logo officiel au-dessus du QR code, jamais dessus ; absent s'il n'a pas pu être chargé.
        const logo = logoRef.current?.complete && logoRef.current.naturalWidth > 0 ? logoRef.current : null;
        const logoWidth = Math.round(originalCanvas.width * 0.8);
        const logoHeight = logo ? Math.round(logoWidth * (logo.naturalHeight / logo.naturalWidth)) : 0;
        const qrTop = padding + (logo ? logoHeight + padding : 0);

        canvas.width = originalCanvas.width + padding * 2;
        canvas.height = qrTop + originalCanvas.height + padding + textHeight;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        if (logo) ctx.drawImage(logo, (canvas.width - logoWidth) / 2, padding, logoWidth, logoHeight);
        ctx.drawImage(originalCanvas, padding, qrTop);

        ctx.fillStyle = '#000000';
        ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(vehicleName, canvas.width / 2, canvas.height - padding / 2 - 10);

        const pngFile = canvas.toDataURL('image/png');
        const downloadLink = document.createElement('a');
        downloadLink.download = `qrcode_${vehicleName.replace(/\s+/g, '_')}.png`;
        downloadLink.href = pngFile;
        downloadLink.click();
    };

    return (
        <div className="modal-overlay" onClick={onClose} style={{ zIndex: 10000 }}>
            <div
                className={`modal-content ${styles.qrFenetre}`}
                onClick={e => e.stopPropagation()}
            >
                <h3 className="modal-title" style={{ justifyContent: 'center', marginBottom: 8 }}>{`QR Code — ${vehicleName}`}</h3>

                <p className={styles.texteSourd}>
                    Ce QR Code permet à n&apos;importe quel utilisateur Croix-Rouge connecté d&apos;emprunter et
                    rendre <strong>{vehicleName}</strong> directement, sans restriction d&apos;UL ou de rôle.
                    <br />
                    Imprimez-le et collez-le dans le véhicule.
                </p>

                {loading && (
                    <div className={styles.chargement}>
                        Génération du QR Code...
                    </div>
                )}

                {error && (
                    <div className={`alerte danger ${styles.message} ${styles.champSuivant}`}>
                        <CircleX size={18} aria-hidden="true" />
                        <span style={{ textAlign: 'left' }}>{error}</span>
                        <button className={styles.lien} style={{ minHeight: 0 }} onClick={fetchToken}>
                            Réessayer
                        </button>
                    </div>
                )}

                {!loading && token && (
                    <>
                        <div className={styles.etiquetteQr}>
                            <LogoCrf height={34} />
                            <QRCodeCanvas
                                id="qr-code-canvas"
                                value={qrUrl}
                                size={200}
                                bgColor="#ffffff"
                                fgColor="#000000"
                                level="H"
                                includeMargin={false}
                            />
                        </div>

                        <div className={styles.qrLien}>
                            {qrUrl}
                        </div>
                    </>
                )}

                <div className={styles.qrActions}>
                    {!loading && token && (
                        <button
                            className={`btn ${copied ? 'btn-success' : 'btn-secondary'} ${styles.pleine}`}
                            onClick={() => {
                                navigator.clipboard.writeText(qrUrl).then(() => {
                                    setCopied(true);
                                    setTimeout(() => setCopied(false), 2500);
                                });
                            }}
                        >
                            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                            {copied ? 'Lien copié !' : 'Copier le lien du QR Code'}
                        </button>
                    )}

                    {canSuperviseVehicles(userRoles) && (
                        <button
                            className={`btn btn-secondary ${styles.pleine}`}
                            onClick={handleRegenerate}
                            disabled={loading || regenerating}
                            title="Invalide l'ancien QR Code et génère un nouveau lien"
                        >
                            <RefreshCw size={16} aria-hidden="true" />
                            {regenerating ? 'Régénération...' : 'Régénérer le QR Code'}
                        </button>
                    )}

                    <button className="btn btn-secondary" onClick={onClose}>
                        Fermer
                    </button>
                    <button className="btn btn-primary" onClick={downloadQRCode} disabled={loading || !token}>
                        <Download size={16} aria-hidden="true" />
                        Télécharger
                    </button>
                </div>
            </div>
        </div>
    );
}
