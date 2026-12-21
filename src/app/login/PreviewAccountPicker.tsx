import { signIn } from "@/auth";
import { prodDb } from "@/lib/db";
import { isPreviewLoginEnabled, searchPreviewAccounts, PREVIEW_SEARCH_LIMIT, type PreviewAccount } from "@/lib/previewLogin";

/**
 * Sélecteur de compte d'une preview (Server Component, rendu par `/login`).
 * Recherche par `?q=` (formulaire GET, sans JavaScript) ; chaque compte trouvé ouvre une
 * session `preview-user` à son nom. Ne rend rien hors d'une preview active (`isPreviewLoginEnabled`).
 * Champ non contrôlé (`defaultValue`) : exception assumée, un Server Component n'a pas d'état.
 */
export default async function PreviewAccountPicker({ query, callbackUrl, rawCallbackUrl }: {
    query: string;
    callbackUrl: string;
    rawCallbackUrl?: string;
}) {
    if (!isPreviewLoginEnabled()) return null;

    let accounts: PreviewAccount[] = [];
    let failed = false;
    try {
        accounts = await searchPreviewAccounts(prodDb, query);
    } catch (e) {
        console.error("Recherche des comptes preview impossible :", e);
        failed = true;
    }
    const searched = query.trim().length >= 2;

    return (
        <section
            aria-labelledby="preview-picker-title"
            style={{
                background: 'rgba(234, 179, 8, 0.06)',
                border: '1px solid rgba(234, 179, 8, 0.3)',
                borderRadius: 'var(--radius-sm)',
                padding: '16px 20px',
                maxWidth: 440,
                margin: '0 auto 16px auto',
                width: '100%',
                textAlign: 'left',
            }}
        >
            <h2 id="preview-picker-title" style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 4px 0' }}>
                Se connecter avec un compte de la base
            </h2>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 12px 0' }}>
                Copie de la prod : rôles, UL et DT du compte choisi, sans mot de passe.
            </p>
            <form method="get" action="/login" role="search" style={{ display: 'flex', gap: 8 }}>
                {rawCallbackUrl && <input type="hidden" name="callbackUrl" value={rawCallbackUrl} />}
                <label htmlFor="preview-account-search" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>
                    Nom ou email
                </label>
                <input
                    id="preview-account-search"
                    name="q"
                    type="search"
                    className="form-input"
                    placeholder="Nom ou email (2 caractères min.)"
                    defaultValue={query}
                    minLength={2}
                    autoComplete="off"
                    style={{ flex: 1 }}
                />
                <button type="submit" className="btn btn-secondary">Chercher</button>
            </form>

            {failed && (
                <p role="alert" style={{ fontSize: 13, color: 'var(--error-text)', margin: '12px 0 0 0' }}>
                    Recherche impossible : base de preview injoignable.
                </p>
            )}
            {!failed && searched && accounts.length === 0 && (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '12px 0 0 0' }}>
                    Aucun compte @croix-rouge.fr ne correspond.
                </p>
            )}
            {accounts.length > 0 && (
                <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {accounts.map((a) => (
                        <li key={a.email}>
                            <form action={async () => {
                                "use server";
                                await signIn('preview-user', { email: a.email, redirectTo: callbackUrl });
                            }}>
                                <button
                                    type="submit"
                                    aria-label={`Se connecter en tant que ${a.name}`}
                                    style={{
                                        width: '100%',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'flex-start',
                                        gap: 2,
                                        padding: '8px 12px',
                                        background: 'var(--bg-card)',
                                        border: '1px solid var(--border-primary)',
                                        borderRadius: 'var(--radius-sm)',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                    }}
                                >
                                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{a.name}</span>
                                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                        {a.email}{a.ulName ? ` · ${a.ulName}` : ' · sans UL'}{a.roles.length > 0 ? ` · ${a.roles.join(', ')}` : ''}
                                    </span>
                                </button>
                            </form>
                        </li>
                    ))}
                </ul>
            )}
            {accounts.length === PREVIEW_SEARCH_LIMIT && (
                <p style={{ fontSize: 12, color: 'var(--text-tertiary)', margin: '8px 0 0 0' }}>
                    {PREVIEW_SEARCH_LIMIT} premiers résultats : précise la recherche.
                </p>
            )}
        </section>
    );
}
