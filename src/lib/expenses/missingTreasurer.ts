/**
 * Note de frais à payer dans une UL sans trésorier (serveur uniquement) : personne ne verrait
 * qu'elle attend. Le président et les admins sont prévenus qu'il faut définir un trésorier.
 */
import { ROLES } from '@/lib/roles';

/** Là où un rôle s'attribue. */
export const USERS_URL = '/users';

/** Président et admins de l'UL si elle n'a aucun trésorier actif, sinon `null`. */
export async function findTreasurerNaming(ulId: string): Promise<string[] | null> {
    const { findMailRecipients, findRoleRecipients } = await import('@/lib/push');
    if ((await findRoleRecipients([ROLES.TRESORIER], ulId)).length > 0) return null;
    return findMailRecipients('expense-no-treasurer', [ROLES.PRESIDENT, ROLES.ADMIN], ulId);
}

/**
 * Prévient par mail seulement, à la validation d'une note à rembourser. L'auteur de la validation
 * est compris : c'est souvent le président. Ne lève jamais.
 */
export async function mailMissingTreasurer(ulId: string): Promise<void> {
    try {
        const recipients = await findTreasurerNaming(ulId);
        if (!recipients?.length) return;
        const { notifyUsers } = await import('@/lib/push');
        await notifyUsers({
            userIds: [], mailUserIds: recipients, title: '', message: '',
            mail: { kind: 'expense-no-treasurer' }, url: USERS_URL, ulId,
        });
    } catch (error) {
        console.error('Failed to send missing treasurer mail:', error);
    }
}
