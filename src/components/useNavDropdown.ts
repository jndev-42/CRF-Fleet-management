import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * État d'ouverture d'un sous-menu déroulant de la Navbar.
 * Ferme automatiquement le menu sur clic extérieur ou touche Escape.
 */
export function useNavDropdown() {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    const toggle = useCallback(() => setOpen(o => !o), []);
    const close = useCallback(() => setOpen(false), []);

    useEffect(() => {
        if (!open) return;
        const onDocClick = (e: MouseEvent) => {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onDocClick);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDocClick);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return { open, toggle, close, rootRef };
}
