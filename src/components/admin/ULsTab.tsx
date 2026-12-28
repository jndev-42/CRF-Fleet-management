'use client';

import { useEffect, useRef, useState } from 'react';
import { useMenuSettings } from '@/lib/contexts/MenuSettingsContext';
import {
    DEFAULT_UL_FEATURES,
    UL_FEATURE_LABELS,
    UL_OPTIONAL_FEATURES,
    type UlFeatures,
    type UlOptionalFeature,
} from '@/lib/ul-features';

interface PhoneNum {
    label: string;
    number: string;
}

interface UL {
    id: string;
    name: string;
    slug: string;
    phoneNumbers?: PhoneNum[];
    defaultParkingSpots?: string[];
    stampImage?: string | null;
    dtId?: string | null;
    dtCode?: string | null;
    minFuelReturnPercent?: number | null;
    checkoutPhotosRequired?: boolean;
    enabledFeatures?: UlFeatures;
}

export default function ULsTab({
    isSuperAdmin = false,
    userUlId = ''
}: {
    isSuperAdmin?: boolean;
    userUlId?: string;
}) {
    const [uls, setUls] = useState<UL[]>([]);
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Modal state
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingUl, setEditingUl] = useState<UL | null>(null);
    const [formName, setFormName] = useState('');
    const [formSlug, setFormSlug] = useState('');
    const [formDtId, setFormDtId] = useState('');
    const [dts, setDts] = useState<{ id: string; name: string }[]>([]);
    const [formMinFuel, setFormMinFuel] = useState('');
    const [formPhotosRequired, setFormPhotosRequired] = useState(false);
    const [formEnabledFeatures, setFormEnabledFeatures] = useState<UlFeatures>({ ...DEFAULT_UL_FEATURES });
    const [phoneNumbers, setPhoneNumbers] = useState<PhoneNum[]>([]);
    const [defaultParkingSpots, setDefaultParkingSpots] = useState<string[]>([]);
    const [stampImage, setStampImage] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const { refresh: refreshMenuSettings } = useMenuSettings();

    function showToast(message: string, type: 'success' | 'error' = 'success') {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ message, type });
        toastTimerRef.current = setTimeout(() => setToast(null), 4000);
    }

    async function fetchULs() {
        try {
            const res = await fetch('/api/ul');
            if (res.ok) {
                const data = await res.json();
                setUls(data.uls ?? []);
            }
        } catch {
            // noop
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        fetchULs();
    }, []);

    // Liste des DT pour le rattachement (SUPER_ADMIN : seul à pouvoir rattacher une UL).
    useEffect(() => {
        if (!isSuperAdmin) return;
        fetch('/api/dt')
            .then(res => (res.ok ? res.json() : { dts: [] }))
            .then((data: { dts?: { id: string; name: string }[] }) => setDts(data.dts ?? []))
            .catch(() => setDts([]));
    }, [isSuperAdmin]);

    function handleOpenModal(ul: UL | null = null) {
        if (ul) {
            setEditingUl(ul);
            setFormName(ul.name);
            setFormSlug(ul.slug);
            setFormDtId(ul.dtId || '');
            setFormMinFuel(ul.minFuelReturnPercent != null ? String(ul.minFuelReturnPercent) : '');
            setFormPhotosRequired(ul.checkoutPhotosRequired === true);
            setFormEnabledFeatures(ul.enabledFeatures ? { ...DEFAULT_UL_FEATURES, ...ul.enabledFeatures } : { ...DEFAULT_UL_FEATURES });
            setPhoneNumbers(ul.phoneNumbers || []);
            setDefaultParkingSpots(ul.defaultParkingSpots || []);
            setStampImage(ul.stampImage || null);
        } else {
            setEditingUl(null);
            setFormName('');
            setFormSlug('');
            setFormDtId('');
            setFormMinFuel('');
            setFormPhotosRequired(false);
            setFormEnabledFeatures({ ...DEFAULT_UL_FEATURES });
            setPhoneNumbers([]);
            setDefaultParkingSpots([]);
            setStampImage(null);
        }
        setIsModalOpen(true);
    }

    function handleStampUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) {
            showToast('L\'image du tampon ne doit pas dépasser 10 Mo', 'error');
            return;
        }

        const reader = new FileReader();
        reader.onload = (evt) => {
            const dataUrl = evt.target?.result as string;
            if (!dataUrl) return;

            const img = new window.Image();
            img.onload = () => {
                const maxWidth = 800;
                const maxHeight = 400;
                let width = img.width;
                let height = img.height;

                if (width > maxWidth || height > maxHeight) {
                    const ratio = Math.min(maxWidth / width, maxHeight / height);
                    width = Math.round(width * ratio);
                    height = Math.round(height * ratio);
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.drawImage(img, 0, 0, width, height);
                    const compressed = canvas.toDataURL('image/png');
                    setStampImage(compressed);
                } else {
                    setStampImage(dataUrl);
                }
            };
            img.src = dataUrl;
        };
        reader.readAsDataURL(file);
    }

    function handleNameChange(value: string) {
        setFormName(value);
        if (!editingUl) {
            // Auto-generate slug from name during creation only
            const slug = value
                .toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // remove diacritics
                .replace(/[^a-z0-9\s-]/g, '')
                .trim()
                .replace(/\s+/g, '-');
            setFormSlug(slug);
        }
    }

    function addPhoneRow() {
        setPhoneNumbers(prev => [...prev, { label: '', number: '' }]);
    }

    function removePhoneRow(index: number) {
        setPhoneNumbers(prev => prev.filter((_, i) => i !== index));
    }

    function updatePhoneRow(index: number, field: 'label' | 'number', value: string) {
        setPhoneNumbers(prev => prev.map((item, i) => i === index ? { ...item, [field]: value } : item));
    }

    function addParkingSpotRow() {
        setDefaultParkingSpots(prev => [...prev, '']);
    }

    function removeParkingSpotRow(index: number) {
        setDefaultParkingSpots(prev => prev.filter((_, i) => i !== index));
    }

    function updateParkingSpotRow(index: number, value: string) {
        setDefaultParkingSpots(prev => prev.map((item, i) => i === index ? value : item));
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!formName.trim() || !formSlug.trim()) return;

        // Filter out empty phone rows & parking spot rows
        const validPhoneNumbers = phoneNumbers.filter(p => p.label.trim() && p.number.trim());
        const validParkingSpots = defaultParkingSpots.map(s => s.trim()).filter(Boolean);

        setSubmitting(true);
        try {
            if (editingUl) {
                // Edit mode
                const res = await fetch(`/api/ul/${editingUl.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: formName.trim(),
                        slug: formSlug.trim(),
                        ...(isSuperAdmin ? { dtId: formDtId || null } : {}),
                        minFuelReturnPercent: formMinFuel.trim() === '' ? null : Number(formMinFuel),
                        checkoutPhotosRequired: formPhotosRequired,
                        enabledFeatures: formEnabledFeatures,
                        phoneNumbers: validPhoneNumbers,
                        defaultParkingSpots: validParkingSpots,
                        stampImage: stampImage || null,
                    }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Erreur lors de la modification');

                refreshMenuSettings?.();
                showToast(`UL "${formName}" modifiée avec succès`);
            } else {
                // Create mode
                const res = await fetch('/api/ul', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name: formName.trim(),
                        slug: formSlug.trim(),
                        dtId: formDtId || null,
                        phoneNumbers: validPhoneNumbers,
                        defaultParkingSpots: validParkingSpots,
                        stampImage: stampImage || null,
                    }),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Erreur lors de la création');

                showToast(`UL "${formName}" créée avec succès`);
            }
            setIsModalOpen(false);
            fetchULs();
        } catch (err) {
            showToast((err as Error).message, 'error');
        } finally {
            setSubmitting(false);
        }
    }

    async function handleDelete(ul: UL) {
        if (!confirm(`Supprimer l'UL "${ul.name}" ? Cette action est irréversible.`)) return;
        try {
            const res = await fetch(`/api/ul/${ul.id}`, { method: 'DELETE' });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Erreur');
            }
            setUls(prev => prev.filter(u => u.id !== ul.id));
            showToast(`UL "${ul.name}" supprimée`);
        } catch (err) {
            showToast((err as Error).message, 'error');
        }
    }

    if (loading) return <div className="loading-container"><div className="loading-spinner" /></div>;

    return (
        <div>
            {toast && (
                <div className={`toast ${toast.type}`}>
                    {toast.type === 'success' ? '✅' : '❌'} {toast.message}
                </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                <div>
                    <h2 className="section-title" style={{ marginBottom: 8 }}>Unités Locales</h2>
                    <p className="page-description">Gérez les Unités Locales disponibles dans l&apos;application.</p>
                </div>
                {isSuperAdmin && (
                    <button
                        className="btn btn-primary"
                        onClick={() => handleOpenModal(null)}
                    >
                        ➕ Ajouter une UL
                    </button>
                )}
            </div>

            {/* Liste des UL */}
            <div style={{ marginBottom: 32 }}>
                {uls.length === 0 ? (
                    <div className="empty-state">
                        <div className="empty-state-icon">🏛️</div>
                        <div className="empty-state-title">Aucune UL configurée</div>
                        {isSuperAdmin && <p>Configurez votre première Unité Locale en cliquant sur le bouton ci-dessus.</p>}
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {uls.map(ul => (
                            <div key={ul.id} style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '16px',
                                background: 'var(--bg-card)',
                                borderRadius: 'var(--radius-md)',
                                border: '1px solid var(--border-primary)',
                            }}>
                                <div style={{ flex: 1 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <div style={{ fontWeight: 600, fontSize: 14 }}>Unité Locale {ul.name}</div>
                                        {ul.dtCode && (
                                            <span style={{
                                                background: 'rgba(139, 92, 246, 0.15)',
                                                color: '#8b5cf6',
                                                border: '1px solid rgba(139, 92, 246, 0.3)',
                                                borderRadius: '999px',
                                                padding: '2px 8px',
                                                fontSize: '11px',
                                                fontWeight: 600,
                                            }}>
                                                🏢 {ul.dtCode}
                                            </span>
                                        )}
                                    </div>
                                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                                        ID: <code style={{ fontFamily: 'monospace' }}>{ul.id}</code> · Slug: <code style={{ fontFamily: 'monospace' }}>{ul.slug}</code>
                                        {ul.dtCode && <> · DT: <code style={{ fontFamily: 'monospace' }}>{ul.dtCode}</code></>}
                                    </div>
                                    {ul.phoneNumbers && ul.phoneNumbers.length > 0 && (
                                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                                            {ul.phoneNumbers.map((phone, idx) => (
                                                <span key={idx} style={{
                                                    background: 'rgba(255, 255, 255, 0.03)',
                                                    border: '1px solid var(--border-primary)',
                                                    borderRadius: '4px',
                                                    padding: '2px 8px',
                                                    fontSize: '11px',
                                                    color: 'var(--text-secondary)'
                                                }}>
                                                    <strong>{phone.label}:</strong> {phone.number}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                    {ul.defaultParkingSpots && ul.defaultParkingSpots.length > 0 && (
                                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                                            {ul.defaultParkingSpots.map((spot, idx) => (
                                                <span key={idx} style={{
                                                    background: 'rgba(59, 130, 246, 0.1)',
                                                    border: '1px solid rgba(59, 130, 246, 0.3)',
                                                    borderRadius: '4px',
                                                    padding: '2px 8px',
                                                    fontSize: '11px',
                                                    color: 'var(--text-secondary)'
                                                }}>
                                                    🅿️ {spot}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                    {ul.stampImage && (
                                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 8, padding: '4px 8px', background: 'rgba(227, 6, 19, 0.06)', border: '1px dashed rgba(227, 6, 19, 0.3)', borderRadius: '6px' }}>
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={ul.stampImage} alt="Tampon UL" style={{ height: 28, maxWidth: 80, objectFit: 'contain' }} />
                                            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>Tampon officiel configuré</span>
                                        </div>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: 8, marginLeft: 16 }}>
                                    {(isSuperAdmin || ul.id === userUlId) && (
                                        <button
                                            className="btn btn-secondary"
                                            style={{ fontSize: 13 }}
                                            onClick={() => handleOpenModal(ul)}
                                        >
                                            Modifier
                                        </button>
                                    )}
                                    {isSuperAdmin && (
                                        <button
                                            className="btn btn-danger"
                                            style={{ fontSize: 13 }}
                                            onClick={() => handleDelete(ul)}
                                        >
                                            Supprimer
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Modal de création / édition */}
            {isModalOpen && (
                <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '550px', width: '90%' }}>
                        <div className="modal-header">
                            <h2 className="modal-title">
                                {editingUl ? `📝 Modifier l'UL ${editingUl.name}` : '🏛️ Ajouter une Unité Locale'}
                            </h2>
                            <button className="modal-close" onClick={() => setIsModalOpen(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSubmit}>
                            <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
                                <div style={{ display: 'flex', gap: 12 }}>
                                    <div style={{ flex: 1 }}>
                                        <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                                            Nom de l&apos;UL
                                        </label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            placeholder="Paris 18"
                                            value={formName}
                                            onChange={e => handleNameChange(e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                                            Slug (URL)
                                        </label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            placeholder="paris-18"
                                            value={formSlug}
                                            onChange={e => setFormSlug(e.target.value)}
                                            pattern="[a-z0-9-]+"
                                            required
                                            disabled={!!editingUl} // Lock slug on edit for safety
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                                        🏢 Direction Territoriale de rattachement (DT)
                                    </label>
                                    {isSuperAdmin ? (
                                        <select
                                            className="form-input"
                                            value={formDtId}
                                            onChange={e => setFormDtId(e.target.value)}
                                            aria-label="Direction Territoriale de rattachement"
                                        >
                                            <option value="">Aucune DT</option>
                                            {dts.map(dt => (
                                                <option key={dt.id} value={dt.id}>{dt.name}</option>
                                            ))}
                                        </select>
                                    ) : (
                                        <p style={{ fontSize: 13, margin: 0 }}>{editingUl?.dtCode || 'Aucune DT'}</p>
                                    )}
                                    <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>
                                        Les DT se créent dans l&apos;onglet « DT » ; seul un Super Administrateur rattache une UL.
                                    </p>
                                </div>

                                {editingUl && (
                                    <div>
                                        <label htmlFor="ul-min-fuel" style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                                            Seuil carburant au retour (%)
                                        </label>
                                        <input
                                            id="ul-min-fuel"
                                            type="number"
                                            min={0}
                                            max={100}
                                            step={1}
                                            className="form-input"
                                            placeholder="25"
                                            value={formMinFuel}
                                            onChange={e => setFormMinFuel(e.target.value)}
                                        />
                                        <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>
                                            Niveau en dessous duquel le plein doit être fait (véhicules thermiques). Vide = 25 % (1/4).
                                        </p>
                                    </div>
                                )}

                                {editingUl && (
                                    <div>
                                        <label htmlFor="ul-photos-required" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-primary)', cursor: 'pointer' }}>
                                            <input
                                                id="ul-photos-required"
                                                type="checkbox"
                                                checked={formPhotosRequired}
                                                onChange={e => setFormPhotosRequired(e.target.checked)}
                                            />
                                            Photos obligatoires (prise et retour)
                                        </label>
                                        <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>
                                            À la prise et au retour d&apos;un véhicule depuis sa fiche (le parcours QR n&apos;a pas de photos), le chauffeur doit joindre au minimum 4 photos (avant, arrière, côtés gauche et droit). Il peut continuer sans photo : la sortie est alors marquée « Départ sans photo » ou « Retour sans photo » dans l&apos;historique.
                                        </p>
                                    </div>
                                )}

                                {editingUl && (
                                    <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 16 }}>
                                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
                                            🧩 Fonctionnalités de l&apos;UL
                                        </div>
                                        <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
                                            Activez ou désactivez les modules optionnels pour cette Unité Locale. La désactivation n&apos;efface aucune donnée existante.
                                        </p>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                            <label
                                                htmlFor="ul-feature-vehicles"
                                                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13, color: 'var(--text-secondary)', cursor: 'not-allowed' }}
                                            >
                                                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                    <input
                                                        id="ul-feature-vehicles"
                                                        type="checkbox"
                                                        checked
                                                        disabled
                                                    />
                                                    Véhicules
                                                </span>
                                                <span style={{ fontSize: 11, color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                                                    Obligatoire
                                                </span>
                                            </label>
                                            {UL_OPTIONAL_FEATURES.map((feature: UlOptionalFeature) => (
                                                <label
                                                    key={feature}
                                                    htmlFor={`ul-feature-${feature}`}
                                                    style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-primary)', cursor: 'pointer' }}
                                                >
                                                    <input
                                                        id={`ul-feature-${feature}`}
                                                        type="checkbox"
                                                        checked={formEnabledFeatures[feature]}
                                                        onChange={e => setFormEnabledFeatures(prev => ({ ...prev, [feature]: e.target.checked }))}
                                                    />
                                                    {UL_FEATURE_LABELS[feature]}
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 16 }}>
                                    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: 4 }}>
                                        🔴 Tampon officiel de l&apos;UL (image)
                                    </label>
                                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 12 }}>
                                        Si une image de tampon est téléversée, elle sera directement incrustée dans la case &quot;Tampon de la structure&quot; sur les PDF de notes de frais.
                                    </p>

                                    {stampImage ? (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 12, background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={stampImage} alt="Aperçu tampon UL" style={{ maxHeight: 60, maxWidth: 140, objectFit: 'contain' }} />
                                            <button
                                                type="button"
                                                className="btn btn-danger"
                                                style={{ fontSize: 12, padding: '6px 12px' }}
                                                onClick={() => setStampImage(null)}
                                            >
                                                🗑️ Supprimer le tampon
                                            </button>
                                        </div>
                                    ) : (
                                        <label className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13 }}>
                                            📁 Téléverser une image de tampon
                                            <input
                                                type="file"
                                                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                                                onChange={handleStampUpload}
                                                style={{ display: 'none' }}
                                            />
                                        </label>
                                    )}
                                </div>

                                <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 16 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                        <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                                            📞 Numéros de téléphone
                                        </label>
                                        <button
                                            type="button"
                                            className="btn btn-secondary"
                                            style={{ fontSize: 12, padding: '4px 8px' }}
                                            onClick={addPhoneRow}
                                        >
                                            ➕ Ajouter un numéro
                                        </button>
                                    </div>

                                    {phoneNumbers.length === 0 ? (
                                        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', textAlign: 'center', padding: '12px 0', border: '1px dashed var(--border-primary)', borderRadius: 'var(--radius-md)' }}>
                                            Aucun numéro ajouté. Cliquez sur le bouton ci-dessus pour en ajouter.
                                        </p>
                                    ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                            {phoneNumbers.map((phone, idx) => (
                                                <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                                    <input
                                                        type="text"
                                                        className="form-input"
                                                        style={{ flex: 1, fontSize: 13 }}
                                                        placeholder="Libellé (ex: DLUS)"
                                                        value={phone.label}
                                                        onChange={e => updatePhoneRow(idx, 'label', e.target.value)}
                                                        required
                                                    />
                                                    <input
                                                        type="text"
                                                        className="form-input"
                                                        style={{ flex: 1, fontSize: 13 }}
                                                        placeholder="Numéro (ex: 06 00 00 00 00)"
                                                        value={phone.number}
                                                        onChange={e => updatePhoneRow(idx, 'number', e.target.value)}
                                                        required
                                                    />
                                                    <button
                                                        type="button"
                                                        className="btn btn-danger"
                                                        style={{ padding: '8px 12px', fontSize: 13 }}
                                                        onClick={() => removePhoneRow(idx)}
                                                    >
                                                        ✕
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 16 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                        <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                                            🅿️ Emplacements de parking par défaut
                                        </label>
                                        <button
                                            type="button"
                                            className="btn btn-secondary"
                                            style={{ fontSize: 12, padding: '4px 8px' }}
                                            onClick={addParkingSpotRow}
                                        >
                                            ➕ Ajouter un emplacement
                                        </button>
                                    </div>

                                    {defaultParkingSpots.length === 0 ? (
                                        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', textAlign: 'center', padding: '12px 0', border: '1px dashed var(--border-primary)', borderRadius: 'var(--radius-md)' }}>
                                            Aucun emplacement ajouté. Cliquez sur le bouton ci-dessus pour en ajouter.
                                        </p>
                                    ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                            {defaultParkingSpots.map((spot, idx) => (
                                                <div key={idx} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                                    <input
                                                        type="text"
                                                        className="form-input"
                                                        style={{ flex: 1, fontSize: 13 }}
                                                        placeholder="Emplacement (ex: Baigneur (devant l'UL))"
                                                        value={spot}
                                                        onChange={e => updateParkingSpotRow(idx, e.target.value)}
                                                        required
                                                    />
                                                    <button
                                                        type="button"
                                                        className="btn btn-danger"
                                                        style={{ padding: '8px 12px', fontSize: 13 }}
                                                        onClick={() => removeParkingSpotRow(idx)}
                                                    >
                                                        ✕
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, borderTop: '1px solid var(--border-primary)', padding: '16px 20px' }}>
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => setIsModalOpen(false)}
                                    disabled={submitting}
                                >
                                    Annuler
                                </button>
                                <button
                                    type="submit"
                                    className="btn btn-primary"
                                    disabled={submitting || !formName.trim() || !formSlug.trim()}
                                >
                                    {submitting ? 'Enregistrement…' : 'Enregistrer'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
