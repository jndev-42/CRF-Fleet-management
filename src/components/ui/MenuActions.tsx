'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Ellipsis } from 'lucide-react';

interface MenuActionsProps {
    label?: string;
    /** Des `<button>`, un par action. */
    children: ReactNode;
}

/** Actions secondaires d'un écran, rangées sous un seul bouton. Se ferme au choix, au clic dehors et sur Échap. */
export default function MenuActions({ label = "Plus d'actions", children }: MenuActionsProps) {
    const ref = useRef<HTMLDetailsElement>(null);

    useEffect(() => {
        const close = () => { if (ref.current) ref.current.open = false; };
        const onPointerDown = (event: MouseEvent) => {
            if (!ref.current?.contains(event.target as Node)) close();
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || !ref.current?.open) return;
            close();
            ref.current.querySelector('summary')?.focus();
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, []);

    return (
        <details className="menu-actions" ref={ref}>
            <summary className="btn btn-secondary">
                <Ellipsis size={18} aria-hidden="true" />
                {label}
            </summary>
            <div className="menu-actions-list" onClick={() => { if (ref.current) ref.current.open = false; }}>
                {children}
            </div>
        </details>
    );
}
