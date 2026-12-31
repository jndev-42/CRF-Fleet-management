'use client';

import { useEffect, useRef, useState } from 'react';
import { CircleCheck, CircleParking, CircleX, Landmark, Pencil, Phone, Plus, Puzzle, Stamp, Trash2, Upload, X } from 'lucide-react';
import ULCard from './ULCard';
import { useMenuSettings } from '@/lib/contexts/MenuSettingsContext';
import {
    DEFAULT_UL_FEATURES,
    UL_FEATURE_LABELS,
    UL_OPTIONAL_FEATURES,
    type UlFeatures,
    type UlOptionalFeature,
} from '@/lib/ul-features';
import styles from './ULsTab.module.css';

interface PhoneNum {
    label: string;
    number: string;
}

export interface UL {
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
                <div className="toast-container">
                    <div className={`toast ${toast.type}`}>
                        {toast.type === 'success' ? <CircleCheck size={18} aria-hidden="true" /> : <CircleX size={18} aria-hidden="true" />}
                        <span>{toast.message}</span>
                    </div>
                </div>
            )}

            <div className={styles.entete}>
                <div>
                    <h2 className="section-title">Unités Locales</h2>
                    <p className="page-description">Gérez les Unités Locales disponibles dans l&apos;application.</p>
                </div>
                {isSuperAdmin && (
                    <button className="btn btn-primary" onClick={() => handleOpenModal(null)}>
                        <Plus size={16} aria-hidden="true" />
                        Ajouter une UL
                    </button>
                )}
            </div>

            {uls.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-state-icon"><Landmark size={32} aria-hidden="true" /></div>
                    <div className="empty-state-title">Aucune UL configurée</div>
                    {isSuperAdmin && <p>Configurez votre première Unité Locale en cliquant sur le bouton ci-dessus.</p>}
                </div>
            ) : (
                <div className={styles.liste}>
                    {uls.map(ul => (
                        <ULCard
                            key={ul.id}
                            ul={ul}
                            canEdit={isSuperAdmin || ul.id === userUlId}
                            canDelete={isSuperAdmin}
                            onEdit={() => handleOpenModal(ul)}
                            onDelete={() => handleDelete(ul)}
                        />
                    ))}
                </div>
            )}

            {/* Modal de création / édition */}
            {isModalOpen && (
                <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 600 }}>
                        <div className="modal-header">
                            <h2 className="modal-title">
                                {editingUl ? <Pencil size={18} aria-hidden="true" /> : <Landmark size={18} aria-hidden="true" />}
                                <span>{editingUl ? `Modifier l'UL ${editingUl.name}` : 'Ajouter une Unité Locale'}</span>
                            </h2>
                            <button type="button" className="modal-close" onClick={() => setIsModalOpen(false)} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
                        </div>
                        <form onSubmit={handleSubmit}>
                            <div className={`modal-body ${styles.formulaire}`}>
                                <div className={styles.deux}>
                                    <div>
                                        <label className="form-label">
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
                                    <div>
                                        <label className="form-label">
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
                                    <label className="form-label">
                                        Direction Territoriale de rattachement (DT)
                                    </label>
                                    {isSuperAdmin ? (
                                        <select
                                            className="form-select"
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
                                        <p>{editingUl?.dtCode || 'Aucune DT'}</p>
                                    )}
                                    <p className="form-hint">
                                        Les DT se créent dans l&apos;onglet « DT » ; seul un Super Administrateur rattache une UL.
                                    </p>
                                </div>

                                {editingUl && (
                                    <div>
                                        <label htmlFor="ul-min-fuel" className="form-label">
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
                                        <p className="form-hint">
                                            Niveau en dessous duquel le plein doit être fait (véhicules thermiques). Vide = 25 % (1/4).
                                        </p>
                                    </div>
                                )}

                                {editingUl && (
                                    <div>
                                        <label htmlFor="ul-photos-required" className={styles.case}>
                                            <input
                                                id="ul-photos-required"
                                                type="checkbox"
                                                checked={formPhotosRequired}
                                                onChange={e => setFormPhotosRequired(e.target.checked)}
                                            />
                                            Photos obligatoires (prise et retour)
                                        </label>
                                        <p className="form-hint">
                                            À la prise et au retour d&apos;un véhicule depuis sa fiche (le parcours QR n&apos;a pas de photos), le chauffeur doit joindre au minimum 4 photos (avant, arrière, côtés gauche et droit). Il peut continuer sans photo : la sortie est alors marquée « Départ sans photo » ou « Retour sans photo » dans l&apos;historique.
                                        </p>
                                    </div>
                                )}

                                {editingUl && (
                                    <div className={styles.bloc}>
                                        <h3 className={styles.blocTitre}>
                                            <Puzzle size={18} aria-hidden="true" />
                                            Fonctionnalités de l&apos;UL
                                        </h3>
                                        <p className={styles.aide}>
                                            Activez ou désactivez les modules optionnels pour cette Unité Locale. La désactivation n&apos;efface aucune donnée existante.
                                        </p>
                                        <div>
                                            <label
                                                htmlFor="ul-feature-vehicles"
                                                className={`${styles.case} ${styles.caseFixe}`}
                                            >
                                                <input
                                                    id="ul-feature-vehicles"
                                                    type="checkbox"
                                                    checked
                                                    disabled
                                                />
                                                <span>Véhicules</span>
                                                <span className="vehicle-type-badge">Obligatoire</span>
                                            </label>
                                            {UL_OPTIONAL_FEATURES.map((feature: UlOptionalFeature) => (
                                                <label
                                                    key={feature}
                                                    htmlFor={`ul-feature-${feature}`}
                                                    className={styles.case}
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

                                <div className={styles.bloc}>
                                    <h3 className={styles.blocTitre}>
                                        <Stamp size={18} aria-hidden="true" />
                                        Tampon officiel de l&apos;UL (image)
                                    </h3>
                                    <p className={styles.aide}>
                                        Si une image de tampon est téléversée, elle sera directement incrustée dans la case &quot;Tampon de la structure&quot; sur les PDF de notes de frais.
                                    </p>

                                    {stampImage ? (
                                        <div className={styles.apercu}>
                                            {/* eslint-disable-next-line @next/next/no-img-element -- tampon en data URL */}
                                            <img src={stampImage} alt="Aperçu tampon UL" />
                                            <button type="button" className="btn btn-danger btn-sm" onClick={() => setStampImage(null)}>
                                                <Trash2 size={16} aria-hidden="true" />
                                                Supprimer le tampon
                                            </button>
                                        </div>
                                    ) : (
                                        <label className={`btn btn-secondary btn-sm ${styles.fichier}`}>
                                            <Upload size={16} aria-hidden="true" />
                                            Téléverser une image de tampon
                                            <input
                                                type="file"
                                                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                                                onChange={handleStampUpload}
                                            />
                                        </label>
                                    )}
                                </div>

                                <div className={styles.bloc}>
                                    <div className={styles.blocEntete}>
                                        <h3 className={styles.blocTitre}>
                                            <Phone size={18} aria-hidden="true" />
                                            Numéros de téléphone
                                        </h3>
                                        <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            onClick={addPhoneRow}
                                        >
                                            <Plus size={16} aria-hidden="true" />
                                            Ajouter un numéro
                                        </button>
                                    </div>

                                    {phoneNumbers.length === 0 ? (
                                        <p className={styles.vide}>
                                            Aucun numéro ajouté. Cliquez sur le bouton ci-dessus pour en ajouter.
                                        </p>
                                    ) : (
                                        <div className={styles.liste}>
                                            {phoneNumbers.map((phone, idx) => (
                                                <div key={idx} className={styles.rangee}>
                                                    <input
                                                        type="text"
                                                        className="form-input"
                                                        placeholder="Libellé (ex: DLUS)"
                                                        value={phone.label}
                                                        onChange={e => updatePhoneRow(idx, 'label', e.target.value)}
                                                        required
                                                    />
                                                    <input
                                                        type="text"
                                                        className="form-input"
                                                        placeholder="Numéro (ex: 06 00 00 00 00)"
                                                        value={phone.number}
                                                        onChange={e => updatePhoneRow(idx, 'number', e.target.value)}
                                                        required
                                                    />
                                                    <button
                                                        type="button"
                                                        className="icon-btn"
                                                        onClick={() => removePhoneRow(idx)}
                                                        aria-label={`Retirer le numéro ${idx + 1}`}
                                                    >
                                                        <X size={20} aria-hidden="true" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className={styles.bloc}>
                                    <div className={styles.blocEntete}>
                                        <h3 className={styles.blocTitre}>
                                            <CircleParking size={18} aria-hidden="true" />
                                            Emplacements de parking par défaut
                                        </h3>
                                        <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            onClick={addParkingSpotRow}
                                        >
                                            <Plus size={16} aria-hidden="true" />
                                            Ajouter un emplacement
                                        </button>
                                    </div>

                                    {defaultParkingSpots.length === 0 ? (
                                        <p className={styles.vide}>
                                            Aucun emplacement ajouté. Cliquez sur le bouton ci-dessus pour en ajouter.
                                        </p>
                                    ) : (
                                        <div className={styles.liste}>
                                            {defaultParkingSpots.map((spot, idx) => (
                                                <div key={idx} className={styles.rangee}>
                                                    <input
                                                        type="text"
                                                        className="form-input"
                                                        placeholder="Emplacement (ex: Baigneur (devant l'UL))"
                                                        value={spot}
                                                        onChange={e => updateParkingSpotRow(idx, e.target.value)}
                                                        required
                                                    />
                                                    <button
                                                        type="button"
                                                        className="icon-btn"
                                                        onClick={() => removeParkingSpotRow(idx)}
                                                        aria-label={`Retirer l'emplacement ${idx + 1}`}
                                                    >
                                                        <X size={20} aria-hidden="true" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="modal-footer">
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
