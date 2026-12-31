'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Check, CircleX, History, Lock } from 'lucide-react';
import { SUPPLY_CATEGORIES, type SupplyCategory } from '@/lib/mission-supplies';
import Step0ULSelection from './steps/Step0ULSelection';
import Step1General from './steps/Step1General';
import StepInterventionBreakdown from './steps/StepInterventionBreakdown';
import Step2Vehicle, { type CrewEndpoints, type StoredCrewOption } from './steps/Step2Vehicle';
import Step3Supplies from './steps/Step3Supplies';
import Step4Oxygen from './steps/Step4Oxygen';
import Step5Team from './steps/Step5Team';
import Step6Incidents from './steps/Step6Incidents';
import Step7SignedReport, { type SignedReportMode } from './steps/Step7SignedReport';
import type { ReportSignatures } from './steps/SignedReportAppPanel';
import type { SignatureData } from '@/components/expenses/ElectronicSignatureModal';
import Step8Photos from './steps/Step8Photos';
import Step9Comment from './steps/Step9Comment';
import styles from './MissionWizard.module.css';
import MarineApprovedOverlay from '@/components/ui/MarineApprovedOverlay';
import { uploadMediaSafely } from '@/lib/imageCompression';
import {
    clearDraft,
    loadDraft,
    loadDraftFiles,
    missionDraftKey,
    normalizeDraftFormData,
    saveDraft,
    saveDraftFiles,
} from '@/lib/missionDraft';

export interface MissionFormData {
    /** UL de rattachement du poste — exclusif avec `selected_dt_code`. */
    selected_ul_id: string | null;
    /** Code DT de rattachement (ex. « DT 75 ») — exclusif avec `selected_ul_id`. */
    selected_dt_code: string | null;
    mission_type: 'RESEAU' | 'DPS' | 'PAPS';
    mission_name: string;
    mission_date: string;
    location: string;
    volunteers: string;
    pegass_ok: boolean;
    vehicle_ids: string[];
    driver_ids: string[];
    victim_count: number;
    presence_ul: boolean | null;
    team_dynamics: 'BIEN' | 'PLUTOT_BIEN' | 'PEUT_MIEUX' | 'SUJET' | null;
    all_found_place: boolean | null;
    member_difficulties: boolean | null;
    free_comment: string | null;
    mission_comment: string | null;
    had_acr: boolean;
    had_hemorrhage: boolean;
    had_complex_care: boolean;
    needs_followup: boolean;
    /** Accident survenu à un bénévole pendant la mission. */
    volunteer_accident: boolean;
    /** Description de l'accident — obligatoire si `volunteer_accident`, vidée sinon. */
    volunteer_accident_details: string;
    /** Répartition du total d'interventions par type de prise en charge — clé = catégorie. */
    intervention_types: Record<string, number>;
    /** Répartition du total d'interventions par nature clinique — clé = catégorie. */
    intervention_natures: Record<string, number>;
    /** Horaires « HH:MM » (DPS / PAPS) — chaîne vide = non renseigné. */
    start_time: string;
    end_time: string;
    arrival_time: string;
    departure_time: string;
    /** Responsable de la mission (pré-rempli avec le soumetteur) et son téléphone. */
    mission_lead_name: string;
    mission_lead_phone: string;
    /** Rapport signé dans l'appli : observations et organisateur (aussi modifiables en édition). */
    crf_observations: string;
    organizer_observations: string;
    organizer_name: string;
    organizer_function: string;
    /** DPS / PAPS : comment le rapport signé est fourni. `null` = rapport existant (édition) ou Réseaux. */
    signed_report_mode: SignedReportMode | null;
}

const INITIAL_FORM: MissionFormData = {
    selected_ul_id: null,
    selected_dt_code: null,
    mission_type: 'RESEAU',
    mission_name: '',
    mission_date: new Date().toISOString().slice(0, 10),
    location: '',
    volunteers: '',
    pegass_ok: true,
    vehicle_ids: [],
    driver_ids: [],
    victim_count: 0,
    presence_ul: null,
    team_dynamics: null,
    all_found_place: null,
    member_difficulties: null,
    free_comment: null,
    mission_comment: null,
    had_acr: false,
    had_hemorrhage: false,
    had_complex_care: false,
    needs_followup: false,
    volunteer_accident: false,
    volunteer_accident_details: '',
    intervention_types: {},
    intervention_natures: {},
    start_time: '',
    end_time: '',
    arrival_time: '',
    departure_time: '',
    mission_lead_name: '',
    mission_lead_phone: '',
    crf_observations: '',
    organizer_observations: '',
    organizer_name: '',
    organizer_function: '',
    signed_report_mode: 'PHOTO',
};

/** Partie « texte » du brouillon, gardée dans localStorage (les fichiers vont dans IndexedDB). */
interface WizardDraft {
    step: number;
    formData: MissionFormData;
    supplies: Record<string, number>;
}

function toApiSignature(sig: SignatureData) {
    return { image: sig.image, signed_at: sig.date, name: sig.name, function_title: sig.functionTitle ?? null };
}

function initialFormFor(lockedUlId?: string): MissionFormData {
    return lockedUlId ? { ...INITIAL_FORM, selected_ul_id: lockedUlId } : INITIAL_FORM;
}

interface MissionWizardProps {
    currentUserId?: string;
    currentUserName?: string;
    /** Name of the submitter's home UL — used to label the "Présence UL ?" toggle in Step5Team */
    currentUserUlName?: string;
    /** Verrouillage du rattachement (accès par QR code d'UL) : l'étape « UL / DT »
     *  disparaît et le rapport part sur CETTE UL, sans que l'utilisateur puisse en changer. */
    lockedUlId?: string;
    lockedUlName?: string;
    /** Route de soumission — la variante QR poste sur `/api/qr-ul/[token]/mission-report`,
     *  qui n'applique PAS le filtre de rôles de `/api/missions`. */
    submitEndpoint?: string;
    /** Sources des listes de l'étape « Équipage » — la variante QR lit les véhicules de
     *  l'UL du QR et les chauffeurs via des routes ouvertes à tout compte. */
    crewEndpoints?: CrewEndpoints;
    /** Mode édition d'un rapport déjà envoyé : formulaire pré-rempli, envoi en PATCH
     *  sur `/api/missions/[id]`, sans étapes UL / DT, rapport signé ni photos (non
     *  modifiables après envoi) et sans brouillon local. */
    edit?: {
        reportId: string;
        formData: MissionFormData;
        supplies: Record<string, number>;
        /** Véhicules / conducteurs enregistrés, conservés même absents des listes. */
        storedVehicles?: StoredCrewOption[];
        storedDrivers?: StoredCrewOption[];
    };
    onSuccess: (id: string) => void;
}

export default function MissionWizard({
    currentUserId,
    currentUserName,
    currentUserUlName,
    lockedUlId,
    lockedUlName,
    submitEndpoint = '/api/missions',
    crewEndpoints,
    edit,
    onSuccess,
}: MissionWizardProps) {
    const isEdit = Boolean(edit);
    const router = useRouter();
    const pathname = usePathname();
    // Brouillon (issue #134) : sur Android, l'appareil photo peut faire tuer
    // l'onglet ; au rechargement on reprend la saisie là où elle en était.
    // Le wizard n'est jamais rendu côté serveur (les deux pages attendent un
    // état client avant de l'afficher), la lecture synchrone est donc sûre.
    const draftKey = missionDraftKey(submitEndpoint, currentUserId);
    // En édition, pas de brouillon : le formulaire part toujours du rapport enregistré.
    const [restoredDraft] = useState<WizardDraft | null>(() =>
        typeof window === 'undefined' || edit ? null : loadDraft<WizardDraft>(draftKey)
    );
    const [step, setStep] = useState(restoredDraft?.step ?? 1);
    const [formData, setFormData] = useState<MissionFormData>(() => {
        if (edit) return { ...INITIAL_FORM, ...edit.formData };
        if (!restoredDraft) return initialFormFor(lockedUlId);
        const restored = normalizeDraftFormData(INITIAL_FORM, restoredDraft.formData as unknown as Record<string, unknown>);
        // Le rattachement verrouillé par le QR prime toujours sur le brouillon.
        return lockedUlId ? { ...restored, selected_ul_id: lockedUlId, selected_dt_code: null } : restored;
    });
    const [supplies, setSupplies] = useState<Record<string, number>>(edit?.supplies ?? restoredDraft?.supplies ?? {});
    const [signedReportFile, setSignedReportFile] = useState<File | null>(null);
    const [photos, setPhotos] = useState<File[]>([]);
    // Signatures du mode « signé dans l'appli » : jamais gardées dans le brouillon.
    const [signatures, setSignatures] = useState<ReportSignatures>({ team: null, organizer: null });
    const [draftRestored, setDraftRestored] = useState(restoredDraft !== null);
    // Tant que les fichiers du brouillon n'ont pas été relus, ne pas les écraser
    // avec l'état vide du montage.
    const [draftFilesLoaded, setDraftFilesLoaded] = useState(false);
    const submittedRef = useRef(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showSuccessAnimation, setShowSuccessAnimation] = useState(false);
    const [successMissionId, setSuccessMissionId] = useState<string | null>(null);

    // Rapport signé et photos ne se modifient pas après envoi : étapes absentes en édition.
    const showReportStep = !isEdit && (formData.mission_type === 'DPS' || formData.mission_type === 'PAPS');
    const allExternalVehicles = formData.vehicle_ids.length > 0 && formData.vehicle_ids.every(id => id.startsWith('EXTERNAL_'));

    const activeSteps = [
        // Verrouillée par le QR : l'étape n'a plus rien à demander, et la laisser
        // visible permettrait de choisir une AUTRE structure que celle scannée —
        // que le serveur écraserait de toute façon.
        // En édition, le rattachement n'est pas modifiable.
        ...(lockedUlId || isEdit ? [] : ['UL / DT']),
        'Général',
        ...(formData.victim_count >= 1 ? ['Répartition interventions'] : []),
        'Équipage',
        ...(!allExternalVehicles ? ['Matériel', 'Oxygène'] : []),
        'Équipe',
        'Incidents',
        ...(showReportStep ? ['Rapport signé'] : []),
        'Commentaire',
        ...(isEdit ? [] : ['Photos']),
    ];

    // Ensure step index is not out of bounds if activeSteps length decreases
    const currentStepIndex = Math.min(step, activeSteps.length);
    const currentStepLabel = activeSteps[currentStepIndex - 1];

    // Relecture des fichiers du brouillon (asynchrone : IndexedDB).
    useEffect(() => {
        if (isEdit) return;
        let cancelled = false;
        loadDraftFiles(draftKey).then(files => {
            if (cancelled) return;
            if (files) {
                if (files.signedReport) setSignedReportFile(prev => prev ?? files.signedReport);
                if (files.photos.length > 0) setPhotos(prev => (prev.length > 0 ? prev : files.photos));
                setDraftRestored(true);
            }
            setDraftFilesLoaded(true);
        });
        return () => { cancelled = true; };
    }, [draftKey, isEdit]);

    // Sauvegarde des champs à chaque modification. Un formulaire encore vierge
    // n'est pas sauvegardé, pour ne pas annoncer un « brouillon » vide à la
    // prochaine ouverture.
    useEffect(() => {
        if (isEdit || submittedRef.current) return;
        const pristine = step === 1
            && Object.keys(supplies).length === 0
            && JSON.stringify(formData) === JSON.stringify(initialFormFor(lockedUlId));
        if (pristine) {
            try { window.localStorage.removeItem(draftKey); } catch { /* ignoré */ }
            return;
        }
        saveDraft<WizardDraft>(draftKey, { step, formData, supplies });
    }, [draftKey, step, formData, supplies, lockedUlId, isEdit]);

    // Sauvegarde du rapport signé et des photos.
    useEffect(() => {
        if (isEdit || !draftFilesLoaded || submittedRef.current) return;
        void saveDraftFiles(draftKey, { signedReport: signedReportFile, photos });
    }, [draftKey, draftFilesLoaded, signedReportFile, photos, isEdit]);

    function handleDiscardDraft() {
        void clearDraft(draftKey);
        setFormData(initialFormFor(lockedUlId));
        setSupplies({});
        setSignedReportFile(null);
        setSignatures({ team: null, organizer: null });
        setPhotos([]);
        setStep(1);
        setError(null);
        setUploadError(null);
        setDraftRestored(false);
    }

    function patchFormData(patch: Partial<MissionFormData>) {
        setFormData(prev => {
            const next = { ...prev, ...patch };
            // Responsable de la mission : pré-rempli avec le soumetteur au passage en DPS / PAPS, modifiable.
            if (patch.mission_type && patch.mission_type !== 'RESEAU' && !next.mission_lead_name.trim() && currentUserName) {
                next.mission_lead_name = currentUserName;
            }
            return next;
        });
    }

    function handleSupplyChange(key: string, qty: number) {
        setSupplies(prev => ({ ...prev, [key]: qty }));
    }

    function handleInterventionTypeChange(category: string, qty: number) {
        setFormData(prev => ({ ...prev, intervention_types: { ...prev.intervention_types, [category]: qty } }));
    }

    function handleInterventionNatureChange(category: string, qty: number) {
        setFormData(prev => ({ ...prev, intervention_natures: { ...prev.intervention_natures, [category]: qty } }));
    }

    /** Somme d'une grille de répartition (les catégories non saisies valent 0). */
    function breakdownTotal(values: Record<string, number>): number {
        return Object.values(values).reduce((acc, qty) => acc + (qty || 0), 0);
    }

    function validateStep(s: number): string | null {
        const label = activeSteps[s - 1];
        if (label === 'UL / DT') {
            if (!formData.selected_ul_id && !formData.selected_dt_code) {
                return 'Veuillez sélectionner l\'UL ou la Direction Territoriale qui héberge le poste.';
            }
        }
        if (label === 'Général') {
            if (!formData.mission_type) return 'Veuillez sélectionner un type de mission.';
            if (!formData.mission_name.trim()) return 'Le nom de la mission est requis.';
            if (!formData.mission_date) return 'La date est requise.';
            if (!formData.location.trim()) return 'Le lieu est requis.';
        }
        if (label === 'Répartition interventions') {
            const modeTotal = breakdownTotal(formData.intervention_types);
            const natureTotal = breakdownTotal(formData.intervention_natures);
            if (modeTotal !== formData.victim_count) {
                return `La répartition par type doit totaliser ${formData.victim_count} intervention${formData.victim_count > 1 ? 's' : ''} (actuellement ${modeTotal}).`;
            }
            if (natureTotal !== formData.victim_count) {
                return `La répartition par nature doit totaliser ${formData.victim_count} intervention${formData.victim_count > 1 ? 's' : ''} (actuellement ${natureTotal}).`;
            }
        }
        if (label === 'Équipage') {
            if (!formData.pegass_ok && !formData.volunteers.trim()) return 'Veuillez renseigner les bénévoles présents (requis si inscriptions Pegass non à jour).';
        }
        if (label === 'Incidents') {
            if (formData.volunteer_accident && !formData.volunteer_accident_details.trim()) {
                return 'Décrivez l\'accident survenu au bénévole.';
            }
        }
        if (label === 'Rapport signé') {
            const mode = formData.signed_report_mode;
            if (mode === 'PHOTO' && !signedReportFile) return 'Le rapport signé est obligatoire. Veuillez photographier ou importer le document.';
            if (mode === 'APP') {
                const missing = [
                    formData.start_time, formData.end_time, formData.arrival_time, formData.departure_time,
                    formData.mission_lead_name.trim(), formData.mission_lead_phone.trim(),
                ].some(v => !v);
                if (missing) return 'Pour signer dans l\u2019appli, renseignez les horaires, le responsable de la mission et son téléphone (étape Général).';
                if (!formData.organizer_name.trim() || !formData.organizer_function.trim()) return 'Renseignez le nom et la fonction de l\u2019organisateur.';
                if (!signatures.team) return 'La signature du responsable de l\u2019équipe est requise.';
                if (!signatures.organizer) return 'La signature de l\u2019organisateur est requise.';
            }
        }
        return null;
    }

    function handleNext() {
        const err = validateStep(currentStepIndex);
        if (err) { setError(err); return; }
        setError(null);
        setStep(s => Math.min(activeSteps.length, s + 1));
    }

    function handleBack() {
        setError(null);
        setStep(s => Math.max(1, s - 1));
    }

    async function handleSubmit() {
        // Revalide tout le parcours : un brouillon restauré (ou une perte de
        // fichier) ne doit pas laisser partir un rapport DPS/PAPS sans rapport signé.
        for (let s = 1; s <= activeSteps.length; s++) {
            const err = validateStep(s);
            if (err) {
                setStep(s);
                setError(err);
                return;
            }
        }

        setSubmitting(true);
        setError(null);
        setUploadError(null);

        // Build supplies array from the flat supplies map
        const suppliesArr = SUPPLY_CATEGORIES.flatMap((cat: SupplyCategory) =>
            Object.entries(supplies)
                .filter(([key]) => key.startsWith(`${cat}__`))
                .map(([key, qty]) => ({
                    category: cat,
                    item_name: key.slice(`${cat}__`.length),
                    quantity_used: qty,
                }))
        );

        // Répartition des interventions : seules les cases > 0 sont envoyées.
        // À 0 intervention les deux tableaux partent vides (invariant côté API).
        const toInterventionArr = (values: Record<string, number>) =>
            formData.victim_count >= 1
                ? Object.entries(values)
                    .filter(([, qty]) => qty > 0)
                    .map(([category, quantity]) => ({ category, quantity }))
                : [];
        const interventionTypesArr = toInterventionArr(formData.intervention_types);
        const interventionNaturesArr = toInterventionArr(formData.intervention_natures);
        // Description d'accident : envoyée seulement si l'accident est déclaré.
        const accidentDetails = formData.volunteer_accident ? formData.volunteer_accident_details : null;

        // Champs DPS / PAPS : chaîne vide → null ; tout à null pour Réseaux (ignorés côté serveur).
        const dps = formData.mission_type !== 'RESEAU';
        const textOrNull = (v: string) => (dps && v.trim() ? v.trim() : null);
        const dpsFields = {
            start_time: textOrNull(formData.start_time),
            end_time: textOrNull(formData.end_time),
            arrival_time: textOrNull(formData.arrival_time),
            departure_time: textOrNull(formData.departure_time),
            mission_lead_name: textOrNull(formData.mission_lead_name),
            mission_lead_phone: textOrNull(formData.mission_lead_phone),
            crf_observations: textOrNull(formData.crf_observations),
            organizer_observations: textOrNull(formData.organizer_observations),
            organizer_name: textOrNull(formData.organizer_name),
            organizer_function: textOrNull(formData.organizer_function),
        };
        const mode = showReportStep ? formData.signed_report_mode : null;

        if (edit) {
            await submitEdit(edit.reportId, {
                ...formData,
                ...dpsFields,
                volunteer_accident_details: accidentDetails,
                supplies: suppliesArr,
                intervention_types: interventionTypesArr,
                intervention_natures: interventionNaturesArr,
            });
            return;
        }

        // Mode photo : upload du rapport papier signé
        let signedReportDriveId: string | null = null;
        if (mode === 'PHOTO' && signedReportFile) {
            const uploadResult = await uploadMediaSafely({
                files: [signedReportFile],
                type: 'mission-report-photo',
                ulId: formData.selected_ul_id,
                name: formData.mission_name,
            });

            if (!uploadResult.success) {
                setUploadError(uploadResult.error || 'Erreur lors de l\'upload du rapport signé.');
                setSubmitting(false);
                return;
            }
            signedReportDriveId = uploadResult.fileIds[0] ?? null;
        }

        // Upload communication photos to Drive if any were selected
        let driveFolderId: string | null = null;
        if (photos.length > 0) {
            const uploadResult = await uploadMediaSafely({
                files: photos,
                type: 'mission-com-photos',
                ulId: formData.selected_ul_id,
                name: formData.mission_name,
            });

            if (!uploadResult.success) {
                setUploadError(uploadResult.error || 'Erreur lors de l\'upload des photos.');
                setSubmitting(false);
                return;
            }
            driveFolderId = uploadResult.folderId || null;
        }

        try {
            const res = await fetch(submitEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...formData,
                    ...dpsFields,
                    volunteer_accident_details: accidentDetails,
                    supplies: suppliesArr,
                    intervention_types: interventionTypesArr,
                    intervention_natures: interventionNaturesArr,
                    drive_folder_id: driveFolderId,
                    signed_report_drive_id: signedReportDriveId,
                    signed_report_mode: mode,
                    // Le serveur remplit le PDF modèle : seules les signatures voyagent.
                    app_report: mode === 'APP' && signatures.team && signatures.organizer
                        ? {
                            team_signature: toApiSignature(signatures.team),
                            organizer_signature: toApiSignature(signatures.organizer),
                        }
                        : null,
                }),
            });

            if (!res.ok) {
                // Session expirée pendant la saisie : un message d'erreur générique
                // laisserait le bénévole bloqué sur un formulaire rempli sans issue.
                // On le renvoie vers la connexion, puis sur CETTE page (classique
                // comme QR d'UL — le wizard est partagé par les deux parcours).
                if (res.status === 401) {
                    router.push(`/login?callbackUrl=${encodeURIComponent(pathname)}`);
                    return;
                }
                const data = await res.json();
                setError(data.error || 'Erreur lors de la soumission.');
                return;
            }

            const data = await res.json();
            submittedRef.current = true;
            // Mode démo (simulated) : on garde le vrai brouillon local.
            if (!data.simulated) void clearDraft(draftKey);
            // Mode démo : la réponse simulée n'a pas d'id ; la page décide où aller.
            setSuccessMissionId(data.id ?? '');
            // Show success animation only for Paris 18 UL — celle du POSTE choisi,
            // pas celle du soumetteur : c'est le rattachement du rapport qui compte.
            if (formData.selected_ul_id === 'ul-paris-18') {
                setShowSuccessAnimation(true);
            } else {
                onSuccess(data.id ?? '');
            }
        } catch {
            setError('Erreur réseau. Veuillez réessayer.');
        } finally {
            setSubmitting(false);
        }
    }

    /** Enregistrement d'une modification : PATCH, sans upload ni animation. */
    async function submitEdit(reportId: string, payload: Record<string, unknown>) {
        // `selected_ul_id` / `selected_dt_code` partent avec le formulaire mais sont
        // ignorés par l'API : le rattachement n'est jamais modifiable.
        try {
            const res = await fetch(`/api/missions/${reportId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                if (res.status === 401) {
                    router.push(`/login?callbackUrl=${encodeURIComponent(pathname)}`);
                    return;
                }
                const data = await res.json().catch(() => ({}));
                setError(data.error || 'Erreur lors de l\'enregistrement.');
                return;
            }
            submittedRef.current = true;
            onSuccess(reportId);
        } catch {
            setError('Erreur réseau. Veuillez réessayer.');
        } finally {
            setSubmitting(false);
        }
    }

    const isLastStep = currentStepIndex === activeSteps.length;

    return (
        <div className={styles.wizard}>
            {/* Step indicator: compact numbered-circle stepper, current step name shown once above it */}
            <h2 id="wizard-step-heading" className={styles.stepperHeading}>
                Étape {currentStepIndex} / {activeSteps.length} — {currentStepLabel}
            </h2>
            <ol className={styles.stepper} aria-labelledby="wizard-step-heading">
                {activeSteps.map((label, idx) => {
                    const stepNum = idx + 1;
                    const isActive = stepNum === currentStepIndex;
                    const isDone = stepNum < currentStepIndex;
                    const isLast = stepNum === activeSteps.length;
                    return (
                        <li key={label} className={styles.stepperItem}>
                            <span
                                className={`${styles.stepperCircle} ${isActive ? styles.stepperCircleActive : ''} ${isDone ? styles.stepperCircleDone : ''}`}
                                aria-current={isActive ? 'step' : undefined}
                            >
                                {isDone ? <Check size={14} aria-hidden="true" /> : stepNum}
                                <span className={styles.srOnly}>
                                    {`Étape ${stepNum} : ${label}${isActive ? ' (étape en cours)' : isDone ? ' (étape terminée)' : ''}`}
                                </span>
                            </span>
                            {!isLast && (
                                <span
                                    className={`${styles.stepperLine} ${isDone ? styles.stepperLineDone : ''}`}
                                    aria-hidden="true"
                                />
                            )}
                        </li>
                    );
                })}
            </ol>

            {draftRestored && (
                <div className={`alerte info ${styles.bannerWithAction}`} role="status">
                    <History size={18} aria-hidden="true" />
                    <span>
                        <strong>Brouillon restauré</strong> — votre saisie précédente a été récupérée.
                    </span>
                    <button type="button" className="btn btn-secondary" onClick={handleDiscardDraft} disabled={submitting}>
                        Recommencer
                    </button>
                </div>
            )}

            {error && (
                <div className={`alerte danger ${styles.banner}`} role="alert">
                    <CircleX size={18} aria-hidden="true" />
                    <span>{error}</span>
                </div>
            )}

            {/* Rattachement verrouillé par le QR code — affiché à la place de l'étape « UL / DT ». */}
            {lockedUlId && (
                <div className={`alerte neutre ${styles.banner}`}>
                    <Lock size={18} aria-hidden="true" />
                    <span>Rattaché à <strong>{lockedUlName ?? lockedUlId}</strong></span>
                </div>
            )}

            {/* Step content */}
            {currentStepLabel === 'UL / DT' && <Step0ULSelection data={formData} onChange={patchFormData} />}
            {currentStepLabel === 'Général' && <Step1General data={formData} onChange={patchFormData} />}
            {currentStepLabel === 'Répartition interventions' && (
                <StepInterventionBreakdown
                    victimCount={formData.victim_count}
                    interventionTypes={formData.intervention_types}
                    interventionNatures={formData.intervention_natures}
                    onTypeChange={handleInterventionTypeChange}
                    onNatureChange={handleInterventionNatureChange}
                />
            )}
            {currentStepLabel === 'Équipage' && <Step2Vehicle data={formData} onChange={patchFormData} currentUserId={currentUserId} currentUserName={currentUserName} endpoints={crewEndpoints} stored={edit ? { vehicles: edit.storedVehicles, drivers: edit.storedDrivers } : undefined} />}
            {currentStepLabel === 'Matériel' && <Step3Supplies supplies={supplies} onSupplyChange={handleSupplyChange} />}
            {currentStepLabel === 'Oxygène' && <Step4Oxygen supplies={supplies} onSupplyChange={handleSupplyChange} />}
            {currentStepLabel === 'Équipe' && <Step5Team data={formData} onChange={patchFormData} currentUserUlName={currentUserUlName} />}
            {currentStepLabel === 'Incidents' && <Step6Incidents data={formData} onChange={patchFormData} />}
            {currentStepLabel === 'Rapport signé' && (
                <Step7SignedReport
                    data={formData}
                    onChange={patchFormData}
                    file={signedReportFile}
                    onFileChange={setSignedReportFile}
                    signatures={signatures}
                    onSignaturesChange={patch => setSignatures(prev => ({ ...prev, ...patch }))}
                    signerName={currentUserName ?? ''}
                />
            )}
            {currentStepLabel === 'Commentaire' && (
                <Step9Comment data={formData} onChange={patchFormData} showReportFields={isEdit && formData.mission_type !== 'RESEAU' && formData.signed_report_mode === 'APP'} />
            )}
            {currentStepLabel === 'Photos' && <Step8Photos photos={photos} onPhotosChange={setPhotos} uploadError={uploadError} />}

            {/* Navigation */}
            <div className={styles.wizardNav}>
                {currentStepIndex > 1 ? (
                    <button type="button" className="btn btn-secondary" onClick={handleBack} disabled={submitting}>
                        Précédent
                    </button>
                ) : <span />}

                <div className={styles.wizardNavRight}>
                    {!isLastStep ? (
                        <button type="button" className="btn btn-primary" onClick={handleNext}>
                            Suivant
                        </button>
                    ) : (
                        isEdit ? (
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={handleSubmit}
                                disabled={submitting}
                            >
                                {submitting ? 'Enregistrement...' : 'Enregistrer les modifications'}
                            </button>
                        ) : (
                        <>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={handleSubmit}
                                disabled={submitting}
                            >
                                Passer
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={handleSubmit}
                                disabled={submitting}
                            >
                                {submitting
                                    ? 'Envoi...'
                                    : photos.length > 0
                                        ? `Soumettre (${photos.length} photo${photos.length > 1 ? 's' : ''})`
                                        : 'Soumettre le compte rendu'}
                            </button>
                        </>
                        )
                    )}
                </div>
            </div>

            {showSuccessAnimation && (
                <MarineApprovedOverlay
                    onAnimationComplete={() => {
                        setShowSuccessAnimation(false);
                        if (successMissionId !== null) {
                            onSuccess(successMissionId);
                        }
                    }}
                />
            )}
        </div>
    );
}
