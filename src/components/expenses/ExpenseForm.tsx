import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Save, Send, Trash2, TriangleAlert } from 'lucide-react';
import { useSession } from 'next-auth/react';
import PhotoPicker from '@/components/ui/PhotoPicker';
import ElectronicSignatureModal, { SignatureData } from '@/components/expenses/ElectronicSignatureModal';
import styles from './ExpenseForm.module.css';
import { formatEuros } from '@/lib/utils/formatDecimal';

interface ExpenseItem {
    label: string;
    amount: string; // Keep as string for input editing ease
    budgetId: string; // Chaîne vide = non choisi ; jamais envoyée telle quelle
}

/** Budget analytique tel que renvoyé par `GET /api/expense-budgets`. */
interface BudgetOption {
    id: string;
    name: string;
}

interface ExpenseFormProps {
    onClose: () => void;
    onSuccess: () => void;
    initialData?: {
        id: string;
        missionName?: string | null;
        missionDate?: string | null;
        imputation?: 'DLUS' | 'DLAS' | 'UL' | 'Autre';
        customImputation?: string | null;
        requestRefund: boolean;
        noReceiptDeclaration: boolean;
        pendingReceiptKeys: string[];
        userFunction?: string | null;
        userSignature?: string | null;
        items: { label: string; amount: number; budgetId?: string | null }[];
        /**
         * UL de la note éditée — pas celle de la session.
         *
         * Un bénévole multi-UL peut éditer un brouillon d'une UL qui n'est plus
         * son UL active : le serveur valide les budgets contre l'UL DE LA NOTE,
         * le formulaire doit donc proposer les mêmes.
         */
        ulId?: string;
    };
}

export default function ExpenseForm({ onClose, onSuccess, initialData }: ExpenseFormProps) {
    const { data: session } = useSession();
    const [missionName, setMissionName] = useState<string>(initialData?.missionName || '');
    const [missionDate, setMissionDate] = useState<string>(initialData?.missionDate || '');
    const [items, setItems] = useState<ExpenseItem[]>(
        initialData
            // Une ligne antérieure à la feature arrive sans budget : à re-choisir.
            ? initialData.items.map(item => ({ label: item.label, amount: item.amount.toString(), budgetId: item.budgetId ?? '' }))
            : [{ label: '', amount: '', budgetId: '' }]
    );
    const [imputation, setImputation] = useState<'DLUS' | 'DLAS' | 'UL' | 'Autre'>(
        initialData?.imputation || 'DLUS'
    );
    const [customImputation, setCustomImputation] = useState<string>(
        initialData?.customImputation || ''
    );
    const [requestRefund, setRequestRefund] = useState(
        initialData ? initialData.requestRefund : true
    );
    const [certified, setCertified] = useState(
        initialData ? initialData.noReceiptDeclaration : false
    );
    const [userFunction, setUserFunction] = useState<string>(
        initialData?.userFunction || 'Bénévole local'
    );
    const [userSignature, setUserSignature] = useState<SignatureData | null>(null);
    const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);

    const [photos, setPhotos] = useState<File[]>([]);
    const [receiptKeys, setReceiptKeys] = useState<string[]>(initialData?.pendingReceiptKeys || []);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [budgets, setBudgets] = useState<BudgetOption[]>([]);
    const [budgetsLoading, setBudgetsLoading] = useState(true);
    const [budgetsError, setBudgetsError] = useState(false);

    // UL de la note éditée : le serveur valide les budgets contre elle, pas contre
    // l'UL de session. Absente à la création, où le serveur retient l'UL de session.
    const reportUlId = initialData?.ulId;

    const loadBudgets = useCallback(async () => {
        setBudgetsLoading(true);
        setBudgetsError(false);
        try {
            const url = reportUlId
                ? `/api/expense-budgets?ulId=${encodeURIComponent(reportUlId)}`
                : '/api/expense-budgets';
            const res = await fetch(url);
            if (!res.ok) throw new Error('Chargement des budgets impossible');
            const data = await res.json();
            setBudgets(Array.isArray(data) ? data : []);
            if (!Array.isArray(data)) setBudgetsError(true);
        } catch {
            setBudgets([]);
            setBudgetsError(true);
        } finally {
            setBudgetsLoading(false);
        }
    }, [reportUlId]);

    useEffect(() => {
        loadBudgets();
    }, [loadBudgets]);

    /**
     * Aucun budget sélectionnable : l'enregistrement est impossible.
     *
     * Le serveur n'a pas de message pour « il n'existe aucun budget » — le client
     * est le seul à pouvoir l'expliquer. Cas de figure : la table de production
     * n'a pas encore été migrée, ou le réseau est tombé.
     */
    const budgetsUnavailable = !budgetsLoading && (budgetsError || budgets.length === 0);
    const budgetsUnavailableMessage = 'Impossible de charger la liste des budgets. Contactez un responsable : aucune note de frais ne peut être enregistrée sans budget.';

    // Une mission ne peut pas être datée dans le futur.
    const todayIso = new Date().toISOString().slice(0, 10);

    // Calculate total whenever items change
    const [total, setTotal] = useState(0);
    useEffect(() => {
        const sum = items.reduce((acc, item) => {
            const val = parseFloat(item.amount);
            return acc + (isNaN(val) ? 0 : val);
        }, 0);
        setTotal(sum);
    }, [items]);

    const handleAddItem = () => {
        setItems(prev => [...prev, { label: '', amount: '', budgetId: '' }]);
    };

    const handleRemoveItem = (index: number) => {
        if (items.length === 1) return;
        setItems(prev => prev.filter((_, i) => i !== index));
    };

    const handleItemChange = (index: number, field: keyof ExpenseItem, value: string) => {
        setItems(prev => prev.map((item, i) => {
            if (i === index) {
                if (field === 'amount') {
                    const sanitized = value.replace(/[^0-9.,]/g, '').replace(',', '.');
                    return { ...item, [field]: sanitized };
                }
                return { ...item, [field]: value };
            }
            return item;
        }));
    };

    const validateForm = (): boolean => {
        setError(null);

        if (!missionName.trim()) {
            setError('Veuillez renseigner le nom de la mission.');
            return false;
        }

        if (!missionDate) {
            setError('Veuillez renseigner la date de la mission.');
            return false;
        }

        if (missionDate > todayIso) {
            setError('La date de la mission ne peut pas être dans le futur.');
            return false;
        }

        const validItems = items.filter(item => item.label.trim() && parseFloat(item.amount) > 0);
        if (validItems.length === 0) {
            setError('Veuillez ajouter au moins une dépense valide avec un libellé et un montant supérieur à 0.');
            return false;
        }

        if (validItems.some(item => !item.budgetId)) {
            setError('Veuillez rattacher chaque ligne de dépense à un budget.');
            return false;
        }

        if (imputation === 'Autre' && !customImputation.trim()) {
            setError('Veuillez spécifier l\'imputation dans le champ texte dédié.');
            return false;
        }

        if (requestRefund && photos.length === 0 && !certified && receiptKeys.length === 0) {
            setError('Veuillez soit ajouter au moins un justificatif (photo), soit cocher la déclaration sur l\'honneur.');
            return false;
        }

        return true;
    };

    const handleInitiateSubmit = (status: 'brouillon' | 'soumis') => {
        if (!validateForm()) return;
        if (status === 'soumis') {
            setIsSignatureModalOpen(true);
        } else {
            executeSave('brouillon', null, userFunction);
        }
    };

    const handleSignatureConfirmed = (sigData: SignatureData, funcTitle: string) => {
        setUserSignature(sigData);
        setUserFunction(funcTitle);
        setIsSignatureModalOpen(false);
        executeSave('soumis', sigData, funcTitle);
    };

    /**
     * Justificatifs refusés par le serveur (400) : retirés de l'état, sinon ils
     * seraient renvoyés à chaque essai et l'utilisateur ne pourrait pas redéposer.
     */
    const dropRejectedReceiptKeys = (errData: { rejectedReceiptKeys?: unknown }) => {
        const rejected = errData.rejectedReceiptKeys;
        if (!Array.isArray(rejected) || rejected.length === 0) return;
        setReceiptKeys(prev => prev.filter(key => !rejected.includes(key)));
    };

    const executeSave = async (
        submitStatus: 'brouillon' | 'soumis',
        sigData: SignatureData | null,
        funcTitle: string
    ) => {
        const validItems = items.filter(item => item.label.trim() && parseFloat(item.amount) > 0);
        setLoading(true);
        setError(null);

        try {
            let allReceiptKeys = receiptKeys;

            if (requestRefund && photos.length > 0) {
                const fd = new FormData();
                photos.forEach(file => {
                    fd.append('files', file);
                });
                // Note existante : ses justificatifs sont rangés sous SON UL, pas l'UL active.
                if (initialData) fd.append('reportId', initialData.id);

                const uploadRes = await fetch('/api/expenses/upload', {
                    method: 'POST',
                    body: fd,
                });

                if (!uploadRes.ok) {
                    if (uploadRes.status === 413) {
                        throw new Error('Taille des justificatifs trop importante pour le serveur (Erreur 413 Payload Too Large). Limite : 4,2 Mo au total par envoi.');
                    }
                    const errData = await uploadRes.json().catch(() => ({}));
                    throw new Error(errData.error || 'Erreur lors du dépôt des justificatifs.');
                }

                const uploadData = await uploadRes.json();
                allReceiptKeys = [...receiptKeys, ...(uploadData.keys || [])];
                setReceiptKeys(allReceiptKeys);
                setPhotos([]);
            }

            if (initialData) {
                const payload = {
                    action: submitStatus === 'soumis' ? 'submit' : 'update',
                    status: submitStatus,
                    missionName: missionName.trim(),
                    missionDate: missionDate,
                    imputation: imputation,
                    customImputation: imputation === 'Autre' ? customImputation.trim() : null,
                    requestRefund: requestRefund,
                    noReceiptDeclaration: requestRefund && allReceiptKeys.length === 0 ? certified : false,
                    userFunction: funcTitle,
                    userSignature: sigData || userSignature,
                    receiptKeys: allReceiptKeys,
                    items: validItems.map(item => ({
                        label: item.label.trim(),
                        amount: parseFloat(item.amount),
                        budgetId: item.budgetId
                    }))
                };

                const response = await fetch(`/api/expenses/${initialData.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                if (!response.ok) {
                    const errData = await response.json();
                    dropRejectedReceiptKeys(errData);
                    throw new Error(errData.error || 'Erreur lors de la mise à jour de la note de frais.');
                }
            } else {
                const payload = {
                    status: submitStatus,
                    missionName: missionName.trim(),
                    missionDate: missionDate,
                    imputation: imputation,
                    customImputation: imputation === 'Autre' ? customImputation.trim() : null,
                    requestRefund: requestRefund,
                    noReceiptDeclaration: requestRefund && allReceiptKeys.length === 0 ? certified : false,
                    userFunction: funcTitle,
                    userSignature: sigData || userSignature,
                    receiptKeys: allReceiptKeys,
                    items: validItems.map(item => ({
                        label: item.label.trim(),
                        amount: parseFloat(item.amount),
                        budgetId: item.budgetId
                    }))
                };

                const response = await fetch('/api/expenses', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                if (!response.ok) {
                    const errData = await response.json();
                    dropRejectedReceiptKeys(errData);
                    throw new Error(errData.error || 'Erreur lors de la création de la note de frais.');
                }
            }

            onSuccess();
        } catch (e: unknown) {
            const err = e as Error;
            setError(err.message || 'Une erreur inattendue est survenue.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="expense-form-card">
            <div>
                <h2 className={styles.title}>
                    {initialData ? 'Modifier la note de frais' : 'Nouvelle note de frais'}
                </h2>
                <p className="page-description">
                    {initialData ? 'Mettez à jour les détails de votre brouillon.' : 'Remplissez les détails des dépenses encourues.'}
                </p>
            </div>

            {(error || budgetsUnavailable) && (
                <div role="alert" className="alerte danger">
                    <TriangleAlert size={18} aria-hidden="true" />
                    <div>{error || budgetsUnavailableMessage}</div>
                </div>
            )}

            {/* Mission */}
            <div className={styles.field}>
                <label className="form-label" htmlFor="missionName">
                    Nom de la mission <span className={styles.required}>*</span>
                </label>
                <input
                    id="missionName"
                    type="text"
                    className="form-input"
                    placeholder="Ex : Maraude Nord, Poste de secours Marathon..."
                    value={missionName}
                    onChange={(e) => setMissionName(e.target.value)}
                    disabled={loading}
                    required
                />
            </div>

            <div className={styles.field}>
                <label className="form-label" htmlFor="missionDate">
                    Date de la mission <span className={styles.required}>*</span>
                </label>
                <input
                    id="missionDate"
                    type="date"
                    className="form-input"
                    value={missionDate}
                    max={todayIso}
                    onChange={(e) => setMissionDate(e.target.value)}
                    disabled={loading}
                    required
                />
                <p className="form-hint">
                    Date à laquelle la mission a eu lieu.
                </p>
            </div>

            {/* Imputation de la dépense */}
            <div className={styles.field}>
                <label className="form-label">Imputation de la dépense</label>
                <div className={styles.inline}>
                    <select
                        className="form-select"
                        style={{ flex: '1 1 140px' }}
                        value={imputation}
                        onChange={(e) => setImputation(e.target.value as 'DLUS' | 'DLAS' | 'UL' | 'Autre')}
                        disabled={loading}
                    >
                        <option value="DLUS">DLUS</option>
                        <option value="DLAS">DLAS</option>
                        <option value="UL">UL</option>
                        <option value="Autre">Autre</option>
                    </select>
                    {imputation === 'Autre' && (
                        <input
                            type="text"
                            className="form-input"
                            style={{ flex: '1 1 180px' }}
                            placeholder="Précisez l'imputation..."
                            value={customImputation}
                            onChange={(e) => setCustomImputation(e.target.value)}
                            disabled={loading}
                            required
                        />
                    )}
                </div>
            </div>

            {/* Dépenses */}
            <div className={styles.expenses}>
                <div className={styles.expensesHead}>
                    <h3 className={styles.subtitle}>Dépenses</h3>
                    <button
                        type="button"
                        onClick={handleAddItem}
                        className="btn btn-secondary btn-sm"
                    >
                        <Plus size={16} aria-hidden="true" />
                        Ajouter une ligne
                    </button>
                </div>

                <div className={styles.lines}>
                    {items.map((item, idx) => (
                        <div key={idx} className="expense-item-card">
                            <span className="expense-item-card-index">Ligne {idx + 1}</span>
                            <div className="expense-item-row">
                                <input
                                    type="text"
                                    className="form-input expense-item-desc"
                                    placeholder="Description (ex: Essence, Billet de train...)"
                                    value={item.label}
                                    onChange={e => handleItemChange(idx, 'label', e.target.value)}
                                    disabled={loading}
                                    required
                                />
                                <div className="expense-item-amount-group">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, minWidth: 0 }}>
                                        <input
                                            type="text"
                                            className="form-input"
                                            style={{ textAlign: 'right', width: '100%', minWidth: 0 }}
                                            placeholder="0.00"
                                            value={item.amount}
                                            onChange={e => handleItemChange(idx, 'amount', e.target.value)}
                                            disabled={loading}
                                            required
                                        />
                                        <span className={styles.currency}>€</span>
                                    </div>
                                    <button
                                        type="button"
                                        className="btn btn-danger"
                                        style={{ padding: '8px 12px', visibility: items.length > 1 ? 'visible' : 'hidden', flexShrink: 0 }}
                                        onClick={() => handleRemoveItem(idx)}
                                        disabled={loading}
                                        aria-label="Supprimer la dépense"
                                    >
                                        <Trash2 size={20} aria-hidden="true" />
                                    </button>
                                </div>
                            </div>
                            {/* Budget analytique de la ligne — obligatoire, jamais « N/A », jamais archivé */}
                            <div className={styles.field}>
                                <label className="form-label" htmlFor={`budget-${idx}`}>
                                    Budget <span className={styles.required}>*</span>
                                </label>
                                <select
                                    id={`budget-${idx}`}
                                    className="form-select"
                                    value={item.budgetId}
                                    onChange={e => handleItemChange(idx, 'budgetId', e.target.value)}
                                    disabled={loading || budgetsLoading || budgetsUnavailable}
                                    required
                                >
                                    <option value="" disabled>-- Choisir un budget --</option>
                                    {budgets.map(budget => (
                                        <option key={budget.id} value={budget.id}>{budget.name}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Total Block */}
            <div className={styles.total}>
                <span>Total</span>
                <span className={styles.totalValue}>{formatEuros(total)}</span>
            </div>

            {/* Toggle Remboursement */}
            <div className={styles.refund}>
                <label className={styles.switchRow}>
                    <span className={styles.switchText}>
                        <span className={styles.switchTitle}>Demande de remboursement</span>
                        <span className={styles.switchHint}>
                            Activez pour demander la restitution de ces frais.
                        </span>
                    </span>
                    <span className={styles.switch}>
                        <input
                            type="checkbox"
                            checked={requestRefund}
                            onChange={(e) => setRequestRefund(e.target.checked)}
                            disabled={loading}
                        />
                        <span className={styles.track} />
                    </span>
                </label>

                {requestRefund && (
                    <div className={styles.receipts}>
                        {/* Justificatifs */}
                        <PhotoPicker
                            photos={photos}
                            onPhotosChange={setPhotos}
                            label="Justificatifs (Photos ou PDF)"
                            hint="Importez des photos ou des fichiers PDF de vos reçus. Maximum 4,2 Mo par fichier et par envoi."
                            accept="image/*,application/pdf"
                            maxSizeMB={4.2}
                            maxTotalSizeMB={4.2}
                        />

                        {/* Déclaration sur l'honneur si pas de justificatifs */}
                        {photos.length === 0 && (
                            <label className={`alerte attention ${styles.certify}`}>
                                <input
                                    type="checkbox"
                                    checked={certified}
                                    onChange={(e) => setCertified(e.target.checked)}
                                    disabled={loading}
                                    required
                                />
                                <span>
                                    {"Je n'ai pas de justificatifs, je certifie sur l'honneur que les dépenses pour lesquelles je demande un remboursement ont bien été contractées dans le cadre d'une activité croix rouge."}
                                </span>
                            </label>
                        )}
                    </div>
                )}
            </div>

            {/* Actions */}
            <div className="expense-form-actions">
                <button
                    type="button"
                    onClick={onClose}
                    className="btn btn-secondary"
                    disabled={loading}
                >
                    Annuler
                </button>
                <button
                    type="button"
                    onClick={() => handleInitiateSubmit('brouillon')}
                    className="btn btn-secondary"
                    disabled={loading || budgetsLoading || budgetsUnavailable}
                >
                    <Save size={16} aria-hidden="true" />
                    Enregistrer Brouillon
                </button>
                <button
                    type="button"
                    onClick={() => handleInitiateSubmit('soumis')}
                    className="btn btn-primary"
                    disabled={loading || budgetsLoading || budgetsUnavailable}
                >
                    <Send size={16} aria-hidden="true" />
                    Signer et Soumettre
                </button>
            </div>

            {/* Modale de signature électronique du demandeur */}
            <ElectronicSignatureModal
                isOpen={isSignatureModalOpen}
                onClose={() => setIsSignatureModalOpen(false)}
                onSign={handleSignatureConfirmed}
                signerName={session?.user?.name || 'Demandeur'}
                signerEmail={session?.user?.email || ''}
                roleTitle="Demandeur"
                initialFunction={userFunction}
                loading={loading}
            />
        </div>
    );
}
