import { describe, it, expect } from 'vitest';
import { MAIL_NOTICE_KINDS, resolveNotice, type MailNotice } from '@/lib/mail/notices';
import { absoluteLink, renderMail } from '@/lib/mail/render';
import type { ControlsDigest } from '@/lib/alerts/controls';
import type { StockDigest } from '@/lib/alerts/detect';

const start = new Date('2027-01-05T08:00:00Z');
const end = new Date('2027-01-06T17:00:00Z');
const vehicle = 'VL 18';

const batch = (itemName: string) => ({ batchId: `b-${itemName}`, itemId: `i-${itemName}`, itemName, ulId: 'ul-a', expiryDate: '2027-01-20' });
const digest: StockDigest = {
    ulId: 'ul-a',
    soonBatches: [batch('Compresses'), batch('Gants')],
    expiredBatches: [],
    lowItems: [
        { id: 'm', name: 'Masques', ulId: 'ul-a', quantity: 1, minStock: 5 },
        { id: 'a', name: 'Attelles', ulId: 'ul-a', quantity: 1, minStock: 5 },
    ],
    keys: [],
};

const controls: ControlsDigest = {
    overdue: [
        { vehicle, controlType: 'CT', dueDate: '2027-01-05' },
        { vehicle: 'VPSP 753', controlType: 'REVISION', dueDate: null },
    ],
    soon: [{ vehicle: 'VL 20', controlType: 'POLLUTION', dueDate: '2027-01-30' }],
};

/** Textes convenus : N1 à N41 (N25 a deux textes, réservation et série ; N21 et N22 un résumé en plus ; N33 et N34 partagent un résumé ; N40 a un rappel). */
const TEXTS: [MailNotice, string, string][] = [
    [{ kind: 'reservation-requested', vehicle, start, end }, 'Demande de réservation à valider', 'Une demande de réservation de VL 18, du 05/01/2027 au 06/01/2027, attend une validation.'],
    [{ kind: 'recurrence-requested', vehicle, slots: 4 }, 'Demande de réservation récurrente à valider', 'Une demande de réservation récurrente de VL 18 (4 créneaux) attend une validation.'],
    [{ kind: 'reservation-validated', vehicle, start, end }, 'Réservation validée', 'Votre réservation de VL 18, du 05/01/2027 au 06/01/2027, a été validée.'],
    [{ kind: 'recurrence-validated', vehicle, slots: 4, skipped: 1 }, 'Réservations récurrentes validées', '4 créneaux de votre réservation récurrente de VL 18 ont été validés. 1 créneau en conflit a été ignoré.'],
    [{ kind: 'reservation-cancelled', vehicle, start, end }, 'Réservation annulée', 'Votre réservation de VL 18, du 05/01/2027 au 06/01/2027, a été annulée.'],
    [{ kind: 'recurrence-cancelled', vehicle, slots: 4, start, end: new Date('2027-01-26T17:00:00Z') }, 'Réservation récurrente annulée', '4 créneaux de votre réservation récurrente de VL 18, du 05/01/2027 au 26/01/2027, ont été annulés.'],
    [{ kind: 'expense-submitted' }, 'Note de frais à valider', 'Une note de frais attend votre validation.'],
    [{ kind: 'expense-awaiting-president' }, 'Note de frais à valider', "Une note de frais validée par le responsable d'activité attend votre validation."],
    [{ kind: 'expense-to-pay' }, 'Note de frais à payer', 'Une note de frais validée attend son paiement.'],
    [{ kind: 'expense-approved-by-manager' }, 'Note de frais validée par le responsable', "Votre note de frais a été validée par le responsable d'activité. Elle attend la validation du président."],
    [{ kind: 'expense-approved', awaitingPayment: true }, 'Note de frais validée', 'Votre note de frais a été validée. Elle attend son paiement.'],
    [{ kind: 'expense-rejected' }, 'Note de frais refusée', "Votre note de frais a été refusée. Le motif est dans l'appli."],
    [{ kind: 'expense-paid' }, 'Note de frais payée', 'Votre note de frais a été payée.'],
    [{ kind: 'checkout-data-corrected', vehicle }, 'Données à vérifier : VL 18', 'Le kilométrage ou le niveau de VL 18 a été corrigé à la prise du véhicule.'],
    [{ kind: 'checkout-incident', vehicle }, 'Incident signalé : VL 18', 'Un incident a été signalé à la prise de VL 18.'],
    [{ kind: 'checkin-incident', vehicle }, 'Incident signalé : VL 18', 'Un incident a été signalé au retour de VL 18.'],
    [{ kind: 'incident-declared', vehicle }, "Déclaration d'incident : VL 18", "Une déclaration d'incident a été envoyée pour VL 18."],
    [{ kind: 'vehicle-metrics-updated', vehicle }, 'Mise à jour de VL 18', 'Le kilométrage ou le niveau de VL 18 a été modifié à la main.'],
    [{ kind: 'suspicious-use', vehicle, distanceKm: 12 }, 'Utilisation à vérifier : VL 18', 'VL 18 a parcouru 12 km sans emprunt déclaré.'],
    [{ kind: 'task-assigned' }, 'Nouvelle tâche attribuée', 'Une tâche du suivi technique vous a été attribuée.'],
    [{ kind: 'desinfection-soon', vehicle, dueDate: '2027-01-05' }, 'Désinfection bientôt due : VL 18', 'La prochaine désinfection de VL 18 est à faire avant le 05/01/2027.'],
    [{ kind: 'desinfection-overdue', vehicle, dueDate: '2027-01-05' }, 'Désinfection dépassée : VL 18', 'La désinfection de VL 18 devait être faite avant le 05/01/2027.'],
    [
        {
            kind: 'desinfection-digest',
            alerts: ['VPSP 1', 'VPSP 2', 'VPSP 3', 'VPSP 4', 'VPSP 5', 'VPSP 6'].map((name, i) => ({
                key: name, stage: i === 0 ? 'overdue' as const : 'soon' as const, vehicle: { id: name, name, ulId: 'ul', nextDesinfMaxDate: '2027-01-05' },
            })),
        },
        'Désinfections : alertes du jour',
        '1 désinfection dépassée : VPSP 1 (05/01/2027). 5 désinfections bientôt dues : VPSP 2 (05/01/2027), VPSP 3 (05/01/2027), VPSP 4 (05/01/2027), VPSP 5 (05/01/2027) et 1 autre.',
    ],
    [{ kind: 'mission-incident' }, 'Incident de mission déclaré', "Un incident de mission a été déclaré. Le détail est dans l'appli."],
    [{ kind: 'mission-report-created' }, 'Nouveau rapport de mission', "Un nouveau rapport de mission a été enregistré. Le détail est dans l'appli."],
    [{ kind: 'stock-digest', digest }, 'Inventaire : alertes du jour', '2 lots bientôt périmés, 2 produits sous le stock minimum. Compresses, Gants, Masques et 1 autre'],
    [{ kind: 'reservation-assigned', vehicle, start, end, state: 'validated' }, 'Réservation faite à votre nom', 'Une réservation de VL 18, du 05/01/2027 au 06/01/2027, a été faite à votre nom. Elle est validée.'],
    [{ kind: 'recurrence-assigned', vehicle, start, end, slots: 4, state: 'validated' }, 'Réservation récurrente faite à votre nom', 'Une réservation récurrente de VL 18 (4 créneaux), du 05/01/2027 au 06/01/2027, a été faite à votre nom. Elle est validée.'],
    [{ kind: 'reservation-modified', vehicle, start, end, state: 'reopened' }, 'Réservation modifiée', 'Votre réservation de VL 18, du 05/01/2027 au 06/01/2027, a été modifiée. Elle est repassée en attente de validation.'],
    [{ kind: 'reservation-withdrawn', vehicle, start, end }, 'Réservation retirée', "Vous n'êtes plus le chauffeur de la réservation de VL 18, du 05/01/2027 au 06/01/2027."],
    [{ kind: 'reservation-to-revalidate', vehicle, start, end }, 'Réservation à revalider', "Les dates d'une réservation de VL 18 ont été modifiées. Elle va désormais du 05/01/2027 au 06/01/2027 et attend une nouvelle validation."],
    [{ kind: 'papers-expired', blockDate: '2027-01-06' }, 'Papiers à faire revalider', 'Vos papiers doivent être revalidés. Présentez-les à votre DLUS/DLAS ou à votre bureau local. Sans validation, vous ne pourrez plus emprunter de véhicule à partir du 06/01/2027.'],
    [{ kind: 'papers-block-soon', blockDate: '2027-01-06', daysLeft: 3 }, 'Papiers : blocage dans 3 jours', 'Vos papiers ne sont toujours pas validés. Présentez-les à votre DLUS/DLAS ou à votre bureau local. Sans validation, vous ne pourrez plus emprunter de véhicule dans 3 jours, à partir du 06/01/2027.'],
    [{ kind: 'papers-blocked', blockDate: '2027-01-06' }, 'Emprunt bloqué', "Vos papiers n'ont pas été validés à temps : vous ne pouvez plus emprunter de véhicule depuis le 06/01/2027. Présentez-les à votre DLUS/DLAS ou à votre bureau local."],
    [{ kind: 'papers-validated' }, 'Papiers validés', 'Vos papiers ont été validés. Vous pouvez emprunter un véhicule.'],
    [{ kind: 'papers-revoked', blockDate: '2027-01-06' }, 'Papiers à faire revalider', 'La vérification de vos papiers a été annulée. Présentez-les à votre DLUS/DLAS ou à votre bureau local. Sans validation, vous ne pourrez plus emprunter de véhicule à partir du 06/01/2027.'],
    [{ kind: 'controls-digest', digest: controls }, 'Contrôles des véhicules : alertes du jour', '2 contrôles dépassés : VL 18 (contrôle technique, 05/01/2027), VPSP 753 (révision, kilométrage atteint). 1 contrôle à prévoir sous 30 jours : VL 20 (contrôle pollution, 30/01/2027).'],
    [{ kind: 'task-due-tomorrow', count: 1, dueDate: '2027-01-05' }, 'Tâche pour demain', 'Une tâche du suivi technique qui vous est attribuée est à faire pour demain, le 05/01/2027.'],
    [{ kind: 'appointment-tomorrow', date: '2027-01-05', appointments: [{ vehicle, controlType: 'CT' }, { vehicle: 'VPSP 753', controlType: 'REVISION' }] }, 'Rendez-vous garage demain', 'Rendez-vous demain, le 05/01/2027 : VL 18 (contrôle technique), VPSP 753 (révision).'],
    [{ kind: 'vehicle-not-returned', vehicle, end }, 'Véhicule non rendu : VL 18', "La réservation de VL 18 s'est terminée le 06/01/2027, mais le retour du véhicule n'est pas enregistré dans l'appli."],
    [{ kind: 'reservation-waiting', vehicle, requests: [{ start, end }] }, 'Demande de réservation sans réponse', 'La demande de réservation de VL 18, du 05/01/2027 au 06/01/2027, attend toujours une validation.'],
    [{ kind: 'expense-waiting', toValidate: 1, toPay: 0 }, 'Note de frais en attente', 'Une note de frais attend votre validation depuis au moins 7 jours.'],
    [{ kind: 'expense-no-treasurer' }, 'Note de frais en attente : trésorier à définir', "Une note de frais validée attend son paiement, mais aucun trésorier n'est défini dans l'unité locale. Il faut en définir un dans la gestion des utilisateurs."],
    [{ kind: 'expense-waiting-no-treasurer', count: 2 }, 'Notes de frais en attente : trésorier à définir', "2 notes de frais attendent leur paiement depuis au moins 7 jours, mais aucun trésorier n'est défini dans l'unité locale. Il faut en définir un dans la gestion des utilisateurs."],
    [{ kind: 'mechanical-check-issues', vehicle }, 'Vérification mécanique : problème signalé (VL 18)', "La vérification mécanique mensuelle de VL 18 signale un ou plusieurs problèmes. Le détail est dans l'appli."],
    [{ kind: 'mechanical-check-skipped', vehicle }, 'Vérification mécanique non effectuée : VL 18', "La vérification mécanique mensuelle de VL 18 n'a pas été effectuée au retour."],
];

const LINK = 'https://flotte.example/vehicles/VL%2018';
const UNSUBSCRIBE = 'https://flotte.example/desinscription-mails?token=abc.def';
const render = (notice: MailNotice) => renderMail({ ...resolveNotice(notice), link: LINK, unsubscribeUrl: UNSUBSCRIBE });

describe('textes des mails', () => {
    it('couvre les 44 notifications (46 textes)', () => {
        expect(MAIL_NOTICE_KINDS).toHaveLength(46);
        expect(TEXTS.map(([notice]) => notice.kind).sort()).toEqual([...MAIL_NOTICE_KINDS].sort());
    });

    it.each(TEXTS)('$kind : objet et phrase convenus', (notice, subject, sentence) => {
        expect(resolveNotice(notice)).toMatchObject({ subject, sentence });
    });

    it('accorde au singulier', () => {
        expect(resolveNotice({ kind: 'papers-block-soon', blockDate: '2027-01-06', daysLeft: 1 }).subject).toBe('Papiers : blocage dans 1 jour');
        expect(resolveNotice({ kind: 'recurrence-requested', vehicle, slots: 1 }).sentence).toContain('(1 créneau)');
        expect(resolveNotice({ kind: 'recurrence-validated', vehicle, slots: 1, skipped: 0 }).sentence)
            .toBe('1 créneau de votre réservation récurrente de VL 18 a été validé.');
        expect(resolveNotice({ kind: 'recurrence-validated', vehicle, slots: 3, skipped: 2 }).sentence)
            .toContain('2 créneaux en conflit ont été ignorés.');
        expect(resolveNotice({ kind: 'recurrence-cancelled', vehicle, slots: 1, start, end }).sentence).toMatch(/^1 créneau .* a été annulé\.$/);
    });

    it('réservation en attente : jamais annoncée comme validée', () => {
        for (const kind of ['reservation-assigned', 'reservation-modified'] as const) {
            const { sentence } = resolveNotice({ kind, vehicle, start, end, state: 'pending' });
            expect(sentence).toMatch(/Elle est en attente de validation\.$/);
            expect(sentence).not.toContain('validée');
        }
    });

    it('note validée sans étape de paiement : la phrase s\'arrête là', () => {
        expect(resolveNotice({ kind: 'expense-approved', awaitingPayment: false }).sentence).toBe('Votre note de frais a été validée.');
    });

    it('rappels groupés : nombre, puis au plus quatre éléments nommés', () => {
        expect(resolveNotice({ kind: 'task-due-tomorrow', count: 3, dueDate: '2027-01-05' })).toMatchObject({
            subject: '3 tâches pour demain',
            sentence: '3 tâches du suivi technique qui vous sont attribuées sont à faire pour demain, le 05/01/2027.',
        });
        const appointments = ['A', 'B', 'C', 'D', 'E', 'F'].map(name => ({ vehicle: name, controlType: 'CT' as const }));
        expect(resolveNotice({ kind: 'appointment-tomorrow', date: '2027-01-05', appointments }).sentence).toMatch(/D \(contrôle technique\) et 2 autres\.$/);
        expect(resolveNotice({ kind: 'reservation-waiting', vehicle, requests: [{ start, end }, { start, end, slots: 3 }] }).sentence)
            .toBe('2 demandes de réservation de VL 18 attendent toujours une validation : du 05/01/2027 au 06/01/2027, du 05/01/2027 au 06/01/2027 (3 créneaux).');
        expect(resolveNotice({ kind: 'reservation-waiting', vehicle, requests: [{ start, end, slots: 3 }] }).sentence)
            .toBe('La demande de réservation récurrente de VL 18 (3 créneaux), du 05/01/2027 au 06/01/2027, attend toujours une validation.');
        expect(resolveNotice({ kind: 'expense-waiting', toValidate: 2, toPay: 1 })).toMatchObject({
            subject: 'Notes de frais en attente',
            sentence: '2 notes de frais attendent votre validation depuis au moins 7 jours. Une note de frais attend son paiement depuis au moins 7 jours.',
        });
        expect(resolveNotice({ kind: 'expense-waiting', toValidate: 0, toPay: 2 }).sentence)
            .toBe('2 notes de frais attendent leur paiement depuis au moins 7 jours.');
    });

    it('date une réservation de nuit au jour de Paris', () => {
        const night = new Date('2027-01-05T23:30:00Z');
        expect(resolveNotice({ kind: 'reservation-validated', vehicle, start: night, end: night }).sentence).toContain('du 06/01/2027');
    });

    it('seules les alertes calculées par une tâche planifiée portent cette origine', () => {
        expect(TEXTS.filter(([notice]) => resolveNotice(notice).origin === 'scheduled').map(([notice]) => notice.kind))
            .toEqual(['suspicious-use', 'desinfection-soon', 'desinfection-overdue', 'desinfection-digest', 'stock-digest', 'papers-expired', 'papers-block-soon', 'papers-blocked', 'controls-digest', 'task-due-tomorrow', 'appointment-tomorrow', 'vehicle-not-returned', 'reservation-waiting', 'expense-waiting', 'expense-waiting-no-treasurer']);
    });

    it('range chaque notification dans la catégorie du catalogue', () => {
        const byCategory = Object.groupBy(TEXTS.map(([notice]) => resolveNotice(notice)), n => n.category);
        expect(Object.fromEntries(Object.entries(byCategory).map(([k, v]) => [k, v?.length])))
            .toEqual({ reservations: 13, expenses: 10, vehicles: 15, missions: 2, inventory: 1, papers: 5 });
    });
});

describe('neutralité', () => {
    /** Données qu'un appelant ne devrait pas transmettre : aucune ne doit atteindre le mail. */
    const TRAPS = {
        requesterName: 'Camille Durand', email: 'camille@croix-rouge.fr', total: '123.45 €',
        reason: 'Motif confidentiel', title: 'Titre de tâche', missionName: 'Poste Gare du Nord', incident: 'ACR',
    };

    it.each(TEXTS)('$kind : ni nom, ni montant, ni motif, même transmis de force', (notice) => {
        const mail = render({ ...notice, ...TRAPS } as MailNotice);
        const content = [mail.subject, mail.text, mail.html].join('\n');
        for (const trap of Object.values(TRAPS)) expect(content).not.toContain(trap);
        expect(mail).toEqual(render(notice));
    });

    it.each(TEXTS.filter(([notice]) => 'vehicle' in notice))('$kind : nom de véhicule échappé, sur une seule ligne', (notice) => {
        const mail = render({ ...notice, vehicle: '<img src=x onerror="a()">\r\nBcc: x@y.fr' } as MailNotice);
        expect(mail.html).not.toContain('<img');
        expect(mail.html).toContain('&lt;img src=x onerror=&quot;a()&quot;&gt; Bcc: x@y.fr');
        expect(mail.subject).not.toMatch(/[\r\n]/);
    });

    it('résumé des contrôles : nom de véhicule échappé, sur une seule ligne', () => {
        const mail = render({ kind: 'controls-digest', digest: { overdue: [], soon: [{ ...controls.soon[0], vehicle: '<b>VL</b>\r\nBcc: x' }] } });
        expect(mail.html).toContain('&lt;b&gt;VL&lt;/b&gt; Bcc: x');
        expect(mail.html).not.toContain('<b>');
    });

    it('nom d\'article échappé', () => {
        const mail = render({ kind: 'stock-digest', digest: { ...digest, soonBatches: [batch('<b>Gants</b> & co')] } });
        expect(mail.html).toContain('&lt;b&gt;Gants&lt;/b&gt; &amp; co');
        expect(mail.html).not.toContain('<b>');
    });
});

describe('gabarit', () => {
    const notice = resolveNotice({ kind: 'task-assigned' });

    it('porte la phrase, le lien et la mention finale, en texte et en HTML', () => {
        const { subject, text, html } = renderMail({ ...notice, link: LINK, unsubscribeUrl: UNSUBSCRIBE });
        expect(subject).toBe('Nouvelle tâche attribuée');
        expect(text).toBe([
            'Une tâche du suivi technique vous a été attribuée.',
            `Ouvrir dans Martine : ${LINK}`,
            'Mail automatique de Martine. Les réponses ne sont pas lues.',
            `Ne plus recevoir ces mails : ${UNSUBSCRIBE}`,
        ].join('\n\n'));
        expect(html).toContain(`href="${LINK}"`);
        expect(html).toContain('Ouvrir dans Martine');
        expect(html).toContain(`href="${UNSUBSCRIBE}"`);
        expect(html).toContain('Les réponses ne sont pas lues.');
        expect(html).not.toContain('Destinataires prévus');
    });

    it('mail de test : objet « [TEST] » et nombre de destinataires prévus', () => {
        const { subject, text, html } = renderMail({ ...notice, link: LINK, unsubscribeUrl: UNSUBSCRIBE, plannedRecipients: 3 });
        expect(subject).toBe('[TEST] Nouvelle tâche attribuée');
        expect(text.endsWith('Destinataires prévus : 3')).toBe(true);
        expect(html).toContain('Destinataires prévus : 3');
    });

    it('échappe le lien dans le HTML', () => {
        const link = absoluteLink('/vehicles?vue=suivi&onglet=taches&tache=t1', 'https://flotte.example');
        expect(renderMail({ ...notice, link, unsubscribeUrl: UNSUBSCRIBE }).html).toContain('href="https://flotte.example/vehicles?vue=suivi&amp;onglet=taches&amp;tache=t1"');
    });

    it('rend le lien absolu, sans jamais sortir de l\'appli', () => {
        const origin = 'https://flotte.example';
        expect(absoluteLink('/vehicles/VL%2018', origin)).toBe('https://flotte.example/vehicles/VL%2018');
        for (const url of [undefined, '', '//evil.example/x', 'https://evil.example/', 'javascript:alert(1)', 'http://[']) {
            expect(absoluteLink(url, origin)).toBe('https://flotte.example/');
        }
    });
});
