import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Download, Euro, Eye, Pencil, ReceiptEuro, Send, Trash2, X } from 'lucide-react';
import { formatDate, getStatusBadge, signingActionFor, validateLabel } from './utils';
import type { ExpenseReport } from './types';
import Pagination from '@/components/Pagination';
import styles from './expenses.module.css';
import { formatEuros } from '@/lib/utils/formatDecimal';
import EmailText from '@/components/ui/EmailText';

type SortField = 'userName' | 'date' | 'imputation' | 'description' | 'total' | 'requestRefund' | 'status';
type SortOrder = 'asc' | 'desc';

interface ExpensesTableProps {
    reports: ExpenseReport[];
    tableLoading: boolean;
    isManager: boolean;
    isTresorier: boolean;
    canPay: boolean;
    userRoles: string[];
    actionLoading: string | null;
    currentUserId: string | undefined;
    selectedReportId: string | undefined;
    onSelectReport: (report: ExpenseReport) => void;
    onEditDraft: (report: ExpenseReport) => void;
    onSubmitDraft: (id: string) => void;
    onDelete: (id: string) => void;
    onOpenValidate: (report: ExpenseReport) => void;
    onReject: (id: string) => void;
    onPay: (id: string) => void;
}

export default function ExpensesTable({
    reports,
    tableLoading,
    isManager,
    isTresorier,
    canPay,
    userRoles,
    actionLoading,
    currentUserId,
    selectedReportId,
    onSelectReport,
    onEditDraft,
    onSubmitDraft,
    onDelete,
    onOpenValidate,
    onReject,
    onPay,
}: ExpensesTableProps) {
    const [sortField, setSortField] = useState<SortField>('date');
    const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    const handleSort = (field: SortField) => {
        if (sortField === field) {
            setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortField(field);
            setSortOrder('asc');
        }
        setPage(1);
    };

    const sortedReports = useMemo(() => {
        return [...reports].sort((a, b) => {
            let valA: string | number = '';
            let valB: string | number = '';

            switch (sortField) {
                case 'userName':
                    valA = (a.userName || '').toLowerCase();
                    valB = (b.userName || '').toLowerCase();
                    break;
                case 'date':
                    valA = new Date(a.submittedAt || a.createdAt).getTime();
                    valB = new Date(b.submittedAt || b.createdAt).getTime();
                    break;
                case 'imputation':
                    valA = ((a.imputation === 'Autre' ? a.customImputation : a.imputation) || '').toLowerCase();
                    valB = ((b.imputation === 'Autre' ? b.customImputation : b.imputation) || '').toLowerCase();
                    break;
                case 'description':
                    valA = ((a.items || []).map(i => i.label || '').join(', ')).toLowerCase();
                    valB = ((b.items || []).map(i => i.label || '').join(', ')).toLowerCase();
                    break;
                case 'total':
                    valA = a.total ?? 0;
                    valB = b.total ?? 0;
                    break;
                case 'requestRefund':
                    valA = a.requestRefund ? 1 : 0;
                    valB = b.requestRefund ? 1 : 0;
                    break;
                case 'status':
                    valA = (a.status || '').toLowerCase();
                    valB = (b.status || '').toLowerCase();
                    break;
            }

            if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
            if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
            return 0;
        });
    }, [reports, sortField, sortOrder]);

    const totalPages = Math.ceil(sortedReports.length / pageSize) || 1;
    const paginatedReports = useMemo(() => {
        const start = (page - 1) * pageSize;
        return sortedReports.slice(start, start + pageSize);
    }, [sortedReports, page, pageSize]);

    const renderSortHeader = (label: string, field: SortField) => {
        const isActive = sortField === field;
        const Icon = !isActive ? ArrowUpDown : sortOrder === 'asc' ? ArrowUp : ArrowDown;
        return (
            <th scope="col" aria-sort={isActive ? (sortOrder === 'asc' ? 'ascending' : 'descending') : undefined}>
                <button type="button" className={styles.sort} onClick={() => handleSort(field)}>
                    {label}
                    <Icon size={14} aria-hidden="true" />
                </button>
            </th>
        );
    };

    return (
        <div className={styles.list} data-loading={tableLoading}>
            {reports.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-state-icon"><ReceiptEuro size={32} aria-hidden="true" /></div>
                    <p className="empty-state-title">Aucune note de frais</p>
                    <p className="page-description">
                        {"Vous n'avez pas encore de note de frais dans cette liste."}
                    </p>
                </div>
            ) : (
                <>
                    <div className={styles.scroll}>
                        <table className={styles.table}>
                            <thead>
                                <tr>
                                    {(isManager || isTresorier) && renderSortHeader('Collaborateur', 'userName')}
                                    {renderSortHeader('Date', 'date')}
                                    {renderSortHeader('Imputation', 'imputation')}
                                    {renderSortHeader('Description', 'description')}
                                    {renderSortHeader('Total', 'total')}
                                    {renderSortHeader('Remboursement', 'requestRefund')}
                                    {renderSortHeader('Statut', 'status')}
                                    <th scope="col" className={styles.actionsHead}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedReports.map((report) => {
                                    const signing = signingActionFor(report, userRoles, currentUserId);
                                    const busy = actionLoading === report.id;
                                    return (
                                        <tr
                                            key={report.id}
                                            className={styles.row}
                                            data-selected={selectedReportId === report.id}
                                            onClick={() => onSelectReport(report)}
                                        >
                                            {(isManager || isTresorier) && (
                                                <td className={styles.cellAuthor}>
                                                    <div className={styles.strong}>{report.userName}</div>
                                                    <div className={styles.sub}><EmailText email={report.userEmail} /></div>
                                                </td>
                                            )}
                                            <td className={styles.date}>
                                                {formatDate(report.submittedAt || report.createdAt)}
                                            </td>
                                            <td>
                                                {report.imputation === 'Autre' ? (report.customImputation || 'Autre') : report.imputation}
                                            </td>
                                            <td className={styles.cellDescription}>
                                                {(report.items || []).map(item => item.label).join(', ')}
                                            </td>
                                            <td className={styles.cellAmount}>
                                                <span className={styles.amount}>{formatEuros(report.total ?? 0)}</span>
                                            </td>
                                            <td className={`${styles.quiet} ${styles.cellRefund}`}>
                                                {report.requestRefund ? 'Demandé' : 'Non demandé'}
                                            </td>
                                            <td className={styles.cellStatus}>
                                                {getStatusBadge(report.status)}
                                            </td>
                                            <td className={styles.cellActions} onClick={e => e.stopPropagation()}>
                                                <div className={styles.actions}>
                                                    <button
                                                        type="button"
                                                        onClick={() => onSelectReport(report)}
                                                        className="btn btn-secondary"
                                                        title="Voir les détails"
                                                        aria-label="Voir les détails"
                                                    >
                                                        <Eye size={20} aria-hidden="true" />
                                                    </button>
                                                    {report.status !== 'brouillon' && (
                                                        <a
                                                            href={`/api/expenses/${report.id}/pdf`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="btn btn-secondary"
                                                            title="Télécharger le PDF officiel"
                                                            aria-label="Télécharger le PDF officiel"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            <Download size={20} aria-hidden="true" />
                                                        </a>
                                                    )}
                                                    {report.status === 'brouillon' && report.userId === currentUserId && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => onEditDraft(report)}
                                                                className="btn btn-secondary"
                                                                disabled={busy}
                                                                title="Modifier le brouillon"
                                                                aria-label="Modifier le brouillon"
                                                            >
                                                                <Pencil size={20} aria-hidden="true" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => onSubmitDraft(report.id)}
                                                                className="btn btn-secondary"
                                                                disabled={busy}
                                                                title="Soumettre la note de frais"
                                                                aria-label="Soumettre la note de frais"
                                                            >
                                                                <Send size={20} aria-hidden="true" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => onDelete(report.id)}
                                                                className="btn btn-danger"
                                                                disabled={busy}
                                                                title="Supprimer"
                                                                aria-label="Supprimer"
                                                            >
                                                                <Trash2 size={20} aria-hidden="true" />
                                                            </button>
                                                        </>
                                                    )}
                                                    {signing && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => onOpenValidate(report)}
                                                                className="btn btn-success"
                                                                disabled={busy}
                                                                title={validateLabel(signing)}
                                                                aria-label={validateLabel(signing)}
                                                            >
                                                                <Check size={20} aria-hidden="true" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => onReject(report.id)}
                                                                className="btn btn-danger"
                                                                disabled={busy}
                                                                title="Refuser"
                                                                aria-label="Refuser"
                                                            >
                                                                <X size={20} aria-hidden="true" />
                                                            </button>
                                                        </>
                                                    )}
                                                    {report.status === 'en_attente_paiement' && canPay && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onPay(report.id)}
                                                            className="btn btn-success"
                                                            disabled={busy}
                                                            title="Indiquer comme payée"
                                                            aria-label="Indiquer comme payée"
                                                        >
                                                            <Euro size={20} aria-hidden="true" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {sortedReports.length > 0 && (
                        <div className={styles.footer}>
                            <Pagination
                                label="Pagination des notes de frais"
                                page={page}
                                totalPages={totalPages}
                                onChange={setPage}
                                summary={`Affichage de ${Math.min((page - 1) * pageSize + 1, sortedReports.length)} à ${Math.min(page * pageSize, sortedReports.length)} sur ${sortedReports.length} notes`}
                            >
                                <label className={styles.pageSize}>
                                    Afficher :
                                    <select
                                        className="form-select"
                                        value={pageSize}
                                        onChange={(e) => {
                                            setPageSize(Number(e.target.value));
                                            setPage(1);
                                        }}
                                    >
                                        <option value={5}>5</option>
                                        <option value={10}>10</option>
                                        <option value={25}>25</option>
                                        <option value={50}>50</option>
                                    </select>
                                </label>
                            </Pagination>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
