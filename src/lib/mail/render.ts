/** Gabarit unique des mails de notification (objet, texte, HTML) — module pur. */
import type { MailText } from './notices';

export interface RenderedMail {
    subject: string;
    text: string;
    html: string;
}

const BUTTON_LABEL = 'Ouvrir dans Martine';
const FOOTER = 'Mail automatique de Martine. Les réponses ne sont pas lues.';
const UNSUBSCRIBE_LABEL = 'Ne plus recevoir ces mails';
/** Couleurs de la charte (DESIGN.md), écrites en dur : une messagerie ne lit pas les variables CSS. */
const COLORS = {
    rouge: '#e30613',
    surRouge: '#ffffff',
    encre: '#000000',
    gris: '#5f6368',
    fond: '#ffffff',
    fondPage: '#f4f4f6',
    trait: '#e3e3e6',
} as const;
const FOOTER_STYLE = `margin:0 0 8px;font-size:13px;line-height:1.5;color:${COLORS.gris};`;

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/** Une seule ligne : un nom de véhicule ou d'article ne peut pas ajouter d'en-tête ni de paragraphe. */
const singleLine = (value: string) => value.replace(/\s+/g, ' ').trim();

/** Lien absolu vers la page de la notification ; un lien qui sortirait de l'appli mène à l'accueil. */
export function absoluteLink(url: string | undefined, origin: string): string {
    const home = new URL('/', origin);
    if (!url || !URL.canParse(url, origin)) return home.href;
    const link = new URL(url, origin);
    return link.origin === home.origin ? link.href : home.href;
}

export function renderMail({ subject, sentence, link, unsubscribeUrl, plannedRecipients }: MailText & {
    link: string;
    /** Propre à chaque destinataire ; `null` seulement pour le mail de test, demandé par son destinataire. */
    unsubscribeUrl: string | null;
    /** Mail de test (hors production) : nombre de destinataires qui auraient été joints. */
    plannedRecipients?: number;
}): RenderedMail {
    const isTest = plannedRecipients !== undefined;
    const body = singleLine(sentence);
    const testFooter = isTest ? [`Destinataires prévus : ${plannedRecipients}`] : [];

    return {
        subject: `${isTest ? '[TEST] ' : ''}${singleLine(subject)}`,
        text: [body, `${BUTTON_LABEL} : ${link}`, FOOTER, ...(unsubscribeUrl ? [`${UNSUBSCRIBE_LABEL} : ${unsubscribeUrl}`] : []), ...testFooter].join('\n\n'),
        html: `<!DOCTYPE html>
<html lang="fr">
<body style="margin:0;padding:24px;background:${COLORS.fondPage};font-family:Arial,Helvetica,sans-serif;color:${COLORS.encre};">
<div style="max-width:520px;margin:0 auto;padding:24px;background:${COLORS.fond};border:1px solid ${COLORS.trait};border-radius:10px;">
<p style="margin:0 0 24px;font-size:16px;line-height:1.5;">${escapeHtml(body)}</p>
<p style="margin:0 0 24px;"><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:${COLORS.rouge};color:${COLORS.surRouge};font-size:16px;text-decoration:none;border-radius:8px;">${BUTTON_LABEL}</a></p>
${[
    escapeHtml(FOOTER),
    ...(unsubscribeUrl ? [`<a href="${escapeHtml(unsubscribeUrl)}" style="color:${COLORS.gris};">${UNSUBSCRIBE_LABEL}</a>`] : []),
    ...testFooter.map(escapeHtml),
].map(line => `<p style="${FOOTER_STYLE}">${line}</p>`).join('\n')}
</div>
</body>
</html>`,
    };
}
