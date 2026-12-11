'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';

interface MissionsNavMenuProps {
    pathname: string;
    showReports: boolean;
    showPhotos: boolean;
    /** Ferme le menu mobile après un choix. */
    onNavigate: () => void;
}

const PHOTOS_PATH = '/missions/photos';

/**
 * Entrée « Missions » de la Navbar, avec son sous-menu : Rapports (`/missions`)
 * et Photos (`/missions/photos`). Seules les entrées autorisées s'affichent.
 * En bureau, liste déroulante ; dans le menu mobile, liste dépliée en place.
 */
export default function MissionsNavMenu({ pathname, showReports, showPhotos, onNavigate }: MissionsNavMenuProps) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    const onPhotos = pathname.startsWith(PHOTOS_PATH);
    const onReports = pathname.startsWith('/missions') && !onPhotos;
    const active = onPhotos || onReports;

    useEffect(() => {
        if (!open) return;
        const onDocClick = (e: MouseEvent) => {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', onDocClick);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDocClick);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    if (!showReports && !showPhotos) return null;

    const choose = () => { setOpen(false); onNavigate(); };

    return (
        <div className="nav-dropdown" ref={rootRef}>
            <button
                type="button"
                className={`nav-link nav-dropdown-toggle${active ? ' active' : ''}`}
                data-tour="nav-missions"
                aria-haspopup="true"
                aria-expanded={open}
                aria-controls="nav-missions-menu"
                onClick={() => setOpen(o => !o)}
            >
                Missions
                <ChevronDown size={14} aria-hidden="true" className="nav-dropdown-chevron" />
            </button>
            {open && (
                <ul id="nav-missions-menu" className="nav-dropdown-menu">
                    {showReports && (
                        <li>
                            <Link href="/missions" className={`nav-link nav-sublink${onReports ? ' active' : ''}`} aria-current={onReports ? 'page' : undefined} onClick={choose}>
                                Rapports
                            </Link>
                        </li>
                    )}
                    {showPhotos && (
                        <li>
                            <Link href={PHOTOS_PATH} className={`nav-link nav-sublink${onPhotos ? ' active' : ''}`} aria-current={onPhotos ? 'page' : undefined} onClick={choose}>
                                Photos
                            </Link>
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}
