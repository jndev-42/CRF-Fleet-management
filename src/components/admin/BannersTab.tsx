'use client';

import { useEffect, useState } from 'react';
import { CircleCheck, CircleOff, FileText, Globe, Info, Link as LinkIcon, MapPin, Megaphone, Plus, Siren, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import StatusBadge, { type StatusTone } from '@/components/ui/StatusBadge';
import styles from './BannersTab.module.css';

export interface Banner {
    id: string;
    title: string | null;
    message: string;
    target_page: 'ALL' | 'VEHICLES' | 'MISSIONS' | 'INVENTORY';
    type: 'info' | 'warning' | 'danger' | 'success';
    ul_id: string | null;
    ul_name?: string | null;
    is_global: boolean;
    is_active: boolean;
    link_url?: string | null;
    link_label?: string | null;
    created_by?: string;
    created_by_name?: string | null;
    created_at?: string;
    updated_at?: string;
}

/** Ton, icône et libellé de chaque type : ceux du bandeau affiché en haut des pages. */
const BANNER_TYPES: Record<Banner['type'], { tone: StatusTone; icon: LucideIcon; label: string }> = {
    info: { tone: 'info', icon: Info, label: 'Information' },
    warning: { tone: 'attention', icon: TriangleAlert, label: 'Avertissement' },
    danger: { tone: 'danger', icon: Siren, label: 'Urgent / Danger' },
    success: { tone: 'succes', icon: CircleCheck, label: 'Succès' },
};

interface UL {
    id: string;
    name: string;
}

export default function BannersTab({
    isSuperAdmin = false,
    userUlId = '',
    showToast
}: {
    isSuperAdmin?: boolean;
    userUlId?: string;
    showToast: (message: string, type?: 'success' | 'error') => void;
}) {
    const [banners, setBanners] = useState<Banner[]>([]);
    const [uls, setUls] = useState<UL[]>([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingBanner, setEditingBanner] = useState<Banner | null>(null);
    const [submitting, setSubmitting] = useState(false);

    // Form state
    const [formTitle, setFormTitle] = useState('');
    const [formMessage, setFormMessage] = useState('');
    const [formTargetPage, setFormTargetPage] = useState<'ALL' | 'VEHICLES' | 'MISSIONS' | 'INVENTORY'>('ALL');
    const [formType, setFormType] = useState<'info' | 'warning' | 'danger' | 'success'>('info');
    const [formIsGlobal, setFormIsGlobal] = useState(false);
    const [formIsActive, setFormIsActive] = useState(true);
    const [formUlId, setFormUlId] = useState('');
    const [formLinkUrl, setFormLinkUrl] = useState('');
    const [formLinkLabel, setFormLinkLabel] = useState('');

    async function fetchBanners() {
        try {
            const res = await fetch('/api/banners?admin=true');
            if (res.ok) {
                const data = await res.json();
                setBanners(data.banners ?? []);
            } else {
                showToast('Erreur lors de la récupération des bandeaux', 'error');
            }
        } catch {
            showToast('Erreur de connexion', 'error');
        } finally {
            setLoading(false);
        }
    }

    async function fetchULs() {
        if (!isSuperAdmin) return;
        try {
            const res = await fetch('/api/ul');
            if (res.ok) {
                const data = await res.json();
                setUls(data.uls ?? []);
            }
        } catch {
            // noop
        }
    }

    useEffect(() => {
        fetchBanners();
        fetchULs();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchBanners/fetchULs sont redéfinies à chaque rendu ; cet effet ne doit s'exécuter qu'une fois au montage
    }, []);

    function handleOpenModal(banner: Banner | null = null) {
        if (banner) {
            setEditingBanner(banner);
            setFormTitle(banner.title || '');
            setFormMessage(banner.message || '');
            setFormTargetPage(banner.target_page);
            setFormType(banner.type);
            setFormIsGlobal(banner.is_global);
            setFormIsActive(banner.is_active);
            setFormUlId(banner.ul_id || userUlId || '');
            setFormLinkUrl(banner.link_url || '');
            setFormLinkLabel(banner.link_label || '');
        } else {
            setEditingBanner(null);
            setFormTitle('');
            setFormMessage('');
            setFormTargetPage('ALL');
            setFormType('info');
            setFormIsGlobal(false);
            setFormIsActive(true);
            setFormUlId(userUlId || '');
            setFormLinkUrl('');
            setFormLinkLabel('');
        }
        setIsModalOpen(true);
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!formMessage.trim()) {
            showToast('Le message du bandeau est obligatoire', 'error');
            return;
        }

        setSubmitting(true);
        try {
            const payload = {
                title: formTitle.trim() || null,
                message: formMessage.trim(),
                target_page: formTargetPage,
                type: formType,
                is_global: isSuperAdmin ? formIsGlobal : false,
                is_active: formIsActive,
                ul_id: formIsGlobal ? null : (isSuperAdmin ? (formUlId || userUlId) : userUlId),
                link_url: formLinkUrl.trim() || null,
                link_label: formLinkLabel.trim() || null,
            };

            const url = editingBanner ? `/api/banners/${editingBanner.id}` : '/api/banners';
            const method = editingBanner ? 'PATCH' : 'POST';

            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (res.ok) {
                showToast(editingBanner ? 'Bandeau mis à jour avec succès' : 'Bandeau créé avec succès');
                setIsModalOpen(false);
                fetchBanners();
            } else {
                const data = await res.json();
                showToast(data.error || 'Erreur lors de l\'enregistrement', 'error');
            }
        } catch {
            showToast('Erreur lors de l\'enregistrement du bandeau', 'error');
        } finally {
            setSubmitting(false);
        }
    }

    async function handleToggleActive(banner: Banner) {
        try {
            const res = await fetch(`/api/banners/${banner.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_active: !banner.is_active }),
            });

            if (res.ok) {
                setBanners(prev => prev.map(b => b.id === banner.id ? { ...b, is_active: !b.is_active } : b));
                showToast(banner.is_active ? 'Bandeau désactivé' : 'Bandeau activé');
            } else {
                showToast('Erreur lors de la modification du statut', 'error');
            }
        } catch {
            showToast('Erreur lors de la modification du statut', 'error');
        }
    }

    async function handleDelete(banner: Banner) {
        if (!window.confirm('Êtes-vous sûr de vouloir supprimer ce bandeau de communication ?')) return;

        try {
            const res = await fetch(`/api/banners/${banner.id}`, {
                method: 'DELETE',
            });

            if (res.ok) {
                setBanners(prev => prev.filter(b => b.id !== banner.id));
                showToast('Bandeau supprimé avec succès');
            } else {
                const data = await res.json();
                showToast(data.error || 'Erreur lors de la suppression', 'error');
            }
        } catch {
            showToast('Erreur lors de la suppression du bandeau', 'error');
        }
    }

    const getTargetPageLabel = (tp: Banner['target_page']) => {
        switch (tp) {
            case 'ALL': return 'Partout (Toutes pages)';
            case 'VEHICLES': return 'Page Véhicules';
            case 'MISSIONS': return 'Page Missions';
            case 'INVENTORY': return 'Page Inventaire';
        }
    };

    if (loading) return <div className="loading-container"><div className="loading-spinner" /></div>;

    return (
        <div>
            <div className={styles.entete}>
                <div>
                    <h2 className="section-title">Bandeaux de communication</h2>
                    <p className="page-description">
                        Configurez les messages d&apos;information diffusés en haut de l&apos;application.
                    </p>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => handleOpenModal()}>
                    <Plus size={16} aria-hidden="true" />
                    Nouveau bandeau
                </button>
            </div>

            {banners.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-state-icon"><Megaphone size={32} aria-hidden="true" /></div>
                    <div className="empty-state-title">Aucun bandeau de communication</div>
                    <p className={styles.vide}>
                        Créez un bandeau pour afficher un message d&apos;information à destination des bénévoles.
                    </p>
                    <button type="button" className="btn btn-secondary" onClick={() => handleOpenModal()}>
                        Créer un bandeau
                    </button>
                </div>
            ) : (
                <div className={styles.liste}>
                    {banners.map(banner => {
                        const type = BANNER_TYPES[banner.type];
                        const TypeIcon = type.icon;
                        const external = banner.link_url?.startsWith('http');
                        return (
                            <div key={banner.id} className={`detail-card ${styles.carte}`}>
                                <div className={styles.badges}>
                                    <StatusBadge tone={type.tone} icon={type.icon}>{type.label}</StatusBadge>
                                    <StatusBadge tone={banner.is_active ? 'succes' : 'neutre'} icon={banner.is_active ? CircleCheck : CircleOff}>
                                        {banner.is_active ? 'Actif' : 'Inactif'}
                                    </StatusBadge>
                                    <span className="vehicle-type-badge">
                                        {banner.is_global ? <Globe size={14} aria-hidden="true" /> : <MapPin size={14} aria-hidden="true" />}
                                        {banner.is_global ? 'Commun (Toutes ULs)' : `UL : ${banner.ul_name || banner.ul_id || 'Locale'}`}
                                    </span>
                                    <span className="vehicle-type-badge">
                                        <FileText size={14} aria-hidden="true" />
                                        {getTargetPageLabel(banner.target_page)}
                                    </span>
                                </div>

                                {/* Le message, dans le ton que les bénévoles verront. */}
                                <div className={`alerte ${banner.is_active ? type.tone : 'neutre'}`}>
                                    <TypeIcon size={18} aria-hidden="true" />
                                    <div>
                                        {banner.title && <div className={styles.titre}>{banner.title}</div>}
                                        <div className={styles.message}>{banner.message}</div>
                                        {banner.link_url && (
                                            <div className={styles.lien}>
                                                <LinkIcon className="icone-texte" aria-hidden="true" />
                                                Lien :{' '}
                                                <a
                                                    href={banner.link_url}
                                                    target={external ? '_blank' : undefined}
                                                    rel={external ? 'noopener noreferrer' : undefined}
                                                >
                                                    {banner.link_label?.trim() || banner.link_url}
                                                </a>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className={styles.pied}>
                                    <span className={styles.auteur}>
                                        {banner.created_by_name && `Créé par ${banner.created_by_name}${banner.created_at ? ` le ${new Date(banner.created_at).toLocaleDateString('fr-FR')}` : ''}`}
                                    </span>
                                    <div className={styles.actions}>
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleToggleActive(banner)}>
                                            {banner.is_active ? 'Désactiver' : 'Activer'}
                                        </button>
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleOpenModal(banner)}>
                                            Éditer
                                        </button>
                                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(banner)}>
                                            Supprimer
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Form Modal */}
            {isModalOpen && (
                <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3 className="modal-title">
                                {editingBanner ? 'Éditer le bandeau' : 'Créer un nouveau bandeau'}
                            </h3>
                            <button type="button" className="modal-close" onClick={() => setIsModalOpen(false)} aria-label="Fermer">
                                <X size={20} aria-hidden="true" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <div className={`modal-body ${styles.formulaire}`}>
                                <div>
                                    <label className="form-label" htmlFor="banner-title">Titre (optionnel)</label>
                                    <input
                                        id="banner-title"
                                        type="text"
                                        className="form-input"
                                        placeholder="Ex: Information importante"
                                        value={formTitle}
                                        onChange={e => setFormTitle(e.target.value)}
                                        maxLength={100}
                                    />
                                </div>

                                <div>
                                    <label className="form-label" htmlFor="banner-message">Message *</label>
                                    <textarea
                                        id="banner-message"
                                        className="form-textarea"
                                        placeholder="Ex: Réunion d'équipe d'urgence ce vendredi à 19h au local."
                                        rows={3}
                                        value={formMessage}
                                        onChange={e => setFormMessage(e.target.value)}
                                        required
                                    />
                                </div>

                                <div className={styles.deux}>
                                    <div>
                                        <label className="form-label" htmlFor="banner-link-url">Lien cliquable (optionnel)</label>
                                        <input
                                            id="banner-link-url"
                                            type="text"
                                            className="form-input"
                                            placeholder="Ex: https://... ou /missions"
                                            value={formLinkUrl}
                                            onChange={e => setFormLinkUrl(e.target.value)}
                                        />
                                    </div>
                                    <div>
                                        <label className="form-label" htmlFor="banner-link-label">Texte du lien (optionnel)</label>
                                        <input
                                            id="banner-link-label"
                                            type="text"
                                            className="form-input"
                                            placeholder="Ex: En savoir plus"
                                            value={formLinkLabel}
                                            onChange={e => setFormLinkLabel(e.target.value)}
                                            maxLength={50}
                                        />
                                    </div>
                                </div>

                                <div className={styles.deux}>
                                    <div>
                                        <label className="form-label" htmlFor="banner-target">Page cible</label>
                                        <select
                                            id="banner-target"
                                            className="form-select"
                                            value={formTargetPage}
                                            onChange={e => setFormTargetPage(e.target.value as Banner['target_page'])}
                                        >
                                            <option value="ALL">Partout (Toutes pages)</option>
                                            <option value="VEHICLES">Page Véhicules</option>
                                            <option value="MISSIONS">Page Missions</option>
                                            <option value="INVENTORY">Page Inventaire</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="form-label" htmlFor="banner-type">Style / Type</label>
                                        <select
                                            id="banner-type"
                                            className="form-select"
                                            value={formType}
                                            onChange={e => setFormType(e.target.value as Banner['type'])}
                                        >
                                            <option value="info">Information (Bleu)</option>
                                            <option value="warning">Avertissement (Jaune)</option>
                                            <option value="danger">Urgent / Danger (Rouge)</option>
                                            <option value="success">Succès (Vert)</option>
                                        </select>
                                    </div>
                                </div>

                                {/* SuperAdmin: Option bandeau global */}
                                {isSuperAdmin && (
                                    <div className={styles.portee}>
                                        <label className={styles.case}>
                                            <input
                                                type="checkbox"
                                                checked={formIsGlobal}
                                                onChange={e => setFormIsGlobal(e.target.checked)}
                                            />
                                            <span>Bandeau commun à toutes les Unités Locales (Global)</span>
                                        </label>
                                        {!formIsGlobal && uls.length > 0 && (
                                            <div>
                                                <label className="form-label" htmlFor="banner-ul">Unité Locale ciblée</label>
                                                <select
                                                    id="banner-ul"
                                                    className="form-select"
                                                    value={formUlId}
                                                    onChange={e => setFormUlId(e.target.value)}
                                                >
                                                    {uls.map(ul => (
                                                        <option key={ul.id} value={ul.id}>
                                                            {ul.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <label className={styles.case}>
                                    <input
                                        type="checkbox"
                                        checked={formIsActive}
                                        onChange={e => setFormIsActive(e.target.checked)}
                                    />
                                    <span>Activer ce bandeau immédiatement</span>
                                </label>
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
                                <button type="submit" className="btn btn-primary" disabled={submitting}>
                                    {submitting ? 'Enregistrement...' : (editingBanner ? 'Enregistrer' : 'Créer')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
