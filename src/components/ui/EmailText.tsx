/** Adresse mail qui passe à la ligne avant son « @ », pas au milieu d'un mot. */
export default function EmailText({ email }: { email: string | null | undefined }) {
    const at = email?.lastIndexOf('@') ?? -1;
    if (!email || at < 1) return <>{email}</>;
    return <>{email.slice(0, at)}<wbr />{email.slice(at)}</>;
}
