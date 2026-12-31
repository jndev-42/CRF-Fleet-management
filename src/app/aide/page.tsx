'use client';

import { useRouter } from 'next/navigation';
import { useDemoMode } from '@/lib/contexts/DemoContext';
import { useEffect, useState } from 'react';
import { Contact, FlaskConical, Globe, GraduationCap, LifeBuoy, LogOut, MapPin, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useUL } from '@/lib/contexts/ULContext';
import DemoRefreshButton from '@/components/demo/DemoRefreshButton';
import styles from './aide.module.css';

interface PhoneNum {
    label: string;
    number: string;
}

interface UL {
    id: string;
    name: string;
    slug: string;
    phoneNumbers: PhoneNum[];
}

/** Numéros de la Direction territoriale, communs à toutes les UL. */
const DT_CONTACTS: { title: string; phones: PhoneNum[] }[] = [
    {
        title: 'Direction 75',
        phones: [
            { label: 'Onyx (Cadre)', number: '01 84 83 28 00' },
            { label: 'Vigie (Dir)', number: '01 84 83 29 00' },
        ],
    },
    {
        title: 'Astreintes 75',
        phones: [
            { label: 'Logistique', number: '01 84 83 29 10' },
            { label: 'Santé', number: '01 84 83 29 20' },
            { label: 'Psy', number: '01 84 83 29 30' },
        ],
    },
    {
        title: 'COT 75',
        phones: [
            { label: 'Standard', number: '01 84 83 36 00' },
            { label: 'Alerte', number: '01 84 83 36 01' },
            { label: 'Tactique', number: '01 84 83 36 02' },
            { label: 'Santé', number: '01 84 83 36 03' },
            { label: 'Effectifs', number: '01 84 83 36 04' },
            { label: 'Logistique', number: '01 84 83 36 05' },
            { label: 'Coord.', number: '01 84 83 36 99' },
        ],
    },
    {
        title: 'PCM 75',
        phones: [
            { label: 'Standard', number: '01 84 83 28 50' },
            { label: 'Alerte', number: '01 84 83 28 51' },
            { label: 'Tactique', number: '01 84 83 28 52' },
            { label: 'Santé', number: '01 84 83 28 53' },
            { label: 'Logistique', number: '01 84 83 28 55' },
            { label: 'Urgence', number: '01 84 83 28 56' },
            { label: 'Chef PCM', number: '01 84 83 28 99' },
            { label: 'Chef Dispo', number: '01 84 83 28 98' },
        ],
    },
];

function PhoneLink({ number }: { number: string }) {
    return <a className={styles.numero} href={`tel:${number.replace(/[^\d+]/g, '')}`}>{number}</a>;
}

function PhoneCard({ title, phones }: { title: string; phones: PhoneNum[] }) {
    return (
        <div className="detail-card">
            <h3 className="detail-card-title">{title}</h3>
            {phones.length === 0 ? (
                <p className={styles.vide}>Aucun numéro configuré</p>
            ) : (
                <ul className={styles.lignes}>
                    {phones.map((phone, idx) => (
                        <li key={idx}>
                            <span className={styles.libelle}>{phone.label}</span>
                            <PhoneLink number={phone.number} />
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

export default function AidePage() {
    const router = useRouter();
    const { isDemoMode, isDemoAvailable, isDemoRefreshing, canRefreshDemo, toggleDemoMode } = useDemoMode();
    const canEnterDemo = (isDemoAvailable && !isDemoRefreshing) || isDemoMode;
    const { activeUL } = useUL();
    const [uls, setUls] = useState<UL[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch('/api/ul')
            .then(res => res.ok ? res.json() : { uls: [] })
            .then(data => {
                setUls(data.uls || []);
            })
            .catch(e => console.error('Erreur fetch UL:', e))
            .finally(() => setLoading(false));
    }, []);

    function handleRestartTour() {
        localStorage.removeItem('tour-completed');
        router.push('/');
        // Small delay to let navigation happen before dispatching the event
        setTimeout(() => {
            window.dispatchEvent(new Event('restart-tour'));
        }, 500);
    }

    return (
        <div className={`page-container ${styles.page}`}>
            <div className={styles.entete}>
                <div>
                    <h1 className="page-title">Aide & Contacts</h1>
                    <p className="page-description">Informations utiles et numéros d&apos;urgence</p>
                </div>
                <a href="/api/vcard" download="Annuaire_CRF_Paris.vcf" className="btn btn-primary">
                    <Contact size={16} aria-hidden="true" />
                    Enregistrer les contacts (VCard)
                </a>
            </div>

            <section className={styles.section}>
                <h2 className="section-title">Contacts Opérationnels & Situations</h2>
                <div className={styles.grille}>
                    {loading ? (
                        <div className="detail-card">
                            <h3 className="detail-card-title">Chargement...</h3>
                            <div className="loading-spinner" style={{ width: 20, height: 20 }} />
                        </div>
                    ) : (
                        uls
                            .filter(ul => !activeUL || ul.id === activeUL.id)
                            .map(ul => <PhoneCard key={ul.id} title={`${ul.name} (UL)`} phones={ul.phoneNumbers} />)
                    )}
                    {DT_CONTACTS.map(group => <PhoneCard key={group.title} {...group} />)}
                </div>
            </section>

            <section className={styles.section}>
                <h2 className="section-title">Véhicules : Assurance & Assistance</h2>
                <div className={styles.grille}>
                    <div className="detail-card">
                        <h3 className="detail-card-title">
                            <ShieldCheck size={16} aria-hidden="true" />
                            Assurance
                        </h3>
                        <ul className={styles.lignes}>
                            <li><span className={styles.libelle}>Assureur</span><span className={styles.valeur}>AXA XL INSURANCE</span></li>
                            <li><span className={styles.libelle}>Police N°</span><span className={styles.valeur}>FR00045796MO</span></li>
                        </ul>
                    </div>

                    <div className="detail-card">
                        <h3 className="detail-card-title">
                            <LifeBuoy size={16} aria-hidden="true" />
                            Assistance
                        </h3>
                        <ul className={styles.lignes}>
                            <li><span className={styles.libelle}>Assureur</span><span className={styles.valeur}>AXA ASSISTANCE</span></li>
                            <li><span className={styles.libelle}>Convention N°</span><span className={styles.valeur}>5004993</span></li>
                            <li>
                                <span className={styles.libelle}><MapPin className="icone-texte" aria-hidden="true" />France</span>
                                <PhoneLink number="01 55 92 13 58" />
                            </li>
                            <li>
                                <span className={styles.libelle}><Globe className="icone-texte" aria-hidden="true" />Étranger</span>
                                <PhoneLink number="+33 1 55 92 13 58" />
                            </li>
                        </ul>
                    </div>
                </div>
            </section>

            <section className={styles.section}>
                <h2 className="section-title">Prise en main</h2>
                <div className={`detail-card ${styles.action}`}>
                    <div className={styles.actionTexte}>
                        <h3 className={styles.actionTitre}>Tutoriel interactif</h3>
                        <p>Découvrez comment utiliser l&apos;application pas à pas.</p>
                    </div>
                    <button className="btn btn-secondary" onClick={handleRestartTour}>
                        <GraduationCap size={16} aria-hidden="true" />
                        Lancer le tutoriel
                    </button>
                </div>

                {/* Mode Démo : proposé si la base démo est prête ; toujours visible pour qui peut la recopier */}
                {(canEnterDemo || canRefreshDemo) && (
                    <div className={`detail-card ${styles.action}`}>
                        <div className={styles.actionTexte}>
                            <h3 className={styles.actionTitre}>Mode Démo</h3>
                            {!canEnterDemo ? (
                                <p>
                                    {isDemoRefreshing
                                        ? "Recopie de la base de démonstration en cours."
                                        : "La base de démonstration n'est pas disponible. Lancez une recopie pour la rendre accessible."}
                                </p>
                            ) : isDemoMode ? (
                                <div className="alerte attention">
                                    <TriangleAlert size={18} aria-hidden="true" />
                                    <span>Vous êtes en mode démo. Base de démonstration partagée, remise à zéro chaque nuit ou à la demande à partir des vraies données. Vos actions sont réellement enregistrées dans la démo, jamais dans la base réelle.</span>
                                </div>
                            ) : (
                                <p>Entraînez-vous sur une base de démonstration partagée, remise à zéro chaque nuit ou à la demande à partir des vraies données. Vos actions sont réellement enregistrées dans la démo, jamais dans la base réelle.</p>
                            )}
                        </div>
                        <div className={styles.boutons}>
                            {canEnterDemo && (
                                <button className="btn btn-secondary" onClick={toggleDemoMode}>
                                    {isDemoMode ? <LogOut size={16} aria-hidden="true" /> : <FlaskConical size={16} aria-hidden="true" />}
                                    {isDemoMode ? 'Quitter le mode démo' : 'Activer le mode démo'}
                                </button>
                            )}
                            <DemoRefreshButton />
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
