/**
 * Mail de test demandé par un super admin (serveur uniquement) : attend la réponse de Gmail, au lieu
 * de partir après la réponse comme les notifications. Connexion à part, hors du pool de `send.ts`.
 */
import { createTransport } from 'nodemailer';
import { openMailCounter } from './dailyCount';
import { currentMailEnv, mailMode, mailOrigin, TEST_RECIPIENT } from './mode';
import { absoluteLink, renderMail } from './render';
import { accountFailure, describeError, GMAIL_UNREACHABLE, gmailAuth, isConnectionError, SENDER_NAME, SMTP_OPTIONS } from './smtp';

export type TestMailResult =
    | { status: 'accepted'; address: string }
    | { status: 'not-configured' }
    /** `detail` : codes SMTP seulement. */
    | { status: 'refused'; cause: string; detail: string };

/** Envoie le mail à `address` en production, à l'adresse de test ailleurs. Ne lève pas pour un refus. */
export async function sendTestMail(address: string): Promise<TestMailResult> {
    const env = currentMailEnv();
    const mode = mailMode(env);
    const auth = gmailAuth();
    if (mode === 'off' || !auth) return { status: 'not-configured' };

    const isTest = mode !== 'real';
    const to = isTest ? TEST_RECIPIENT : address;
    const counter = openMailCounter();
    const transporter = createTransport({ ...SMTP_OPTIONS, auth });
    try {
        await transporter.sendMail({
            from: { name: SENDER_NAME, address: auth.user },
            to: { name: '', address: to },
            headers: { 'Auto-Submitted': 'auto-generated' },
            ...renderMail({
                subject: "Mail de test de l'appli",
                sentence: "Ce mail a été demandé depuis le journal d'audit. S'il est dans votre boîte de réception, l'envoi des mails fonctionne.",
                link: absoluteLink('/users?onglet=audit', mailOrigin(env)),
                // Demandé par son destinataire : rien dont se désinscrire.
                unsubscribeUrl: null,
                plannedRecipients: isTest ? 1 : undefined,
            }),
        });
        counter.add('sent');
        return { status: 'accepted', address: to };
    } catch (e: unknown) {
        counter.add('refused');
        const detail = describeError(e);
        console.error('[mail] mail de test refusé :', detail);
        const cause = accountFailure(e) ?? (isConnectionError(e) ? GMAIL_UNREACHABLE : 'mail refusé');
        return { status: 'refused', cause, detail };
    } finally {
        transporter.close();
        await counter.close();
    }
}
