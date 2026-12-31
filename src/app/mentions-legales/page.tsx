'use client';

import Link from 'next/link';
import { ArrowLeft, FileText, Globe, Info, Mail, Server, Shield, ShieldCheck } from 'lucide-react';
import styles from './mentions.module.css';

export default function MentionsLegalesPage() {
    return (
        <div className={`page-container ${styles.page}`}>
            <div>
                <Link href="/" className="back-link">
                    <ArrowLeft size={16} aria-hidden="true" />
                    Retour à l’accueil
                </Link>
                <h1 className="page-title">Mentions Légales</h1>
                <p className="page-description">
                    Mentions Légales et Politique de confidentialité (RGPD) de l’application Martine.
                </p>
            </div>

            <section className={styles.section}>
                <h2 className="section-title">Éditeur du site</h2>
                <p>
                    Le site <strong>www.cr-chauffeur.vercel.app</strong> est édité par l’association Croix-Rouge (unité locale de Paris 18), association Loi 1901, dont les locaux sont situés au 12 rue du baigneur, 75018 Paris.
                </p>
                <div className={styles.grille}>
                    <div className="detail-card">
                        <h3 className="detail-card-title">Responsable de l’application</h3>
                        <p>Jean-Noël Durand</p>
                    </div>
                    <div className="detail-card">
                        <h3 className="detail-card-title">Contact</h3>
                        <p>
                            <a href="mailto:jeannoel.durand@croix-rouge.fr" className={styles.lien}>
                                jeannoel.durand@croix-rouge.fr
                            </a>
                        </p>
                    </div>
                </div>
            </section>

            <section className={styles.section}>
                <h2 className="section-title">Hébergement</h2>
                <div className={styles.grille}>
                    <div className="detail-card">
                        <h3 className={styles.titre}><Globe size={18} aria-hidden="true" />Hébergement du site</h3>
                        <p className={styles.texte}>
                            Le site est hébergé aux USA par <strong>Vercel</strong>, dont le siège social est situé au 440 N. Barranca Ave #4133 Covina California 91723 United States.
                        </p>
                    </div>
                    <div className="detail-card">
                        <h3 className={styles.titre}><Server size={18} aria-hidden="true" />Hébergement de la base de données</h3>
                        <p className={styles.texte}>
                            La base de données est hébergée en Ireland par <strong>Turso</strong>, dont le siège social est situé au 2093 Philadelphia Pike, #6336 Claymont, Delaware 19703 United States.
                        </p>
                    </div>
                </div>
            </section>

            <section className={styles.section}>
                <h2 className="section-title">Politique de confidentialité (RGPD)</h2>
                <div className="alerte info">
                    <ShieldCheck size={18} aria-hidden="true" />
                    <p>
                        La croix-rouge (unité locale de paris 18) s’engage à ce que la collecte et le traitement de vos données soient conformes au Règlement Général sur la Protection des Données (RGPD).
                    </p>
                </div>
                <div className={`detail-card ${styles.questions}`}>
                    <div>
                        <h3 className={styles.titre}><FileText size={18} aria-hidden="true" />Pourquoi collectons-nous vos données ?</h3>
                        <p className={styles.texte}>
                            Les données demandées (Nom, prénom, adresse email) sont strictement nécessaires pour vous identifier, sécuriser votre accès et vous permettre de vous connecter au site de l’association. Votre adresse email sert aussi à vous envoyer les notifications de l’application. Ces mails sont envoyés par Gmail (Google), qui traite votre adresse à cette fin.
                        </p>
                    </div>
                    <div>
                        <h3 className={styles.titre}><Shield size={18} aria-hidden="true" />Qui a accès à vos données ?</h3>
                        <p className={styles.texte}>
                            Vos données sont confidentielles. Elles sont uniquement accessibles par les administrateurs du site internet de l’association (constitués des cadres de vos unités locales ainsi que de toutes personnes désignées by ces derniers). Elles ne seront jamais vendues, louées ou partagées avec des tiers.
                        </p>
                    </div>
                    <div>
                        <h3 className={styles.titre}><Info size={18} aria-hidden="true" />Combien de temps sont-elles gardées ?</h3>
                        <p className={styles.texte}>
                            Vos données sont conservées tant que votre compte est actif. Si vous n’utilisez plus le site, votre compte et vos données seront supprimés si vous en faites la demande.
                        </p>
                    </div>
                    <div>
                        <h3 className={styles.titre}><Mail size={18} aria-hidden="true" />Quels sont vos droits ?</h3>
                        <p className={styles.texte}>
                            Conformément au RGPD, vous disposez d’un droit d’accès, de rectification et de suppression de vos données. Pour exercer ce droit, il vous suffit d’envoyer un email à l’adresse suivante :{" "}
                                <a href="mailto:jeannoel.durand@croix-rouge.fr" className={styles.lien}>
                                jeannoel.durand@croix-rouge.fr
                            </a>. Nous traiterons votre demande dans les plus brefs délais.
                        </p>
                    </div>
                </div>
            </section>
        </div>
    );
}
