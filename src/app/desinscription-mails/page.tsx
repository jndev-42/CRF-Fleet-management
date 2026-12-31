import type { Metadata } from 'next';
import { Link2Off } from 'lucide-react';
import { mailCategoryLabel } from '@/lib/mail/categories';
import { verifyUnsubscribeToken } from '@/lib/mail/unsubscribe';
import UnsubscribeForm from './UnsubscribeForm';

export const metadata: Metadata = {
    title: 'Désinscription des mails | Martine',
    robots: { index: false, follow: false },
    // Le jeton est dans l'adresse de la page.
    referrer: 'no-referrer',
};

/**
 * Page publique ouverte depuis le bas d'un mail. L'afficher ne change rien et ne lit pas la base :
 * elle ne nomme que la catégorie, jamais le compte.
 */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
    const { token } = await searchParams;
    const claims = verifyUnsubscribeToken(token);

    return (
        <div className="page-container" style={{ maxWidth: 520, margin: '0 auto' }}>
            <h1 className="page-title" style={{ marginBottom: 16 }}>Ne plus recevoir de mails</h1>
            {claims && typeof token === 'string' ? (
                <div className="detail-card">
                    <UnsubscribeForm token={token} categoryLabel={mailCategoryLabel(claims.category)} />
                </div>
            ) : (
                <div role="alert" className="alerte attention">
                    <Link2Off size={18} aria-hidden="true" />
                    <p>
                        Ce lien n’est pas valable : il est incomplet ou trop ancien. Vous pouvez régler vos mails dans
                        Martine : ouvrez la cloche, puis « Réglages des mails ».
                    </p>
                </div>
            )}
        </div>
    );
}
