'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import {
    Bell, Car, ChartColumn, CircleCheck, CircleQuestionMark, ClipboardList, Euro, Fuel, KeyRound, Package,
    PartyPopper, Rocket, Search, Settings, Shirt, TrendingUp, UserRound, Users, type LucideIcon,
} from 'lucide-react';
import { useMenuSettings } from '@/lib/contexts/MenuSettingsContext';
import { canSeeInventoryMenu, canSeeMenu, canSeeMissionsMenu, canSeeUniformsMenu, type MenuVisibility } from '@/lib/menuVisibility';
import type { UlOptionalFeature } from '@/lib/ul-features';
import { canAccessAdminPanel, canManageInventory, canManageMissionReports, canViewStatsPage, isAdminOrAbove, isInactive } from '@/lib/roles';

// ──────────────────────────────────────────────────────────────
// Tour Step Definitions
// ──────────────────────────────────────────────────────────────

interface TourStep {
    /** CSS selector or data-tour attribute to spotlight (null = full-screen info card) */
    target: string | null;
    /** Title of the tooltip/card */
    title: string;
    /** Body content (React nodes — no dangerouslySetInnerHTML) */
    body: React.ReactNode;
    /** Lucide icon displayed in the card header */
    icon: LucideIcon;
    /** Preferred tooltip position relative to the target */
    position?: 'top' | 'bottom';
}

const TOUR_STEPS: TourStep[] = [
    // ── PART 1: Dashboard ──
    {
        target: null,
        title: 'Bienvenue !',
        body: "Ce petit guide va vous montrer comment utiliser Martine. C'est parti !",
        icon: Rocket,
    },
    {
        target: '[data-tour="stats"]',
        title: 'Résumé de la flotte',
        body: "Ces compteurs résument la flotte en temps réel : nombre total de véhicules, disponibles, en mission et en maintenance.",
        icon: ChartColumn,
        position: 'bottom',
    },
    {
        target: '[data-tour="filters"]',
        title: 'Filtrer les véhicules',
        body: "Choisissez un statut pour n'afficher que ses véhicules : disponibles, en mission ou en maintenance. Choisissez « Tous » pour les revoir tous.",
        icon: Search,
        position: 'bottom',
    },
    {
        target: '[data-tour="vehicle-card"]',
        title: 'Carte véhicule',
        body: <>Chaque carte représente un véhicule. Vous y voyez son nom, immatriculation, kilométrage et statut, toujours écrit avec son icône (Disponible, En mission, Maintenance). <strong>Cliquez dessus</strong> pour accéder à sa fiche détaillée ; les actions secondaires y sont rangées sous <em>&ldquo;Plus d&apos;actions&rdquo;</em>.</>,
        icon: Car,
        position: 'bottom',
    },
    {
        target: '[data-tour="fuel-bar"]',
        title: 'Jauge carburant / batterie',
        body: <>La jauge indique le niveau de carburant ou de batterie. Pour les véhicules connectés (Renault), les données remontent <strong>en temps réel</strong> avec l&apos;autonomie restante.</>,
        icon: Fuel,
        position: 'top',
    },

    // ── PART 2: Navigation — page Véhicules (tous) ──
    {
        target: '[data-tour="nav-vehicles"]',
        title: 'Page Véhicules',
        body: <>Le menu <strong>Véhicules</strong> donne accès à la liste complète de la flotte avec filtres, kilométrage et statut de chaque véhicule.</>,
        icon: Car,
        position: 'bottom',
    },

    // ── PART 3: Check-out / Check-in (tous sauf INACTIF) ──
    {
        target: null,
        title: 'Emprunter & Rendre un véhicule',
        body: "Voyons maintenant comment fonctionne le processus d'emprunt et de retour d'un véhicule. C'est la fonctionnalité principale de l'application !",
        icon: KeyRound,
    },
    {
        target: null,
        title: 'Prendre un véhicule (Check-out)',
        body: (
            <>
                Depuis la page Véhicules (<em>&ldquo;Emprunter&rdquo;</em>), la fiche d&apos;un véhicule <strong>disponible</strong> (<em>&ldquo;Prendre le véhicule&rdquo;</em>) ou le <strong>QR code</strong> collé sur le véhicule. Un formulaire vous demandera :<br /><br />
                • <strong>Type de mission</strong> (DPS, PAPS, Maraude, etc.)<br />
                • <strong>État et propreté</strong> au départ<br />
                • <strong>Vérifications</strong> propres au véhicule (DSA s&apos;il en est équipé…)<br />
                • <strong>Photos</strong> avant départ, obligatoires dans certaines UL<br /><br />
                Votre identité est automatiquement remplie via votre compte Google.
            </>
        ),
        icon: Car,
    },
    {
        target: null,
        title: 'Le 2ème conducteur',
        body: (
            <>
                Vous pouvez ajouter un <strong>2ème conducteur</strong> de deux façons :<br /><br />
                • <strong>Au moment du départ</strong> : dans le formulaire de check-out, un champ optionnel permet de le sélectionner<br />
                • <strong>Pendant la mission</strong> : depuis la fiche véhicule, le bouton <em>&ldquo;Ajouter 2nd cond.&rdquo;</em> apparaît tant qu&apos;aucun 2ème conducteur n&apos;est assigné<br /><br />
                Le 2ème conducteur pourra <strong>lui aussi rendre le véhicule</strong> à la fin de la mission.
            </>
        ),
        icon: Users,
    },
    {
        target: null,
        title: 'Rendre un véhicule (Check-in)',
        body: (
            <>
                Quand la mission est terminée, cliquez sur <em>&ldquo;Rendre le véhicule&rdquo;</em>. Le formulaire demande :<br /><br />
                • <strong>Kilométrage</strong> et <strong>niveau de carburant</strong> actuels (sauf véhicules connectés)<br />
                • <strong>Place de stationnement</strong> où vous garez le véhicule<br />
                • <strong>État, propreté</strong> et vérifications propres au véhicule<br />
                • <strong>Photos</strong> au retour, obligatoires dans certaines UL<br />
                • <strong>Incident</strong> éventuel à signaler<br /><br />
                <strong>Qui peut rendre ?</strong> Le conducteur principal, le 2ème conducteur, un responsable véhicule ou un administrateur.
            </>
        ),
        icon: CircleCheck,
    },

    // ── PART 4: Notes de frais (menu visible) ──
    {
        target: '[data-tour="nav-expenses"]',
        title: 'Notes de frais',
        body: <>Le menu <strong>Frais</strong> permet de saisir une dépense, joindre ses justificatifs, signer la note et suivre sa validation jusqu&apos;au remboursement.</>,
        icon: Euro,
        position: 'bottom',
    },

    // ── PART 5: Statistiques (canViewStatsPage) ──
    {
        target: '[data-tour="nav-stats"]',
        title: 'Page Statistiques',
        body: <>Le menu <strong>Statistiques</strong> vous donne une vue analytique des emprunts : KPIs, graphiques par conducteur / véhicule / type de mission, et export CSV ou PDF.</>,
        icon: TrendingUp,
        position: 'bottom',
    },

    // ── PART 6: Missions — comptes rendus (mêmes règles que la Navbar) ──
    {
        target: '[data-tour="nav-missions"]',
        title: 'Comptes rendus de mission',
        body: <>Le menu <strong>Missions</strong> permet de saisir et consulter les comptes rendus opérationnels (DPS, PAPS, Réseaux) : interventions, équipage, matériel utilisé, incidents, rapport signé…</>,
        icon: ClipboardList,
        position: 'bottom',
    },

    // ── PART 7: Inventaire › Stock (mêmes règles que la Navbar) ──
    {
        target: '[data-tour="nav-inventory"]',
        title: 'Inventaire',
        body: (
            <>
                Le menu <strong>Inventaire › Stock</strong> permet de suivre le matériel de l&apos;UL :<br /><br />
                • Suivi des <strong>stocks</strong> par article et catégorie<br />
                • Alertes <strong>stock bas</strong> et <strong>dates d&apos;expiration</strong> proches<br />
                • Historique des mouvements et gestion des lots
            </>
        ),
        icon: Package,
        position: 'bottom',
    },

    // ── PART 8: Inventaire › Uniforme (menu visible) ──
    {
        target: '[data-tour="nav-inventory"]',
        title: 'Uniformes',
        body: <>Le menu <strong>Inventaire › Uniforme</strong> permet d&apos;emprunter une pièce par taille, de la rendre propre ou sale, et de marquer les pièces lavées.</>,
        icon: Shirt,
        position: 'bottom',
    },

    // ── PART 9: Administration (canAccessAdminPanel ; gestion des comptes : admin) ──
    {
        target: '[data-tour="nav-admin"]',
        title: 'Page Administration',
        body: <>Le menu <strong>Administration</strong> regroupe les utilisateurs, la <strong>validation des papiers</strong> des chauffeurs et les réglages ouverts à votre rôle.</>,
        icon: Settings,
        position: 'bottom',
    },
    {
        target: null,
        title: 'Gérer les utilisateurs',
        body: (
            <>
                Dans la page Administration, onglet <strong>Utilisateurs</strong>, vous pouvez :<br /><br />
                • <strong>Créer / supprimer</strong> des comptes<br />
                • Attribuer des <strong>rôles</strong> par UL (chauffeur, responsable, CI/RPAPS…)<br />
                • <strong>Valider les papiers</strong> des chauffeurs (permis, etc.)
            </>
        ),
        icon: UserRound,
    },
    {
        target: '[data-tour="notifications"]',
        title: 'Notifications',
        body: "La cloche rassemble ce qui vous concerne : réservations, notes de frais, incidents, échéances… Une pastille apparaît quand vous avez des notifications non lues.",
        icon: Bell,
        position: 'bottom',
    },

    // ── PART 10: Aide (tous) ──
    {
        target: '[data-tour="aide"]',
        title: "Page d'aide",
        body: <>Cette page centralise toutes les informations pratiques. Vous pouvez aussi y <strong>relancer ce tutoriel</strong> à tout moment.</>,
        icon: CircleQuestionMark,
        position: 'bottom',
    },
    {
        target: null,
        title: "Que trouve-t-on dans l'Aide ?",
        body: (
            <>
                La page Aide contient toutes les informations essentielles :<br /><br />
                • <strong>Assurance</strong> : numéro de police AXA XL Insurance<br />
                • <strong>Assistance</strong> : numéros AXA Assistance (France et étranger)<br />
                • <strong>Contacts opérationnels</strong> : DLUS, DLUSA, MOT, Onyx (cadre de permanence), Vigie, astreintes, COT, PCM…<br /><br />
                Un bouton <em>&ldquo;Enregistrer les contacts (VCard)&rdquo;</em> permet d&apos;<strong>enregistrer tous ces numéros dans votre téléphone</strong> en un clic.
            </>
        ),
        icon: ClipboardList,
    },

    // ── Fin (tous) ──
    {
        target: null,
        title: 'Vous êtes prêt !',
        body: <>Vous savez maintenant utiliser l&apos;application. N&apos;hésitez pas à consulter la page <strong>Aide</strong> pour retrouver les contacts utiles ou relancer ce tutoriel.<br /><br />Bonne route !</>,
        icon: PartyPopper,
    },
];

const LOCALSTORAGE_KEY = 'tour-completed';

/**
 * Check if an element is actually visible in the viewport
 * (not hidden inside a collapsed burger menu or off-screen container)
 */
function isElementVisible(el: Element): boolean {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    if (rect.right < 0 || rect.left > window.innerWidth) return false;
    if (rect.bottom < 0 || rect.top > window.innerHeight) return false;
    const style = window.getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    return true;
}

/** Programmatically open the burger menu (collapsed below 1180px, see globals.css) */
function openBurgerMenu() {
    const nav = document.querySelector('.header-nav');
    const overlay = document.querySelector('.nav-overlay');
    if (nav && !nav.classList.contains('open')) {
        nav.classList.add('open');
        overlay?.classList.add('open');
    }
}

/** Programmatically close the burger menu */
function closeBurgerMenu() {
    const nav = document.querySelector('.header-nav');
    const overlay = document.querySelector('.nav-overlay');
    if (nav?.classList.contains('open')) {
        nav.classList.remove('open');
        overlay?.classList.remove('open');
    }
}

// ──────────────────────────────────────────────────────────────
// Role-based step filtering
// ──────────────────────────────────────────────────────────────

/**
 * Returns the subset of TOUR_STEPS visible for a given set of user roles.
 *
 * Les étapes de menu suivent les conditions de la Navbar (rôle + réglage « Menus ») :
 * une étape ne doit jamais présenter un menu que l'utilisateur n'a pas.
 * Les cartes d'emprunt et la cloche sont masquées pour un compte inactif ;
 * « Gérer les utilisateurs » est réservée aux administrateurs.
 */
function buildActiveSteps(
    roles: string[],
    getVisibility: (key: string) => MenuVisibility,
    isFeatureEnabled: (feature: UlOptionalFeature) => boolean,
): TourStep[] {
    const isActive = !isInactive(roles);
    const isAdmin = isAdminOrAbove(roles);

    const checkoutTitles = new Set([
        'Emprunter & Rendre un véhicule',
        'Prendre un véhicule (Check-out)',
        'Le 2ème conducteur',
        'Rendre un véhicule (Check-in)',
    ]);

    return TOUR_STEPS.filter((step) => {
        switch (step.target) {
            case '[data-tour="nav-expenses"]':
                return isActive && isFeatureEnabled('expenses') && canSeeMenu(getVisibility('expenses'), roles);
            case '[data-tour="nav-stats"]':
                return canViewStatsPage(roles) && canSeeMenu(getVisibility('stats'), roles);
            case '[data-tour="nav-inventory"]':
                if (step.title === 'Uniformes') {
                    return isActive && isFeatureEnabled('uniforms') && canSeeUniformsMenu(getVisibility('uniforms'), roles);
                }
                return isFeatureEnabled('inventory') && (canAccessAdminPanel(roles) || canManageInventory(roles)) && canSeeInventoryMenu(getVisibility('inventory'), roles);
            case '[data-tour="nav-missions"]':
                return isActive
                    && isFeatureEnabled('missions')
                    && (canAccessAdminPanel(roles) || canManageMissionReports(roles) || roles.includes('CI/RPAPS'))
                    && canSeeMissionsMenu(getVisibility('missions'), roles);
            case '[data-tour="nav-admin"]':
                return canAccessAdminPanel(roles);
            case '[data-tour="notifications"]':
                return isActive;
        }

        if (step.title === 'Gérer les utilisateurs') return isAdmin;
        if (checkoutTitles.has(step.title)) return isActive;

        return true;
    });
}

// ──────────────────────────────────────────────────────────────

// Component
// ──────────────────────────────────────────────────────────────

export default function GuidedTour({ roles = [] }: { roles?: string[] }) {
    const { getVisibility, isFeatureEnabled } = useMenuSettings();
    const activeSteps = buildActiveSteps(roles, getVisibility, isFeatureEnabled ?? (() => true));

    const [isActive, setIsActive] = useState(false);
    const [step, setStep] = useState(0);
    const [spotlightRect, setSpotlightRect] = useState<DOMRect | null>(null);
    const [tooltipStyle, setTooltipStyle] = useState<React.CSSProperties>({});
    const [arrowClass, setArrowClass] = useState<'top' | 'bottom'>('top');
    const [targetHidden, setTargetHidden] = useState(false);
    const tooltipRef = useRef<HTMLDivElement>(null);
    const pathname = usePathname();

    // ── Start tour on first visit or when localStorage flag is cleared ──
    useEffect(() => {
        // Only start on the vehicles page / dashboard
        if (pathname !== '/vehicles' && pathname !== '/') return;

        const completed = localStorage.getItem(LOCALSTORAGE_KEY);
        if (!completed) {
            // Small delay to let the page render first
            const timer = setTimeout(() => setIsActive(true), 800);
            return () => clearTimeout(timer);
        }
    }, [pathname]);

    // ── Listen for custom event to restart the tour ──
    useEffect(() => {
        function handleRestart() {
            setStep(0);
            setIsActive(true);
        }
        window.addEventListener('restart-tour', handleRestart);
        return () => window.removeEventListener('restart-tour', handleRestart);
    }, []);

    // ── Open/close burger menu and scroll target into view ──
    useEffect(() => {
        if (!isActive) return;
        const currentStep = activeSteps[step];

        if (!currentStep?.target) {
            setTargetHidden(false);
            // Close burger menu if we move to a non-target step
            closeBurgerMenu();
            return;
        }

        const el = document.querySelector(currentStep.target);

        if (el && isElementVisible(el)) {
            // Element already visible — just scroll to it
            setTargetHidden(false);
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        // Check if the element is inside the burger menu (header-nav)
        if (el?.closest('.header-nav')) {
            openBurgerMenu();
            // Wait for the burger menu slide-in animation, then recheck visibility
            const timer = setTimeout(() => {
                if (el && isElementVisible(el)) {
                    setTargetHidden(false);
                    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                } else {
                    setTargetHidden(true);
                }
            }, 350);
            return () => clearTimeout(timer);
        }

        setTargetHidden(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- activeSteps is derived from roles prop on every render; including it would cause infinite loops. step/isActive are the true triggers.
    }, [isActive, step]);

    // ── Position the tooltip relative to the target element ──
    // All coordinates are viewport-relative (position: fixed) so we
    // use getBoundingClientRect() directly without adding scroll offsets.
    const positionTooltip = useCallback(() => {
        const currentStep = activeSteps[step];
        if (!currentStep?.target) {
            setSpotlightRect(null);
            setTooltipStyle({});
            return;
        }

        const el = document.querySelector(currentStep.target);
        if (!el || !isElementVisible(el)) {
            // Target not visible (e.g. inside collapsed burger menu)
            setSpotlightRect(null);
            setTooltipStyle({});
            setTargetHidden(true);
            return;
        }

        setTargetHidden(false);
        const rect = el.getBoundingClientRect();
        setSpotlightRect(rect);

        // Wait for tooltip to render so we can measure it
        requestAnimationFrame(() => {
            if (!tooltipRef.current) return;

            const tooltipHeight = tooltipRef.current.offsetHeight;
            const tooltipWidth = Math.min(380, window.innerWidth - 32);
            const padding = 16;
            const arrowOffset = 12;

            let top: number;
            let arrowPos: 'top' | 'bottom';

            const preferBottom = currentStep.position === 'bottom';
            const spaceBelow = window.innerHeight - rect.bottom;
            const spaceAbove = rect.top;

            if (preferBottom && spaceBelow > tooltipHeight + padding + arrowOffset) {
                top = rect.bottom + arrowOffset;
                arrowPos = 'top';
            } else if (!preferBottom && spaceAbove > tooltipHeight + padding + arrowOffset) {
                top = rect.top - tooltipHeight - arrowOffset;
                arrowPos = 'bottom';
            } else if (spaceBelow > spaceAbove) {
                top = rect.bottom + arrowOffset;
                arrowPos = 'top';
            } else {
                top = rect.top - tooltipHeight - arrowOffset;
                arrowPos = 'bottom';
            }

            // Horizontal centering (viewport-relative)
            let left = rect.left + rect.width / 2 - tooltipWidth / 2;
            left = Math.max(padding, Math.min(left, window.innerWidth - tooltipWidth - padding));

            setTooltipStyle({
                top: `${top}px`,
                left: `${left}px`,
                width: `${tooltipWidth}px`,
            });
            setArrowClass(arrowPos);
        });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- activeSteps is derived from roles prop on every render; including it would cause infinite re-positioning. step is the real trigger.
    }, [step]);

    useEffect(() => {
        if (!isActive) return;
        // Small delay to let scrollIntoView finish before positioning
        const timer = setTimeout(positionTooltip, 350);

        window.addEventListener('resize', positionTooltip);
        window.addEventListener('scroll', positionTooltip, true);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('resize', positionTooltip);
            window.removeEventListener('scroll', positionTooltip, true);
        };
    }, [isActive, step, positionTooltip]);

    // ── Navigation ──
    function next() {
        if (step < activeSteps.length - 1) {
            setStep(step + 1);
        } else {
            finish();
        }
    }

    function prev() {
        if (step > 0) setStep(step - 1);
    }

    function finish() {
        setIsActive(false);
        setStep(0);
        closeBurgerMenu();
        localStorage.setItem(LOCALSTORAGE_KEY, 'true');
    }

    // ── Render ──
    if (!isActive) return null;

    const currentStep = activeSteps[step];
    const StepIcon = currentStep.icon;
    const isInfoCard = !currentStep.target || targetHidden;
    const isLastStep = step === activeSteps.length - 1;
    const isFirstStep = step === 0;

    // Build clip-path for the spotlight hole (viewport-relative, no scroll offset)
    let clipPath: string | undefined;
    if (spotlightRect && !isInfoCard) {
        const pad = 8;
        const x = spotlightRect.left - pad;
        const y = spotlightRect.top - pad;
        const w = spotlightRect.width + pad * 2;
        const h = spotlightRect.height + pad * 2;
        const r = 12;
        clipPath = `
            polygon(
                0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%,
                ${x + r}px ${y}px,
                ${x + w - r}px ${y}px,
                ${x + w}px ${y + r}px,
                ${x + w}px ${y + h - r}px,
                ${x + w - r}px ${y + h}px,
                ${x + r}px ${y + h}px,
                ${x}px ${y + h - r}px,
                ${x}px ${y + r}px,
                ${x + r}px ${y}px
            )
        `;
    }

    const portal = (
        <div className="tour-overlay-wrapper">
            {/* Dark overlay with spotlight hole */}
            <div
                className="tour-overlay"
                style={clipPath ? { clipPath } : undefined}
                onClick={finish}
            />

            {/* Info card (centered, no spotlight) */}
            {isInfoCard && (
                <div className="tour-info-card" key={step}>
                    <div className="tour-info-icon"><StepIcon size={32} aria-hidden="true" /></div>
                    <h3 className="tour-info-title">{currentStep.title}</h3>
                    <div className="tour-info-body">
                        {currentStep.body}
                    </div>
                    <div className="tour-controls">
                        <div className="tour-controls-left">
                            {!isFirstStep && (
                                <button className="tour-btn tour-btn-back" onClick={prev}>
                                    ← Précédent
                                </button>
                            )}
                        </div>
                        <div className="tour-progress">
                            {activeSteps.map((_, i) => (
                                <span key={i} className={`tour-dot ${i === step ? 'active' : ''} ${i < step ? 'done' : ''}`} />
                            ))}
                        </div>
                        <div className="tour-controls-right">
                            {!isLastStep && (
                                <button className="tour-btn tour-btn-skip" onClick={finish}>
                                    Passer
                                </button>
                            )}
                            <button className="tour-btn tour-btn-next" onClick={next}>
                                {isLastStep ? "C'est parti !" : 'Suivant →'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Tooltip (positioned near spotlight) */}
            {!isInfoCard && (
                <div
                    ref={tooltipRef}
                    className={`tour-tooltip tour-arrow-${arrowClass}`}
                    style={tooltipStyle}
                    key={step}
                >
                    <div className="tour-tooltip-header">
                        <span className="tour-tooltip-icon"><StepIcon size={20} aria-hidden="true" /></span>
                        <span className="tour-tooltip-title">{currentStep.title}</span>
                    </div>
                    <div className="tour-tooltip-body">
                        {currentStep.body}
                    </div>
                    <div className="tour-controls">
                        <div className="tour-controls-left">
                            {!isFirstStep && (
                                <button className="tour-btn tour-btn-back" onClick={prev}>
                                    ←
                                </button>
                            )}
                        </div>
                        <div className="tour-progress">
                            {activeSteps.map((_, i) => (
                                <span key={i} className={`tour-dot ${i === step ? 'active' : ''} ${i < step ? 'done' : ''}`} />
                            ))}
                        </div>
                        <div className="tour-controls-right">
                            <button className="tour-btn tour-btn-skip" onClick={finish}>
                                Passer
                            </button>
                            <button className="tour-btn tour-btn-next" onClick={next}>
                                Suivant →
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );

    // Render via portal to avoid z-index issues
    if (typeof document === 'undefined') return null;
    return createPortal(portal, document.body);
}
