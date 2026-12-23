import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import crypto from 'crypto';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { MAX_ITEMS_SINGLE_PAGE } from '@/lib/expenses/signature-layout';
import { validateItemBudgets } from '@/lib/expenses/budgets';
import {
    isExpenseManager, isTresorier as isTresorierRole, canValidateExpenseAsRespo, isPresident, isSuperAdmin,
} from '@/lib/roles';
import { workflowVersionOf } from '@/lib/expenses/workflow';
import { withAudit } from '@/lib/audit/log';
import { normalizeReceiptKeys, receiptKeysError } from '@/lib/expenses/receipt-keys';

// Crypto, Buffer et rendu PDF : le runtime Edge ne convient pas.
export const runtime = 'nodejs';
// Génération + scellement d'un PDF : au-delà du défaut de 10 s.
export const maxDuration = 30;

const expenseReportSchema = z.object({
    status: z.enum(['brouillon', 'soumis']),
    missionName: z.string().trim().min(1, 'Le nom de la mission est requis'),
    missionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'La date de la mission est requise (format AAAA-MM-JJ)'),
    imputation: z.enum(['DLUS', 'DLAS', 'UL', 'Autre']).optional().default('DLUS'),
    customImputation: z.string().optional().nullable(),
    requestRefund: z.boolean(),
    noReceiptDeclaration: z.boolean(),
    userSignature: z.union([z.string(), z.any()]).optional().nullable(),
    userFunction: z.string().optional().nullable(),
    receiptKeys: z.array(z.string()).optional().default([]),
    items: z.array(z.object({
        label: z.string().min(1, 'Le libellé est requis'),
        amount: z.number().positive('Le montant doit être positif'),
        budgetId: z.string().min(1, 'Le budget est requis')
    })).min(1, 'Au moins une dépense est requise'),
});

export async function GET(request: Request) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return unauthorizedResponse();
        }

        const { searchParams } = new URL(request.url);
        const scopeParam = searchParams.get('scope'); // 'my' | 'ul'
        const includeProcessed = searchParams.get('includeProcessed') === 'true';

        const roles = session.user.roles || [];
        const isManager = isExpenseManager(roles);
        const isTresorier = isTresorierRole(roles);
        // RESPO sans rôle de président : voit les notes de son UL à valider.
        const isRespo = !isManager && canValidateExpenseAsRespo(roles);
        const ulId = session.user.ulId || 'ul-paris-18';
        const userId = session.user.id;

        const scope = (scopeParam === 'my' || (!isManager && !isTresorier && !isRespo)) ? 'my' : 'ul';

        const selectColumns = `
            er.id, er.userId, er.submittedAt, er.status, er.imputation, er.customImputation,
            er.requestRefund, er.noReceiptDeclaration, er.driveFolderId, er.pendingReceiptKeys, er.total, er.items,
            er.ulId, er.missionName, er.missionDate, er.validatedAt, er.validatedBy,
            er.rejectionComment, er.rejectedAt,
            er.rejectedBy, er.paidAt, er.paidBy, er.userFunction, er.createdAt, er.updatedAt,
            er.workflowVersion, er.respoValidatedAt, er.respoValidatedBy,
            u.name as userName, u.email as userEmail,
            val.name as validatorName,
            respo.name as respoValidatorName,
            rej.name as rejectorName,
            pay.name as payerName
        `;

        let result;
        if (scope === 'my') {
            result = await db.execute({
                sql: `
                    SELECT ${selectColumns}
                    FROM "ExpenseReport" er
                    LEFT JOIN "User" u ON u.id = er.userId
                    LEFT JOIN "User" val ON val.id = er.validatedBy
                    LEFT JOIN "User" respo ON respo.id = er.respoValidatedBy
                    LEFT JOIN "User" rej ON rej.id = er.rejectedBy
                    LEFT JOIN "User" pay ON pay.id = er.paidBy
                    WHERE er.userId = ?
                    ORDER BY er.submittedAt DESC, er.createdAt DESC
                `,
                args: [userId],
            });
        } else if (isManager) {
            if (includeProcessed) {
                result = await db.execute({
                    sql: `
                        SELECT ${selectColumns}
                        FROM "ExpenseReport" er
                        LEFT JOIN "User" u ON u.id = er.userId
                        LEFT JOIN "User" val ON val.id = er.validatedBy
                        LEFT JOIN "User" respo ON respo.id = er.respoValidatedBy
                        LEFT JOIN "User" rej ON rej.id = er.rejectedBy
                        LEFT JOIN "User" pay ON pay.id = er.paidBy
                        WHERE er.ulId = ?
                        ORDER BY er.submittedAt DESC, er.createdAt DESC
                    `,
                    args: [ulId],
                });
            } else {
                result = await db.execute({
                    sql: `
                        SELECT ${selectColumns}
                        FROM "ExpenseReport" er
                        LEFT JOIN "User" u ON u.id = er.userId
                        LEFT JOIN "User" val ON val.id = er.validatedBy
                        LEFT JOIN "User" respo ON respo.id = er.respoValidatedBy
                        LEFT JOIN "User" rej ON rej.id = er.rejectedBy
                        LEFT JOIN "User" pay ON pay.id = er.paidBy
                        WHERE er.ulId = ? AND er.status != 'traité'
                        ORDER BY er.submittedAt DESC, er.createdAt DESC
                    `,
                    args: [ulId],
                });
            }
        } else if (isRespo) {
            // Les notes qui attendent une validation (la sienne ou celle du
            // président) — et, s'il est aussi trésorier, celles à payer ; avec
            // `includeProcessed`, tout l'historique hors brouillons.
            const pendingStatuses = isTresorier
                ? `'soumis', 'valide_respo', 'en_attente_paiement'`
                : `'soumis', 'valide_respo'`;
            result = await db.execute({
                sql: `
                    SELECT ${selectColumns}
                    FROM "ExpenseReport" er
                    LEFT JOIN "User" u ON u.id = er.userId
                    LEFT JOIN "User" val ON val.id = er.validatedBy
                    LEFT JOIN "User" respo ON respo.id = er.respoValidatedBy
                    LEFT JOIN "User" rej ON rej.id = er.rejectedBy
                    LEFT JOIN "User" pay ON pay.id = er.paidBy
                    WHERE er.ulId = ? AND er.status != 'brouillon'
                      ${includeProcessed ? '' : `AND er.status IN (${pendingStatuses})`}
                    ORDER BY er.submittedAt DESC, er.createdAt DESC
                `,
                args: [ulId],
            });
        } else if (isTresorier) {
            result = await db.execute({
                sql: `
                    SELECT ${selectColumns}
                    FROM "ExpenseReport" er
                    LEFT JOIN "User" u ON u.id = er.userId
                    LEFT JOIN "User" val ON val.id = er.validatedBy
                    LEFT JOIN "User" respo ON respo.id = er.respoValidatedBy
                    LEFT JOIN "User" rej ON rej.id = er.rejectedBy
                    LEFT JOIN "User" pay ON pay.id = er.paidBy
                    WHERE er.ulId = ? AND er.status = 'en_attente_paiement'
                    ORDER BY er.submittedAt DESC, er.createdAt DESC
                `,
                args: [ulId],
            });
        } else {
            result = await db.execute({
                sql: `
                    SELECT ${selectColumns}
                    FROM "ExpenseReport" er
                    LEFT JOIN "User" u ON u.id = er.userId
                    LEFT JOIN "User" val ON val.id = er.validatedBy
                    LEFT JOIN "User" respo ON respo.id = er.respoValidatedBy
                    LEFT JOIN "User" rej ON rej.id = er.rejectedBy
                    LEFT JOIN "User" pay ON pay.id = er.paidBy
                    WHERE er.userId = ?
                    ORDER BY er.createdAt DESC
                `,
                args: [userId],
            });
        }

        const reports = result.rows.map(row => {
            let parsedItems: { label: string; amount: number }[] = [];
            try {
                if (typeof row.items === 'string') {
                    const parsed = JSON.parse(row.items);
                    if (Array.isArray(parsed)) {
                        parsedItems = parsed;
                    }
                } else if (Array.isArray(row.items)) {
                    parsedItems = row.items as { label: string; amount: number }[];
                }
            } catch (e) {
                console.error('Failed to parse expense report items', e);
            }

            return {
                id: String(row.id),
                userId: String(row.userId || ''),
                userName: String(row.userName || 'Utilisateur inconnu'),
                userEmail: String(row.userEmail || ''),
                submittedAt: row.submittedAt ? String(row.submittedAt) : '',
                missionName: row.missionName ? String(row.missionName) : null,
                missionDate: row.missionDate ? String(row.missionDate) : null,
                status: (row.status as string) || 'brouillon',
                imputation: (row.imputation as string) || 'DLUS',
                customImputation: (row.customImputation as string) || null,
                requestRefund: row.requestRefund === 1 || row.requestRefund === '1' || String(row.requestRefund) === 'true',
                noReceiptDeclaration: row.noReceiptDeclaration === 1 || row.noReceiptDeclaration === '1' || String(row.noReceiptDeclaration) === 'true',
                driveFolderId: row.driveFolderId ? String(row.driveFolderId) : null,
                pendingReceiptKeys: (() => {
                    if (typeof row.pendingReceiptKeys !== 'string' || !row.pendingReceiptKeys.trim()) return [];
                    try {
                        const parsed = JSON.parse(row.pendingReceiptKeys);
                        return Array.isArray(parsed) ? parsed : [];
                    } catch { return []; }
                })(),
                total: Number(row.total) || 0,
                items: parsedItems,
                ulId: String(row.ulId || ''),
                validatedAt: row.validatedAt ? String(row.validatedAt) : null,
                validatedBy: row.validatedBy ? String(row.validatedBy) : null,
                validatorName: row.validatorName ? String(row.validatorName) : null,
                rejectionComment: (row.rejectionComment as string) || null,
                rejectedAt: row.rejectedAt ? String(row.rejectedAt) : null,
                rejectedBy: row.rejectedBy ? String(row.rejectedBy) : null,
                rejectorName: row.rejectorName ? String(row.rejectorName) : null,
                paidAt: row.paidAt ? String(row.paidAt) : null,
                paidBy: row.paidBy ? String(row.paidBy) : null,
                payerName: row.payerName ? String(row.payerName) : null,
                userSignature: (row.userSignature as string) || null,
                userFunction: (row.userFunction as string) || null,
                validatorSignature: (row.validatorSignature as string) || null,
                workflowVersion: workflowVersionOf(row.workflowVersion),
                respoValidatedAt: row.respoValidatedAt ? String(row.respoValidatedAt) : null,
                respoValidatedBy: row.respoValidatedBy ? String(row.respoValidatedBy) : null,
                respoValidatorName: row.respoValidatorName ? String(row.respoValidatorName) : null,
                createdAt: row.createdAt ? String(row.createdAt) : '',
                updatedAt: row.updatedAt ? String(row.updatedAt) : '',
            };
        });

        return NextResponse.json(reports);
    } catch (error) {
        console.error('[GET /api/expenses]', error);
        return NextResponse.json({ error: 'Erreur serveur lors de la récupération des notes de frais.' }, { status: 500 });
    }
}

async function postHandler(request: Request) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return unauthorizedResponse();
        }

        // Le président valide les notes de son UL : il n'en crée pas à son nom
        // (évalué sur l'UL active). Le super admin n'est jamais bloqué.
        const roles = session.user.roles || [];
        if (isPresident(roles) && !isSuperAdmin(roles)) {
            return forbiddenResponse('Un président ne peut pas créer de note de frais à son nom.');
        }

        const body = await request.json();
        const parsed = expenseReportSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Données invalides', details: parsed.error.issues }, { status: 400 });
        }

        const data = parsed.data;
        const total = data.items.reduce((sum, item) => sum + item.amount, 0);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const ulId = session.user.ulId || 'ul-paris-18';
        const imputation = data.imputation || 'DLUS';
        const customImputation = imputation === 'Autre' ? (data.customImputation || null) : null;

        const userSigStr = typeof data.userSignature === 'object' && data.userSignature !== null
            ? JSON.stringify(data.userSignature)
            : (data.userSignature || null);

        // Justificatifs : uniquement des clés déposées par l'utilisateur pour l'UL de la
        // note (aucune ancienne clé pour une nouvelle note). Une clé arbitraire serait
        // lue, intégrée au PDF puis SUPPRIMÉE au scellement.
        if (data.receiptKeys.length) {
            const { ulSegmentOf } = await import('@/lib/media/server');
            const { rejected } = normalizeReceiptKeys(data.receiptKeys, {
                ulSegment: await ulSegmentOf(ulId),
                ownerId: session.user.id,
                storedKeys: [],
            });
            if (rejected.length) {
                return NextResponse.json({ error: receiptKeysError(rejected.length), rejectedReceiptKeys: rejected }, { status: 400 });
            }
        }

        // Validation référentielle des budgets, sur l'UL de la note (ici celle de
        // la session, puisque la note est créée maintenant).
        const budgetError = await validateItemBudgets(db, ulId, data.items);
        if (budgetError) {
            return NextResponse.json({ error: budgetError }, { status: 400 });
        }

        // ── Garde-fous préalables à la soumission ────────────────────────────
        // Une note soumise est scellée immédiatement et le document devient
        // immuable : mieux vaut refuser en amont que produire un PDF invalide.
        if (data.status === 'soumis') {
            if (data.items.length > MAX_ITEMS_SINGLE_PAGE) {
                return NextResponse.json({
                    error: `Cette note comporte ${data.items.length} postes de dépense ; le maximum est ` +
                           `${MAX_ITEMS_SINGLE_PAGE} pour tenir sur une page. Merci de la scinder en plusieurs notes.`,
                }, { status: 400 });
            }
            if (!userSigStr) {
                return NextResponse.json({
                    error: 'Votre signature est requise pour soumettre la note de frais.',
                }, { status: 400 });
            }
        }

        // Toujours inséré en brouillon : le passage à « soumis » n'a lieu qu'une
        // fois le PDF scellé et écrit sur R2. Un échec de scellement laisse donc
        // une note modifiable, jamais une note soumise sans document.
        await db.execute({
            sql: `
                INSERT INTO "ExpenseReport" (
                    id, userId, submittedAt, status, imputation, customImputation, requestRefund, noReceiptDeclaration,
                    userSignature, userFunction, pendingReceiptKeys, total, items, ulId, missionName, missionDate, createdAt, updatedAt
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            args: [
                id,
                session.user.id,
                now,
                'brouillon', // promu à « soumis » seulement après scellement réussi
                imputation,
                customImputation,
                data.requestRefund ? 1 : 0,
                data.noReceiptDeclaration ? 1 : 0,
                userSigStr,
                data.userFunction || null,
                data.receiptKeys.length ? JSON.stringify(data.receiptKeys) : null,
                total,
                JSON.stringify(data.items),
                ulId,
                data.missionName.trim(),
                data.missionDate,
                now,
                now
            ],
        });

        // ── Scellement cryptographique #1 ────────────────────────────────────
        if (data.status === 'soumis') {
            try {
                const { sealStep1, resolvePendingReceipts } = await import('@/lib/expenses/sealing');
                const { persistSealed } = await import('@/lib/expenses/persist-seal');

                const parsedSig = userSigStr ? JSON.parse(userSigStr) : null;
                const attachments = await resolvePendingReceipts(data.receiptKeys);
                const seal = await sealStep1(id, {
                    id: session.user.id,
                    name: session.user.name || session.user.email || 'Demandeur',
                    signatureImage: parsedSig?.image ?? null,
                }, new Date(), attachments);
                await persistSealed({
                    reportId: id,
                    seal,
                    expectedStatus: 'brouillon',
                    nextStatus: 'soumis',
                    // Intégrés au PDF scellé : le dépôt transitoire n'a plus de raison d'être.
                    extraColumns: { pendingReceiptKeys: null },
                });

                if (data.receiptKeys.length) {
                    const { deleteObject } = await import('@/lib/r2');
                    await Promise.allSettled(data.receiptKeys.map(key => deleteObject(key)));
                }
            } catch (sealErr: unknown) {
                // Le scellement n'est PAS accessoire : contrairement aux notifications
                // push, son échec doit faire échouer la soumission. La note reste en
                // brouillon, donc modifiable et resoumettable.
                console.error('[POST /api/expenses] scellement #1 échoué', sealErr);
                return NextResponse.json({
                    error: 'La note a été enregistrée en brouillon mais n\'a pas pu être scellée. ' +
                           'Réessayez de la soumettre.',
                    id,
                }, { status: 500 });
            }

            try {
                const requesterName = session.user.name || session.user.email || 'Un membre';
                const { sendPushNotification } = await import('@/lib/push');
                // D3 : à la soumission, les RESPO et le président de l'UL.
                await sendPushNotification({
                    roles: ['RESPO', 'PRESIDENT'],
                    headings: { fr: `📋 Note de frais à valider`, en: `📋 Expense report pending approval` },
                    contents: {
                        fr: `${requesterName} a soumis une note de frais (${total.toFixed(2)} €) à valider.`,
                        en: `${requesterName} submitted an expense report (${total.toFixed(2)} €) pending approval.`
                    },
                    mail: { kind: 'expense-submitted' },
                    url: `/expenses`,
                    ulId,
                    excludeUserId: session.user.id
                });
            } catch (notifErr) {
                console.error('Failed to send expense notification to president:', notifErr);
            }
        }

        return NextResponse.json({ success: true, id }, { status: 201 });
    } catch (error) {
        console.error('[POST /api/expenses]', error);
        return NextResponse.json({ error: 'Erreur serveur lors de la création de la note de frais.' }, { status: 500 });
    }
}

export const POST = withAudit(postHandler, { action: "Création d'une note de frais", entityType: 'expense' });
