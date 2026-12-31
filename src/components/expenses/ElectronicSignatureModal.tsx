'use client';

import React, { useId, useState, useRef, useEffect } from 'react';
import { PenLine, RefreshCw, ShieldCheck, Signature, Type, X } from 'lucide-react';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';
import styles from './ElectronicSignatureModal.module.css';

export interface SignatureData {
    mode: 'draw' | 'typed';
    image: string; // Base64 PNG or Data URL
    name: string;
    date: string;
    hash: string;
    userEmail?: string;
    functionTitle?: string;
}

/**
 * Couleurs de la zone de signature, identiques à celles de l'image produite.
 *
 * NE PAS LES REMPLACER PAR DES VARIABLES DE THÈME. La zone représente une
 * feuille de papier : le fond reste clair dans les deux thèmes, donc l'encre
 * doit rester sombre. Un `var(--text-primary)` s'éclaircissait en thème sombre
 * et rendait la signature invisible.
 */
const ENCRE = {
    /** Fond de la zone d'aperçu. */
    papier: '#f8fafc',
    /** Encre du nom — celle de `generateTypedSignatureDataUrl`. */
    texte: '#1e293b',
    /** Parafe sous le nom — celui de l'image produite. */
    parafe: '#ef4444',
    /** Encre du tracé à la main. */
    trace: '#0f172a',
    /** Texte d'invite avant tout tracé. */
    invite: '#64748b',
} as const;

interface ElectronicSignatureModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSign: (signatureData: SignatureData, functionTitle: string) => void;
    signerName: string;
    signerEmail: string;
    roleTitle: string; // e.g. "Demandeur" or "Responsable / Valideur"
    initialFunction?: string;
    loading?: boolean;
    /**
     * Verbe du bouton de confirmation : « Signer et {actionVerb} ».
     *
     * Sans cette prop, le libellé était déduit de `roleTitle` avec un ternaire
     * codé en dur qui ne connaissait que « soumettre » et « valider » — le
     * trésorier qui paie et le valideur qui refuse voyaient donc « valider ».
     */
    actionVerb?: string;
    /** Texte de la case d'engagement. Par défaut : celui des notes de frais. */
    consentText?: string;
}

const DEFAULT_CONSENT_TEXT = 'Je confirme signer électroniquement ce document et certifie l’exactitude de l’état des frais engagés (horodatage numérique cryptographique).';

export default function ElectronicSignatureModal({
    isOpen,
    onClose,
    onSign,
    signerName,
    signerEmail,
    roleTitle,
    initialFunction = 'Bénévole local',
    loading = false,
    actionVerb,
    consentText = DEFAULT_CONSENT_TEXT,
}: ElectronicSignatureModalProps) {
    useEscapeKey(onClose, isOpen);
    const id = useId();
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
    const [mode, setMode] = useState<'draw' | 'typed'>('typed');
    const [typedText, setTypedText] = useState(signerName || '');
    const [functionTitle, setFunctionTitle] = useState(initialFunction);
    const [consentChecked, setConsentChecked] = useState(true);

    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [hasDrawn, setHasDrawn] = useState(false);

    if (isOpen !== prevIsOpen) {
        setPrevIsOpen(isOpen);
        if (isOpen) {
            setTypedText(signerName || '');
            setFunctionTitle(initialFunction);
            setConsentChecked(true);
            setIsDrawing(false);
            setHasDrawn(false);
        }
    }

    useEffect(() => {
        if (isOpen && mode === 'draw' && canvasRef.current) {
            const canvas = canvasRef.current;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.strokeStyle = ENCRE.trace;
                ctx.lineWidth = 2.5;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
            }
        }
    }, [isOpen, mode]);

    if (!isOpen) return null;

    const clearCanvas = () => {
        if (!canvasRef.current) return;
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
            ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        }
        setHasDrawn(false);
    };

    const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        setIsDrawing(true);
        setHasDrawn(true);
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const rect = canvas.getBoundingClientRect();
        const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
        const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

        const scaleX = canvas.width / (rect.width || 1);
        const scaleY = canvas.height / (rect.height || 1);

        ctx.beginPath();
        ctx.moveTo((clientX - rect.left) * scaleX, (clientY - rect.top) * scaleY);
    };

    const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
        if (!isDrawing || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const rect = canvas.getBoundingClientRect();
        const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
        const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

        const scaleX = canvas.width / (rect.width || 1);
        const scaleY = canvas.height / (rect.height || 1);

        ctx.lineTo((clientX - rect.left) * scaleX, (clientY - rect.top) * scaleY);
        ctx.stroke();
    };

    const stopDrawing = () => {
        setIsDrawing(false);
    };

    const generateTypedSignatureDataUrl = (text: string): string => {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = 400;
        tempCanvas.height = 100;
        const ctx = tempCanvas.getContext('2d');
        if (ctx) {
            ctx.fillStyle = '#ffffff'; // papier du PNG produit
            ctx.fillRect(0, 0, 400, 100);
            ctx.fillStyle = ENCRE.texte;
            ctx.font = 'italic 36px "Georgia", "Times New Roman", serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text || signerName, 200, 45);

            // Add subtle baseline flourish line
            ctx.strokeStyle = ENCRE.parafe;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(60, 75);
            ctx.quadraticCurveTo(200, 85, 340, 75);
            ctx.stroke();
        }
        return tempCanvas.toDataURL('image/png');
    };

    const handleConfirm = () => {
        if (!consentChecked) {
            alert('Veuillez cocher la case d’engagement pour valider votre signature.');
            return;
        }

        let signatureImage = '';
        if (mode === 'draw') {
            if (!hasDrawn || !canvasRef.current) {
                alert('Veuillez effectuer votre tracé manuscrit.');
                return;
            }
            signatureImage = canvasRef.current.toDataURL('image/png');
        } else {
            if (!typedText.trim()) {
                alert('Veuillez saisir votre prénom et nom.');
                return;
            }
            signatureImage = generateTypedSignatureDataUrl(typedText.trim());
        }

        const now = new Date().toISOString();
        const hashHex = Array.from(new Uint8Array(crypto.getRandomValues(new Uint8Array(8))))
            .map(b => b.toString(16).padStart(2, '0'))
            .join('');
        const hash = `ysg_${now.slice(0, 10).replace(/-/g, '')}_${hashHex}`;

        const signatureData: SignatureData = {
            mode,
            image: signatureImage,
            name: mode === 'typed' ? typedText.trim() : signerName,
            date: now,
            hash,
            userEmail: signerEmail,
            functionTitle,
        };

        onSign(signatureData, functionTitle);
    };

    return (
        <div className="modal-overlay">
            <div className="modal" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
                {/* Header */}
                <div className="modal-header">
                    <div>
                        <h2 id={`${id}-title`} className="modal-title">
                            <ShieldCheck size={18} aria-hidden="true" />
                            Signature électronique
                        </h2>
                        <p className={styles.role}>
                            {roleTitle} · Sceau sécurisé Croix-Rouge française
                        </p>
                    </div>
                    <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer">
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <div className={`modal-body ${styles.body}`}>
                    {/* User Info */}
                    <dl className={styles.signer}>
                        <div>
                            <dt>Signataire</dt>
                            <dd>{signerName}</dd>
                        </div>
                        {signerEmail && (
                            <div>
                                <dt>Email</dt>
                                <dd>{signerEmail}</dd>
                            </div>
                        )}
                    </dl>

                    {/* Function Input */}
                    <div>
                        <label className="form-label" htmlFor={`${id}-function`}>
                            Fonction / Qualité du signataire :
                        </label>
                        <input
                            id={`${id}-function`}
                            type="text"
                            className="form-input"
                            value={functionTitle}
                            onChange={(e) => setFunctionTitle(e.target.value)}
                            placeholder="ex. Bénévole local, Président local, Directeur..."
                        />
                    </div>

                    {/* Mode Selector */}
                    <div role="group" aria-labelledby={`${id}-mode`}>
                        <span id={`${id}-mode`} className="form-label">
                            Style de signature manuscrite :
                        </span>
                        <div className={styles.modes}>
                            <button
                                type="button"
                                onClick={() => setMode('typed')}
                                className={styles.mode}
                                aria-pressed={mode === 'typed'}
                            >
                                <Type size={16} aria-hidden="true" />
                                Stylisée (Nom & Prénom)
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode('draw')}
                                className={styles.mode}
                                aria-pressed={mode === 'draw'}
                            >
                                <PenLine size={16} aria-hidden="true" />
                                Tracer à la main
                            </button>
                        </div>
                    </div>

                    {/* Signature Surface */}
                    {mode === 'typed' ? (
                        <div className={styles.surface}>
                            <input
                                type="text"
                                className="form-input"
                                value={typedText}
                                onChange={(e) => setTypedText(e.target.value)}
                                placeholder="Saisissez Prénom et Nom"
                                aria-label="Prénom et nom"
                            />
                            {/*
                                Aperçu « papier » : le fond reste clair dans les deux
                                thèmes, car c'est le rendu final qui est montré — la
                                signature est produite en encre sombre sur blanc
                                (`generateTypedSignatureDataUrl`) puis apposée sur un
                                PDF blanc.

                                LES COULEURS SONT FIGÉES, PAS THÉMATISÉES. Avec
                                `var(--text-primary)`, l'encre s'éclaircissait en
                                thème sombre sur ce fond clair : la signature devenait
                                illisible. Elles reprennent volontairement celles de
                                l'image générée.
                            */}
                            <div className={styles.paper} style={{ background: ENCRE.papier }}>
                                <div
                                    className={styles.typed}
                                    style={{
                                        fontStyle: 'italic',
                                        color: ENCRE.texte,
                                        borderBottom: `2px solid ${ENCRE.parafe}`,
                                    }}
                                >
                                    {typedText || signerName}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className={styles.surface}>
                            {/* Même aperçu « papier » que pour la signature stylisée. */}
                            <div className={`${styles.paper} ${styles.canvas}`} style={{ background: ENCRE.papier }}>
                                <canvas
                                    ref={canvasRef}
                                    width={460}
                                    height={120}
                                    onMouseDown={startDrawing}
                                    onMouseMove={draw}
                                    onMouseUp={stopDrawing}
                                    onMouseLeave={stopDrawing}
                                    onTouchStart={startDrawing}
                                    onTouchMove={draw}
                                    onTouchEnd={stopDrawing}
                                />
                                {!hasDrawn && (
                                    // Couleur figée pour la même raison : le fond de la zone ne suit pas le thème.
                                    <div className={styles.invite} style={{ color: ENCRE.invite }}>
                                        Dessinez votre signature ici...
                                    </div>
                                )}
                            </div>
                            <button type="button" onClick={clearCanvas} className={`btn btn-secondary btn-sm ${styles.clear}`}>
                                <RefreshCw size={16} aria-hidden="true" />
                                Effacer et recommencer
                            </button>
                        </div>
                    )}

                    {/* Legal Checkbox */}
                    <label className={styles.consent}>
                        <input
                            type="checkbox"
                            checked={consentChecked}
                            onChange={(e) => setConsentChecked(e.target.checked)}
                        />
                        <span>{consentText}</span>
                    </label>
                </div>

                {/* Footer Buttons */}
                <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
                        Annuler
                    </button>
                    <button type="button" className="btn btn-primary" onClick={handleConfirm} disabled={loading}>
                        <Signature size={16} aria-hidden="true" />
                        {`Signer et ${actionVerb ?? (roleTitle === 'Demandeur' ? 'soumettre' : 'valider')}`}
                    </button>
                </div>
            </div>
        </div>
    );
}
