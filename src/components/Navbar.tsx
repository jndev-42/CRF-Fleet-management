"use client"

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { ThemeToggle } from "@/components/ThemeToggle";
import SeasonalThemeToggle from "@/components/themes/SeasonalThemeToggle";
import { NotificationBell } from "@/components/NotificationBell";
import { usePush } from '@/components/PushProvider';
import { User } from 'next-auth';
import { useMenuSettings } from '@/lib/contexts/MenuSettingsContext';
import { canSeeInventoryMenu, canSeeMenu, canSeeMissionsMenu, canSeeUniformsMenu } from '@/lib/menuVisibility';
import type { UlOptionalFeature } from '@/lib/ul-features';
import { useUL } from '@/lib/contexts/ULContext';
import { isAdminOrAbove, canAccessAdminPanel, canManageInventory, canManageMissionReports, canViewMissionPhotos, canViewDtStats, isInactive } from '@/lib/roles';
import InventoryNavMenu from '@/components/inventory/InventoryNavMenu';
import MissionsNavMenu from '@/components/missions/MissionsNavMenu';

const isPreview = process.env.NEXT_PUBLIC_APP_ENV === 'preview';

type NavbarProps = {
    user?: User & { roles?: string[] };
};

export default function Navbar({ user }: NavbarProps) {
    const [isOpen, setIsOpen] = useState(false);
    const pathname = usePathname();
    const { detachDevice } = usePush();
    const { getVisibility, isFeatureEnabled } = useMenuSettings();
    const { activeUL, availableULs, switchUL, isMultiUL, availableDTs, activeDT, switchDT } = useUL();

    const userRoles = user?.roles ?? [];
    const featureEnabled = (feature: UlOptionalFeature) => (isFeatureEnabled ? isFeatureEnabled(feature) : true);

    // DT active : le menu se limite aux véhicules (CAP-3).
    const inDt = activeDT !== null;
    const hasDtChoice = availableDTs.length > 0;
    const showInventoryStock = !inDt && featureEnabled('inventory') && (canAccessAdminPanel(userRoles) || canManageInventory(userRoles)) && canSeeInventoryMenu(getVisibility('inventory'), userRoles);
    const showInventoryUniforms = !inDt && featureEnabled('uniforms') && !isInactive(userRoles) && canSeeUniformsMenu(getVisibility('uniforms'), userRoles);

    const handleScopeChange = (value: string) => {
        const [kind, id] = [value.slice(0, value.indexOf(':')), value.slice(value.indexOf(':') + 1)];
        if (kind === 'dt') void switchDT(id);
        else void switchUL(id);
    };

    const ulLabel = activeUL ? `Unité Locale ${activeUL.name}` : 'Unité Locale';

    // L'abonnement push de l'appareil est retiré avant la déconnexion (le compte suivant se réabonnera).
    const handleSignOut = async () => {
        // Plafonné : un service push injoignable ne doit jamais empêcher la déconnexion.
        await Promise.race([detachDevice(), new Promise<void>(resolve => setTimeout(resolve, 3000))]);
        await signOut({ callbackUrl: '/login' });
    };

    return (
        <header className="header" role="banner">
            <a href="#main-content" className="skip-link">Aller au contenu principal</a>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <Link href="/vehicles" className="header-brand" style={{ gap: '8px' }}>
                    <Image src="/crf-logo.svg" alt="Croix-Rouge Française" className="header-logo" width={40} height={40} />
                    <div className="header-title">Martine</div>
                </Link>
                {/* Badge environnement Preview */}
                {isPreview && (
                    <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '2px 9px',
                        borderRadius: 99,
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: '0.07em',
                        textTransform: 'uppercase',
                        background: 'rgba(234, 179, 8, 0.18)',
                        color: '#ca8a04',
                        border: '1px solid rgba(234, 179, 8, 0.4)',
                        flexShrink: 0,
                        userSelect: 'none',
                    }}>
                        Preview
                    </span>
                )}
                {isMultiUL || hasDtChoice ? (
                    <div style={{ display: 'flex', alignItems: 'center', alignSelf: 'center', marginTop: '2px' }}>
                        <select
                            className="ul-switcher"
                            value={activeDT ? `dt:${activeDT.id}` : `ul:${activeUL?.id ?? ''}`}
                            onChange={e => handleScopeChange(e.target.value)}
                            aria-label={hasDtChoice ? "Changer d'Unité Locale ou de Direction Territoriale" : "Changer d'Unité Locale"}
                        >
                            {hasDtChoice ? (
                                <>
                                    <optgroup label="Unités Locales">
                                        {availableULs.map(ul => (
                                            <option key={ul.id} value={`ul:${ul.id}`}>UL {ul.name}</option>
                                        ))}
                                    </optgroup>
                                    <optgroup label="Directions territoriales">
                                        {availableDTs.map(dt => (
                                            <option key={dt.id} value={`dt:${dt.id}`}>{dt.name}</option>
                                        ))}
                                    </optgroup>
                                </>
                            ) : (
                                availableULs.map(ul => (
                                    <option key={ul.id} value={`ul:${ul.id}`}>
                                        UL {ul.name}
                                    </option>
                                ))
                            )}
                        </select>
                    </div>
                ) : (
                    <div className="header-subtitle" style={{ alignSelf: 'center', marginTop: '2px', opacity: 0.85 }}>
                        {ulLabel}
                    </div>
                )}
            </div>

            {user && (
                <>
                    {/* Burger button */}
                    <button
                        className="burger-btn"
                        onClick={() => setIsOpen(!isOpen)}
                        aria-label="Ouvrir le menu de navigation"
                        aria-expanded={isOpen}
                        aria-controls="mobile-nav"
                    >
                        {isOpen ? (
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 12h18M3 6h18M3 18h18" />
                            </svg>
                        )}
                    </button>

                    {/* Navigation overlay/menu */}
                    <div className={`nav-overlay ${isOpen ? 'open' : ''}`} onClick={() => setIsOpen(false)} aria-hidden="true" />
                    <nav
                        id="mobile-nav"
                        className={`header-nav ${isOpen ? 'open' : ''}`}
                        role="navigation"
                        aria-label="Navigation principale"
                        aria-hidden={!isOpen}
                    >
                        <div className="nav-header-mobile">
                            <span className="nav-header-title">Menu</span>
                            <button className="burger-close" onClick={() => setIsOpen(false)}>
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                        <Link href="/vehicles" className={`nav-link${pathname.startsWith('/vehicles') || pathname === '/' ? ' active' : ''}`} data-tour="nav-vehicles" onClick={() => setIsOpen(false)} aria-current={pathname.startsWith('/vehicles') || pathname === '/' ? 'page' : undefined}>Véhicules</Link>
                        {!inDt && featureEnabled('expenses') && canSeeMenu(getVisibility('expenses'), userRoles) && (
                            <Link href="/expenses" className={`nav-link${pathname === '/expenses' ? ' active' : ''}`} data-tour="nav-expenses" onClick={() => setIsOpen(false)} aria-current={pathname === '/expenses' ? 'page' : undefined}>Frais</Link>
                        )}
                        {(inDt ? canViewDtStats(userRoles) : !isInactive(userRoles)) && canSeeMenu(getVisibility('stats'), userRoles) && (
                            <Link href="/stats" className={`nav-link${pathname === '/stats' ? ' active' : ''}`} data-tour="nav-stats" onClick={() => setIsOpen(false)} aria-current={pathname === '/stats' ? 'page' : undefined}>Statistiques</Link>
                        )}
                        {(showInventoryStock || showInventoryUniforms) && (
                            <InventoryNavMenu
                                pathname={pathname}
                                showStock={showInventoryStock}
                                showUniforms={showInventoryUniforms}
                                onNavigate={() => setIsOpen(false)}
                            />
                        )}
                        {!inDt && featureEnabled('missions') && canSeeMissionsMenu(getVisibility('missions'), userRoles) && (
                            <MissionsNavMenu
                                pathname={pathname}
                                showReports={isAdminOrAbove(userRoles) || canAccessAdminPanel(userRoles) || canManageMissionReports(userRoles) || userRoles.includes('CI/RPAPS')}
                                showPhotos={canViewMissionPhotos(userRoles)}
                                onNavigate={() => setIsOpen(false)}
                            />
                        )}
                        {!inDt && canAccessAdminPanel(userRoles) && (
                            <Link href="/users" className={`nav-link${pathname === '/users' ? ' active' : ''}`} data-tour="nav-admin" onClick={() => setIsOpen(false)} aria-current={pathname === '/users' ? 'page' : undefined}>Administration</Link>
                        )}
                        {!inDt && <Link href="/aide" className={`nav-link${pathname === '/aide' ? ' active' : ''}`} data-tour="aide" onClick={() => setIsOpen(false)} aria-current={pathname === '/aide' ? 'page' : undefined}>Aide</Link>}

                        <div className="nav-actions">
                            {!isInactive(userRoles) && (
                                <span data-tour="notifications"><NotificationBell onNavigate={() => setIsOpen(false)} /></span>
                            )}
                            <SeasonalThemeToggle />
                            <ThemeToggle />
                            <button
                                className="btn btn-danger nav-logout-btn"
                                title={user.email || ''}
                                aria-label="Se déconnecter"
                                onClick={handleSignOut}
                            >
                                Déconnexion
                            </button>
                        </div>
                    </nav>
                </>
            )}

            {!user && <div className="nav-actions" style={{ marginLeft: 'auto' }}><ThemeToggle /></div>}
        </header>
    );
}
