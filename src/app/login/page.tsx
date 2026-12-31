import { signIn, auth } from "@/auth";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { isPreview, isDev } from "@/lib/env";
import { resolveCallbackUrl } from "@/lib/auth-callback-url";
import { PREVIEW_ACCOUNTS } from "@/lib/preview-accounts";
import Link from "next/link";
import { CircleX, FlaskConical } from "lucide-react";
import LogoCrf from "@/components/LogoCrf";
import PreviewAccountPicker from "./PreviewAccountPicker";
import styles from "./login.module.css";

const DEV_ROLES = [
    { key: 'superadmin', label: 'Super Admin' },
    { key: 'admin',      label: 'Admin' },
    { key: 'president',  label: 'Président' },
    { key: 'tresorier',  label: 'Trésorier' },
    { key: 'respo',      label: 'Responsable' },
    { key: 'cadre',      label: 'Cadre' },
    { key: 'respvehicule', label: 'Resp. véhicule' },
    { key: 'respuniforme', label: 'Resp. uniforme' },
    { key: 'respinventaire', label: 'Resp. inventaire' },
    { key: 'respmission', label: 'Resp. mission' },
    { key: 'respcom', label: 'Resp. communication' },
    { key: 'chvl',       label: 'Chauffeur' },
    { key: 'ci',         label: 'CI/RPAPS' },
    { key: 'guest',      label: 'Inactif' },
    { key: 'jeannoel',   label: 'Jean-Noël' },
] as const;

export default async function LoginPage(props: { searchParams: Promise<{ error?: string, callbackUrl?: string, q?: string }> }) {
    const session = await auth();
    if (session?.user) redirect("/");

    const searchParams = await props.searchParams;
    const error = searchParams?.error;
    const h = await headers();
    const host = h.get('x-forwarded-host') ?? h.get('host');
    const callbackUrl = resolveCallbackUrl(searchParams?.callbackUrl || '/', host);

    // Comptes one-click : dev ou preview
    const oneClickRoles = isPreview
        ? PREVIEW_ACCOUNTS.map(a => ({ key: a.key, label: a.label }))
        : isDev
            ? DEV_ROLES
            : null;

    return (
        <div className={styles.screen}>
            <div className={styles.card}>
                <LogoCrf height={36} />
                <h1 className="page-title">Martine</h1>

                {(isPreview || isDev) && (
                    <p className="status-badge attention">
                        <FlaskConical size={14} aria-hidden="true" />
                        {isPreview ? 'Environnement Preview' : 'Mode développement'}
                    </p>
                )}

                {/* Preview sur copie de la prod : choix d'un compte existant (rendu nul hors preview active) */}
                {isPreview && (
                    <PreviewAccountPicker
                        query={searchParams?.q ?? ''}
                        callbackUrl={callbackUrl}
                        rawCallbackUrl={searchParams?.callbackUrl}
                    />
                )}

                {/* Connexions one-click (dev ou preview) */}
                {oneClickRoles && (
                    <div>
                        <p className={styles.note}>
                            {isPreview
                                ? 'Comptes de test — sélectionne un rôle :'
                                : 'Connexion rapide sans OAuth — sélectionne un rôle à simuler :'}
                        </p>
                        <div className={styles.accounts}>
                            {oneClickRoles.map(({ key, label }) => (
                                <form key={key} action={async () => {
                                    "use server";
                                    await signIn('dev-credentials', { role: key, redirectTo: callbackUrl });
                                }}>
                                    <button type="submit" className={styles.account}>
                                        {label}
                                    </button>
                                </form>
                            ))}
                        </div>
                    </div>
                )}

                {/* Message prod (ni dev, ni preview) */}
                {!isDev && !isPreview && (
                    <p>
                        L&apos;accès à cette application est strictement réservé aux membres de la Croix-Rouge française.
                        Veuillez vous connecter avec votre adresse e-mail <strong>@croix-rouge.fr</strong>.
                    </p>
                )}

                {error === 'AccessDenied' && (
                    <div className="alerte danger" role="alert">
                        <CircleX size={18} aria-hidden="true" />
                        <span>Accès réservé aux adresses croix-rouge</span>
                    </div>
                )}

                {/* Bouton Google : masqué en preview */}
                {!isPreview && (
                    <form
                        action={async () => {
                            "use server";
                            await signIn("google", { redirectTo: callbackUrl });
                        }}
                    >
                        <button type="submit" className={`btn btn-secondary btn-lg ${styles.google}`}>
                            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
                                <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z" />
                                <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z" />
                                <path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z" />
                                <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z" />
                            </svg>
                            {isDev ? 'Connexion Google (prod)' : 'Continuer avec Google'}
                        </button>
                    </form>
                )}

                <p className={styles.legal}>
                    En vous connectant sur cette application, vous acceptez que la croix-rouge (unité locale de paris 18) mémorise votre nom, prénom et adresse email. Ces données sont uniquement utilisées pour vous permettre de vous connecter et de gérer votre accès au site. Pour exercer vos droits ou supprimer votre compte, consultez nos{" "}
                    <Link href="/mentions-legales">
                        mentions légales
                    </Link>.
                </p>
            </div>
        </div>
    );
}
