import type { ReactNode } from 'react';
import { Check, CircleX, Download, Euro, Hourglass, Pencil, Send, Trash2, TriangleAlert, X } from 'lucide-react';
import { formatDate, getStatusBadge, signingActionFor, validateLabel } from './utils';
import { workflowVersionOf } from '@/lib/expenses/workflow';
import { formatIsoDayFr } from '@/lib/utils/date';
import type { ExpenseReport } from './types';
import styles from './expenses.module.css';
import { formatEuros } from '@/lib/utils/formatDecimal';

interface ExpenseDetailSidebarProps {
    report: ExpenseReport;
    /** Rôles de l'UL active : déterminent l'étape de validation que l'utilisateur peut signer. */
    userRoles: string[];
    canPay: boolean;
    currentUserId: string | undefined;
    actionLoading: string | null;
    onClose: () => void;
    onOpenValidate: (report: ExpenseReport) => void;
    onReject: (id: string) => void;
    onPay: (id: string) => void;
    onSubmitDraft: (id: string) => void;
    onDelete: (id: string) => void;
    onEditDraft: (report: ExpenseReport) => void;
}

/** Une information de la note : libellé discret, valeur, précision éventuelle. */
function Fact({ label, sub, wide = false, children }: { label: string; sub?: ReactNode; wide?: boolean; children: ReactNode }) {
    return (
        <div className={wide ? styles.wide : undefined}>
            <dt className={styles.factLabel}>{label}</dt>
            <dd className={styles.factValue}>{children}</dd>
            {sub && <dd className={styles.sub}>{sub}</dd>}
        </div>
    );
}

export default function ExpenseDetailSidebar({
    report,
    userRoles,
    canPay,
    currentUserId,
    actionLoading,
    onClose,
    onOpenValidate,
    onReject,
    onPay,
    onSubmitDraft,
    onDelete,
    onEditDraft,
}: ExpenseDetailSidebarProps) {
    const signing = signingActionFor(report, userRoles, currentUserId);
    const isV2 = workflowVersionOf(report.workflowVersion) === 2;
    // Étape en attente, pour le bloc d'information du circuit à deux signatures.
    const pendingStep = !isV2 ? null
        : report.status === 'soumis' ? 'En attente de la validation du responsable d\'activité.'
        : report.status === 'valide_respo' ? 'Validée par le responsable d\'activité, en attente de la validation du président.'
        : null;

    const busy = actionLoading === report.id;

    return (
        <div className={styles.detail}>
            <div className={styles.detailHead}>
                <h2 className={styles.detailTitle}>Détails de la note</h2>
                <button type="button" onClick={onClose} className="modal-close" aria-label="Fermer">
                    <X size={20} aria-hidden="true" />
                </button>
            </div>

            <div>{getStatusBadge(report.status)}</div>

            {/* Rejection comment display */}
            {report.status === 'refusé' && report.rejectionComment && (
                <div className="alerte danger">
                    <CircleX size={18} aria-hidden="true" />
                    <div>
                        <div className={styles.strong}>Motif du refus</div>
                        <div className={styles.reason}>{report.rejectionComment}</div>
                        {report.rejectorName && (
                            <div className={styles.sub}>
                                Refusée par {report.rejectorName} {report.rejectedAt ? `le ${formatDate(report.rejectedAt)}` : ''}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Circuit à deux signatures : étape en attente */}
            {pendingStep && (
                <div data-testid="respo-info" className="alerte attente">
                    <Hourglass size={18} aria-hidden="true" />
                    <span>{pendingStep}</span>
                </div>
            )}

            <dl className={styles.facts}>
                <Fact label="Auteur" sub={report.userEmail} wide>{report.userName}</Fact>
                {report.missionName && (
                    <Fact label="Mission" sub={report.missionDate ? `le ${formatIsoDayFr(report.missionDate)}` : undefined} wide>
                        {report.missionName}
                    </Fact>
                )}
                <Fact label="Soumise le">{formatDate(report.submittedAt || report.createdAt)}</Fact>
                <Fact label="Imputation">
                    {report.imputation === 'Autre' ? (report.customImputation || 'Autre') : report.imputation}
                </Fact>
                {/* Signatures déjà apposées, dans l'ordre du circuit */}
                {report.respoValidatedAt && (
                    <Fact label="Validée par le responsable" sub={`le ${formatDate(report.respoValidatedAt)}`} wide>
                        {report.respoValidatorName || 'Responsable d\'activité'}
                    </Fact>
                )}
                {(report.validatedBy || report.validatorName) && (
                    <Fact
                        label={isV2 ? 'Validée par le président' : 'Validée par'}
                        sub={report.validatedAt ? `le ${formatDate(report.validatedAt)}` : undefined}
                        wide
                    >
                        {report.validatorName || 'Administrateur'}
                    </Fact>
                )}
                {report.paidAt && (
                    <Fact label="Payée par" sub={`le ${formatDate(report.paidAt)}`} wide>
                        {report.payerName || 'Trésorier'}
                    </Fact>
                )}
            </dl>

            {/* Items List */}
            <div className={styles.block}>
                <h3 className="detail-card-title">Dépenses détaillées</h3>
                <ul className={styles.lines}>
                    {(report.items || []).map((item, idx) => (
                        <li key={idx} className={styles.line}>
                            <span>{item.label}</span>
                            <span>{formatEuros(item.amount ?? 0)}</span>
                        </li>
                    ))}
                </ul>
                <div className={styles.total}>
                    <span>Total</span>
                    <span className={styles.totalValue}>{formatEuros(report.total ?? 0)}</span>
                </div>
            </div>

            {/* Refund & receipt declaration */}
            <p className={styles.refund}>
                <strong>Remboursement :</strong> {report.requestRefund ? 'Oui, remboursement demandé.' : 'Non, aucun remboursement demandé.'}
            </p>
            {report.noReceiptDeclaration && (
                <div className="alerte attention">
                    <TriangleAlert size={18} aria-hidden="true" />
                    <span>{"Certifié sur l'honneur (sans justificatif papier)."}</span>
                </div>
            )}

            <div className={styles.detailActions}>
                {signing && (
                    <>
                        <button type="button" onClick={() => onOpenValidate(report)} className="btn btn-success" disabled={busy}>
                            <Check size={16} aria-hidden="true" />
                            {validateLabel(signing)}
                        </button>
                        <button type="button" onClick={() => onReject(report.id)} className="btn btn-danger" disabled={busy}>
                            <X size={16} aria-hidden="true" />
                            Refuser
                        </button>
                    </>
                )}

                {report.status === 'en_attente_paiement' && canPay && (
                    <button type="button" onClick={() => onPay(report.id)} className="btn btn-success" disabled={busy}>
                        <Euro size={16} aria-hidden="true" />
                        Indiquer comme payée
                    </button>
                )}

                {report.status === 'brouillon' && report.userId === currentUserId && (
                    <>
                        <button type="button" onClick={() => onSubmitDraft(report.id)} className="btn btn-secondary" disabled={busy}>
                            <Send size={16} aria-hidden="true" />
                            Soumettre
                        </button>
                        <button type="button" onClick={() => onEditDraft(report)} className="btn btn-secondary" disabled={busy}>
                            <Pencil size={16} aria-hidden="true" />
                            Modifier le brouillon
                        </button>
                        <button type="button" onClick={() => onDelete(report.id)} className="btn btn-danger" disabled={busy}>
                            <Trash2 size={16} aria-hidden="true" />
                            Supprimer
                        </button>
                    </>
                )}

                {report.status !== 'brouillon' && (
                    <a
                        href={`/api/expenses/${report.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary"
                    >
                        <Download size={16} aria-hidden="true" />
                        Télécharger le PDF officiel
                    </a>
                )}
            </div>
        </div>
    );
}
