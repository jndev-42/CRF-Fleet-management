'use client';

import React, { useState, useEffect } from 'react';
import { Car, Cctv, CircleX, ClipboardList, FileText, Siren, X, type LucideIcon } from 'lucide-react';
import IncidentGuidelines from '@/components/vehicle/IncidentGuidelines';
import VehicleInteractiveSVG from '@/components/vehicle/VehicleInteractiveSVG';
import PhotoPicker from '@/components/ui/PhotoPicker';
import { uploadMediaSafely } from '@/lib/imageCompression';
import styles from './modals.module.css';
import { useEscapeKey } from '@/lib/hooks/useEscapeKey';

interface IncidentReportModalProps {
    vehicle: { id: string; name: string };
    tripId?: string;
    reservationId?: string;
    existingDraftId?: string;
    onClose: () => void;
    onSuccess?: (reportId: string) => void;
}

type Step = 'GUIDELINES_PROMPT' | 'GUIDELINES_VIEW' | 'TYPE_SELECTION' | 'FORM_FLASH' | 'FORM_ACCIDENT' | 'SUMMARY';

export default function IncidentReportModal({
    vehicle,
    tripId,
    reservationId,
    existingDraftId,
    onClose,
    onSuccess,
}: IncidentReportModalProps) {
    useEscapeKey(onClose);
    const [step, setStep] = useState<Step>('GUIDELINES_PROMPT');
    const [selectedType, setSelectedType] = useState<'FLASH' | 'ACCIDENT' | null>(null);
    const [reportId, setReportId] = useState<string | null>(existingDraftId || null);
    const [loading, setLoading] = useState(!!existingDraftId);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Form states
    const [commonData, setCommonData] = useState({
        occurredAt: (() => {
            const now = new Date();
            const tzOffset = now.getTimezoneOffset() * 60000;
            return new Date(now.getTime() - tzOffset).toISOString().slice(0, 16);
        })(),
        location: '',
        description: '',
        retrospection: '',
    });

    const [flashDetails, setFlashDetails] = useState({
        ficheInter: '',
        horsSamu: false,
    });

    const [accidentDetails, setAccidentDetails] = useState({
        crfZones: [] as string[],
        thirdPartyZones: [] as string[],
    });

    const [damages, setDamages] = useState({
        crf: true,
        thirdParty: false,
        urban: false,
        person: false,
    });

    const [victims, setVictims] = useState({
        crf: false,
        thirdParty: false,
        severity: false,
    });

    const [actions, setActions] = useState({
        emergencyCalled: false,
        onyxContacted: false,
        reportMade: false,
    });

    const [context, setContext] = useState({
        vehicleStopped: false,
        motion: 'forward' as 'forward' | 'backward' | 'none',
    });

    const [photosDamages, setPhotosDamages] = useState<File[]>([]);
    const [photosReport, setPhotosReport] = useState<File[]>([]);

    useEffect(() => {
        if (existingDraftId) {
            fetch(`/api/incidents/${existingDraftId}`)
                .then(res => {
                    if (!res.ok) throw new Error('Erreur de chargement');
                    return res.json();
                })
                .then(data => {
                    if (data.type) {
                        setSelectedType(data.type);
                        setStep('SUMMARY'); // Direct to summary
                    } else {
                        setStep('TYPE_SELECTION');
                    }
                    if (data.occurredAt) {
                        // Format for datetime-local input
                        let occ = data.occurredAt;
                        if (occ.length > 16 && occ.includes('Z')) {
                            const dt = new Date(occ);
                            const tzOffset = dt.getTimezoneOffset() * 60000;
                            occ = new Date(dt.getTime() - tzOffset).toISOString().slice(0, 16);
                        } else if (occ.length > 16) {
                             occ = occ.slice(0, 16);
                        }
                        setCommonData(prev => ({ ...prev, occurredAt: occ, location: data.location || '', description: data.description || '', retrospection: data.retrospection || '' }));
                    } else {
                        setCommonData(prev => ({ ...prev, location: data.location || '', description: data.description || '', retrospection: data.retrospection || '' }));
                    }
                    if (data.flashDetails) setFlashDetails(data.flashDetails);
                    if (data.accidentDetails) setAccidentDetails(data.accidentDetails);
                    if (data.damages) setDamages(data.damages);
                    if (data.victims) setVictims(data.victims);
                    if (data.actions) setActions(data.actions);
                    if (data.context) setContext(data.context);
                })
                .catch(err => {
                    console.error(err);
                    setError('Erreur lors du chargement du brouillon');
                    setStep('GUIDELINES_PROMPT');
                })
                .finally(() => setLoading(false));
        }
    }, [existingDraftId]);

    async function createDraftReport() {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch('/api/incidents', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    vehicleId: vehicle.id,
                    tripId: tripId || null,
                    reservationId: reservationId || null,
                    status: 'DRAFT',
                }),
            });
            const data = await res.json();
            if (res.ok) {
                setReportId(data.id);
                return data.id;
            } else {
                setError(data.error || 'Erreur lors de la création du rapport');
            }
        } catch (err) {
            console.error(err);
            setError('Erreur de connexion');
        } finally {
            setLoading(false);
        }
        return null;
    }

    async function handleStartDeclaration() {
        const id = await createDraftReport();
        if (id) setStep('TYPE_SELECTION');
    }

    async function handleTypeSelect(type: 'FLASH' | 'ACCIDENT') {
        if (!reportId) return;

        try {
            await fetch(`/api/incidents/${reportId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ type }),
            });
            setSelectedType(type);
            setStep(type === 'FLASH' ? 'FORM_FLASH' : 'FORM_ACCIDENT');
        } catch (err) {
            console.error(err);
            setError('Erreur lors de la sélection du type');
        }
    }

    async function saveForm(isFinal: boolean = false) {
        if (!reportId) return;
        setSubmitting(true);
        setError(null);

        try {
            const type = selectedType;

            // Upload photos if any and not already uploaded
            let driveFolderId = null;
            if ((photosDamages.length > 0 || photosReport.length > 0) && isFinal) {
                const allPhotos = [...photosDamages, ...photosReport];
                const uploadResult = await uploadMediaSafely({
                    files: allPhotos,
                    type: 'incident-photos',
                    vehicleId: vehicle.id,
                });

                if (uploadResult.success) {
                    driveFolderId = uploadResult.folderId;
                } else {
                    setError(uploadResult.error || 'Erreur lors de l\'upload des photos d\'incident.');
                    setSubmitting(false);
                    return;
                }
            }

            const res = await fetch(`/api/incidents/${reportId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...commonData,
                    flashDetails: flashDetails,
                    accidentDetails: type === 'ACCIDENT' ? accidentDetails : null,
                    damages,
                    victims,
                    actions,
                    context,
                    status: isFinal ? 'SUBMITTED' : 'DRAFT',
                    driveFolderId: driveFolderId || undefined,
                }),
            });

            if (res.ok) {
                if (isFinal) {
                    // Start PDF generation
                    const pdfRes = await fetch(`/api/incidents/${reportId}/pdf`);
                    if (pdfRes.ok) {
                        const blob = await pdfRes.blob();
                        const url = window.URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `incident-report-${reportId}.pdf`;
                        a.click();
                        window.URL.revokeObjectURL(url);
                    }
                    onSuccess?.(reportId);
                    onClose();
                } else {
                    setStep('SUMMARY');
                }
            } else {
                const d = await res.json();
                setError(d.error || 'Erreur lors de la sauvegarde');
            }
        } catch (err) {
            console.error(err);
            setError('Erreur de connexion');
        } finally {
            setSubmitting(false);
        }
    }

    const titles: Record<Step, { icon: LucideIcon; text: string }> = {
        GUIDELINES_PROMPT: { icon: Siren, text: 'Déclarer un incident' },
        GUIDELINES_VIEW: { icon: ClipboardList, text: 'Consignes incident' },
        TYPE_SELECTION: { icon: Siren, text: 'Type d\'incident' },
        FORM_FLASH: { icon: Cctv, text: 'Flash Radar' },
        FORM_ACCIDENT: { icon: Car, text: 'Accident / Incident' },
        SUMMARY: { icon: FileText, text: 'Récapitulatif' },
    };
    const { icon: TitleIcon, text: titleText } = titles[step];

    return (
        <div className="modal-overlay" onClick={onClose} style={{ zIndex: 10001 }}>
            <div className="modal" role="dialog" aria-modal="true" style={{ maxWidth: step.startsWith('FORM') || step === 'SUMMARY' ? '800px' : '500px' }} onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2 className="modal-title">
                        <TitleIcon size={18} aria-hidden="true" />
                        {titleText}
                    </h2>
                    <button className="modal-close" onClick={onClose} aria-label="Fermer la modale"><X size={20} aria-hidden="true" /></button>
                </div>

                <div className={`modal-body ${styles.corps}`}>
                    {error && (
                        <div role="alert" className={`alerte danger ${styles.message}`}>
                            <CircleX size={18} aria-hidden="true" />
                            <span>{error}</span>
                        </div>
                    )}

                    {step === 'GUIDELINES_PROMPT' && (
                        <div>
                            <p className={styles.texte}>
                                Vous allez déclarer un incident sur le véhicule <strong>{vehicle.name}</strong>.
                            </p>
                            <p>Souhaitez-vous consulter les consignes à suivre en cas d&apos;incident ?</p>
                        </div>
                    )}

                    {step === 'GUIDELINES_VIEW' && <IncidentGuidelines />}

                    {step === 'TYPE_SELECTION' && (
                        <div className={styles.typeGrille}>
                            <button className={styles.typeCarte} onClick={() => handleTypeSelect('ACCIDENT')}>
                                <Car size={32} aria-hidden="true" />
                                <div>
                                    <div className={styles.typeTitre}>Accident / Incident de circulation</div>
                                    <div className={styles.texteSourd}>Collision, accrochage, bris de glace...</div>
                                </div>
                            </button>
                            <button className={styles.typeCarte} onClick={() => handleTypeSelect('FLASH')}>
                                <Cctv size={32} aria-hidden="true" />
                                <div>
                                    <div className={styles.typeTitre}>Flash radar / Infraction</div>
                                    <div className={styles.texteSourd}>Excès de vitesse, feu rouge...</div>
                                </div>
                            </button>
                        </div>
                    )}

                    {step === 'FORM_FLASH' && (
                        <div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">Date et Heure</label>
                                    <input type="datetime-local" className="form-input" value={commonData.occurredAt} onChange={e => setCommonData({ ...commonData, occurredAt: e.target.value })} />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Lieu</label>
                                    <input type="text" className="form-input" placeholder="Ville, rue, PK..." value={commonData.location} onChange={e => setCommonData({ ...commonData, location: e.target.value })} />
                                </div>
                            </div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">N° Fiche Inter</label>
                                    <input type="text" className="form-input" value={flashDetails.ficheInter} onChange={e => setFlashDetails({ ...flashDetails, ficheInter: e.target.value })} />
                                </div>
                                <div className={`form-group ${styles.caseAlignee}`}>
                                    <label className={styles.case}>
                                        <input type="checkbox" checked={flashDetails.horsSamu} onChange={e => setFlashDetails({ ...flashDetails, horsSamu: e.target.checked })} />
                                        <span>Hors départ Samu/BSPP</span>
                                    </label>
                                </div>
                            </div>
                        </div>
                    )}

                    {step === 'FORM_ACCIDENT' && (
                        <div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">Date et Heure</label>
                                    <input type="datetime-local" className="form-input" value={commonData.occurredAt} onChange={e => setCommonData({ ...commonData, occurredAt: e.target.value })} />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Lieu</label>
                                    <input type="text" className="form-input" placeholder="Arrondissement, type de voie..." value={commonData.location} onChange={e => setCommonData({ ...commonData, location: e.target.value })} />
                                </div>
                            </div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">N° Fiche Inter</label>
                                    <input type="text" className="form-input" value={flashDetails.ficheInter} onChange={e => setFlashDetails({ ...flashDetails, ficheInter: e.target.value })} />
                                </div>
                                <div className={`form-group ${styles.caseAlignee}`}>
                                    <label className={styles.case}>
                                        <input type="checkbox" checked={flashDetails.horsSamu} onChange={e => setFlashDetails({ ...flashDetails, horsSamu: e.target.checked })} />
                                        <span>Hors départ Samu/BSPP</span>
                                    </label>
                                </div>
                            </div>
                            <h3 className={styles.sectionTitre}>Zones de choc</h3>
                            <div className={styles.schemas}>
                                <VehicleInteractiveSVG
                                    title="Véhicule CRF"
                                    selectedZones={accidentDetails.crfZones}
                                    onZoneClick={z => setAccidentDetails(prev => ({
                                        ...prev,
                                        crfZones: prev.crfZones.includes(z) ? prev.crfZones.filter(x => x !== z) : [...prev.crfZones, z]
                                    }))}
                                />
                                {damages.thirdParty && (
                                    <VehicleInteractiveSVG
                                        title="Véhicule Tiers"
                                        selectedZones={accidentDetails.thirdPartyZones}
                                        onZoneClick={z => setAccidentDetails(prev => ({
                                            ...prev,
                                            thirdPartyZones: prev.thirdPartyZones.includes(z) ? prev.thirdPartyZones.filter(x => x !== z) : [...prev.thirdPartyZones, z]
                                        }))}
                                    />
                                )}
                            </div>

                            <h3 className={styles.sectionTitre}>Dégâts matériels</h3>
                            <div className={styles.cases}>
                                <label className={styles.case}><input type="checkbox" checked={damages.crf} onChange={e => setDamages({ ...damages, crf: e.target.checked })} /> <span>Véhicule CRF</span></label>
                                <label className={styles.case}><input type="checkbox" checked={damages.thirdParty} onChange={e => setDamages({ ...damages, thirdParty: e.target.checked })} /> <span>Véhicule Tiers</span></label>
                                <label className={styles.case}><input type="checkbox" checked={damages.urban} onChange={e => setDamages({ ...damages, urban: e.target.checked })} /> <span>Mobilier urbain</span></label>
                                <label className={styles.case}><input type="checkbox" checked={damages.person} onChange={e => setDamages({ ...damages, person: e.target.checked })} /> <span>Personne</span></label>
                            </div>

                            <h3 className={styles.sectionTitre}>Victimes</h3>
                            <div className={styles.cases}>
                                <label className={styles.case}><input type="checkbox" checked={victims.crf} onChange={e => setVictims({ ...victims, crf: e.target.checked })} /> <span>Victime CRF</span></label>
                                <label className={styles.case}><input type="checkbox" checked={victims.thirdParty} onChange={e => setVictims({ ...victims, thirdParty: e.target.checked })} /> <span>Victime Tiers</span></label>
                                {(victims.crf || victims.thirdParty) && (
                                    <label className={styles.case} style={{ color: 'var(--danger-texte)' }}><input type="checkbox" checked={victims.severity} onChange={e => setVictims({ ...victims, severity: e.target.checked })} /> <span>Urgence absolue / Grave</span></label>
                                )}
                            </div>

                            <h3 className={styles.sectionTitre}>Actions et Contexte</h3>
                            <div className={styles.cases}>
                                <label className={styles.case}><input type="checkbox" checked={actions.emergencyCalled} onChange={e => setActions({ ...actions, emergencyCalled: e.target.checked })} /> <span>Appel 15/18/17</span></label>
                                <label className={styles.case}><input type="checkbox" checked={actions.onyxContacted} onChange={e => setActions({ ...actions, onyxContacted: e.target.checked })} /> <span>Contact Onyx</span></label>
                                <label className={styles.case}><input type="checkbox" checked={actions.reportMade} onChange={e => setActions({ ...actions, reportMade: e.target.checked })} /> <span>Constat effectué</span></label>
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label className={styles.case}><input type="checkbox" checked={context.vehicleStopped} onChange={e => setContext({ ...context, vehicleStopped: e.target.checked })} /> <span>Véhicule arrêté / Stationné</span></label>
                                </div>
                                {!context.vehicleStopped && (
                                    <div className="form-group">
                                        <select className="form-select" value={context.motion} onChange={e => setContext({ ...context, motion: e.target.value as 'forward' | 'backward' })}>
                                            <option value="forward">En marche avant</option>
                                            <option value="backward">En marche arrière</option>
                                        </select>
                                    </div>
                                )}
                            </div>

                            <div className="form-group">
                                <label className="form-label">Description précise des dégâts</label>
                                <textarea className="form-textarea" value={commonData.description} onChange={e => setCommonData({ ...commonData, description: e.target.value })} placeholder="Précisez les dégâts visibles..." />
                            </div>

                            <div className="form-group">
                                <label className="form-label">Rétrospection</label>
                                <textarea className="form-textarea" value={commonData.retrospection} onChange={e => setCommonData({ ...commonData, retrospection: e.target.value })} placeholder="Comment auriez-vous pu éviter cet incident ?" />
                            </div>

                            <h3 className={styles.sectionTitre}>Photos</h3>
                            <div className={styles.photosGroupe}>
                                <PhotoPicker
                                    className={`${styles.photos} ${photosDamages.length > 0 ? styles.photosFaites : ''}`}
                                    label="Photos des dégâts"
                                    photos={photosDamages}
                                    onPhotosChange={setPhotosDamages}
                                    maxSizeMB={15}
                                    maxTotalSizeMB={150}
                                />
                                {actions.reportMade && (
                                    <PhotoPicker
                                        className={`${styles.photos} ${photosReport.length > 0 ? styles.photosFaites : ''}`}
                                        label="Photo du constat"
                                        photos={photosReport}
                                        onPhotosChange={setPhotosReport}
                                        maxSizeMB={15}
                                        maxTotalSizeMB={150}
                                    />
                                )}
                            </div>
                        </div>
                    )}

                    {step === 'SUMMARY' && (
                        <div>
                            <dl className={styles.faits}>
                                <div><dt>Type</dt><dd>{selectedType === 'FLASH' ? 'Flash radar' : 'Accident / Incident de circulation'}</dd></div>
                                <div><dt>Date</dt><dd>{commonData.occurredAt.replace('T', ' ')}</dd></div>
                                <div><dt>Lieu</dt><dd>{commonData.location}</dd></div>
                                {(selectedType === 'FLASH' || flashDetails.ficheInter) && (
                                    <>
                                        <div><dt>N° Fiche Inter</dt><dd>{flashDetails.ficheInter || '—'}</dd></div>
                                        <div><dt>Hors Samu/BSPP</dt><dd>{flashDetails.horsSamu ? 'Oui' : 'Non'}</dd></div>
                                    </>
                                )}
                            </dl>

                            {selectedType === 'ACCIDENT' && (
                                <dl className={styles.faits}>
                                    <div><dt>Zones CRF</dt><dd>{accidentDetails.crfZones.join(', ') || 'Aucune'}</dd></div>
                                    {damages.thirdParty && (
                                        <div><dt>Zones Tiers</dt><dd>{accidentDetails.thirdPartyZones.join(', ') || 'Aucune'}</dd></div>
                                    )}
                                    <div><dt>Dégâts</dt><dd>{[
                                        damages.crf && 'CRF',
                                        damages.thirdParty && 'Tiers',
                                        damages.urban && 'Urbain',
                                        damages.person && 'Personne'
                                    ].filter(Boolean).join(', ') || 'Aucun'}</dd></div>
                                    <div><dt>Victimes</dt><dd>{victims.crf || victims.thirdParty ? (
                                        `${[victims.crf && 'CRF', victims.thirdParty && 'Tiers'].filter(Boolean).join(', ')} ${victims.severity ? '(Grave)' : '(Léger)'}`
                                    ) : 'Aucune'}</dd></div>
                                    <div><dt>Actions</dt><dd>{[
                                        actions.emergencyCalled && 'Appel 15/18/17',
                                        actions.onyxContacted && 'Contact Onyx',
                                        actions.reportMade && 'Constat effectué'
                                    ].filter(Boolean).join(', ') || 'Aucune'}</dd></div>
                                    <div><dt>Contexte</dt><dd>{context.vehicleStopped ? 'À l\'arrêt' : `En mouvement (${context.motion === 'forward' ? 'AV' : 'AR'})`}</dd></div>
                                </dl>
                            )}

                            <h3 className={styles.sectionTitre}>Description</h3>
                            <div className={`${styles.recapTexte} ${styles.message}`}>{commonData.description || 'N/A'}</div>

                            {commonData.retrospection && (
                                <>
                                    <h3 className={styles.sectionTitre}>Rétrospection</h3>
                                    <div className={`${styles.recapTexte} ${styles.message}`}>{commonData.retrospection}</div>
                                </>
                            )}

                            <p className={styles.texteSourd}>Veuillez vérifier les informations avant de valider. Un rapport PDF sera généré et téléchargé automatiquement.</p>
                        </div>
                    )}
                </div>

                <div className="modal-footer">
                    {step === 'GUIDELINES_PROMPT' && (
                        <>
                            <button className="btn btn-secondary" onClick={onClose}>Annuler</button>
                            <button className="btn btn-secondary" onClick={() => setStep('GUIDELINES_VIEW')}>Oui, voir les consignes</button>
                            <button className="btn btn-primary" onClick={handleStartDeclaration} disabled={loading}>{loading ? '...' : 'Non, déclarer directement'}</button>
                        </>
                    )}
                    {step === 'GUIDELINES_VIEW' && (
                        <>
                            <button className="btn btn-secondary" onClick={() => setStep('GUIDELINES_PROMPT')}>Retour</button>
                            <button className="btn btn-secondary" onClick={onClose}>Annuler</button>
                            <button className="btn btn-primary" onClick={handleStartDeclaration} disabled={loading}>{loading ? '...' : <><Siren size={16} aria-hidden="true" />Déclarer l&apos;incident</>}</button>
                        </>
                    )}
                    {step === 'TYPE_SELECTION' && (
                        <>
                            <button className="btn btn-secondary" onClick={() => setStep('GUIDELINES_PROMPT')}>Retour</button>
                            <button className="btn btn-secondary" onClick={onClose}>Fermer</button>
                        </>
                    )}
                    {(step === 'FORM_FLASH' || step === 'FORM_ACCIDENT') && (
                        <>
                            <button className="btn btn-secondary" onClick={() => setStep('TYPE_SELECTION')}>Retour</button>
                            <button className="btn btn-primary" onClick={() => saveForm(false)} disabled={submitting}>{submitting ? '...' : 'Suivant'}</button>
                        </>
                    )}
                    {step === 'SUMMARY' && (
                        <>
                            <button className="btn btn-secondary" onClick={() => setStep(selectedType === 'FLASH' ? 'FORM_FLASH' : 'FORM_ACCIDENT')}>Modifier</button>
                            <button className="btn btn-primary" onClick={() => saveForm(true)} disabled={submitting}>{submitting ? '...' : 'Valider et Générer PDF'}</button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
