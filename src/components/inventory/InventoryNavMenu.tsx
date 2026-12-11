'use client';

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { useNavDropdown } from '@/components/useNavDropdown';

interface InventoryNavMenuProps {
    pathname: string;
    showStock: boolean;
    showUniforms: boolean;
    /** Ferme le menu mobile après un choix. */
    onNavigate: () => void;
}

/**
 * Entrée « Inventaire » de la Navbar, avec son sous-menu : Stock (`/inventory`)
 * et Uniforme (`/uniforms`). Seules les entrées autorisées s'affichent.
 * En bureau, liste déroulante ; dans le menu mobile, liste dépliée en place.
 */
export default function InventoryNavMenu({ pathname, showStock, showUniforms, onNavigate }: InventoryNavMenuProps) {
    const { open, toggle, close, rootRef } = useNavDropdown();

    const onStock = pathname === '/inventory' || pathname.startsWith('/inventory/');
    const onUniforms = pathname === '/uniforms' || pathname.startsWith('/uniforms/');
    const active = onStock || onUniforms;

    if (!showStock && !showUniforms) return null;

    const choose = () => { close(); onNavigate(); };

    return (
        <div className="nav-dropdown" ref={rootRef}>
            <button
                type="button"
                className={`nav-link nav-dropdown-toggle${active ? ' active' : ''}`}
                data-tour="nav-inventory"
                aria-haspopup="true"
                aria-expanded={open}
                aria-controls="nav-inventory-menu"
                onClick={toggle}
            >
                Inventaire
                <ChevronDown size={14} aria-hidden="true" className="nav-dropdown-chevron" />
            </button>
            {open && (
                <ul id="nav-inventory-menu" className="nav-dropdown-menu">
                    {showStock && (
                        <li>
                            <Link
                                href="/inventory"
                                className={`nav-link nav-sublink${onStock ? ' active' : ''}`}
                                aria-current={onStock ? 'page' : undefined}
                                onClick={choose}
                            >
                                Stock
                            </Link>
                        </li>
                    )}
                    {showUniforms && (
                        <li>
                            <Link
                                href="/uniforms"
                                className={`nav-link nav-sublink${onUniforms ? ' active' : ''}`}
                                aria-current={onUniforms ? 'page' : undefined}
                                onClick={choose}
                            >
                                Uniforme
                            </Link>
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}
