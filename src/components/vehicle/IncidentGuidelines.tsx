import { Camera, Car, Clock, TriangleAlert } from 'lucide-react';

/**
 * Consignes affichées à l'utilisateur avant de déclarer un incident véhicule.
 */
const linkStyle = { color: 'inherit', textDecoration: 'underline', fontWeight: 600 } as const;
const sectionTitleStyle = { display: 'flex', margin: '20px 0 8px', fontSize: 15, fontWeight: 600 } as const;
const listStyle = { paddingLeft: 20, margin: 0 } as const;
const itemStyle = { marginBottom: 8 } as const;

export default function IncidentGuidelines() {
    return (
        <div style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--encre)' }}>
            <h3 style={{ marginBottom: 12, fontFamily: 'var(--police-section)', fontSize: 18, lineHeight: '24px', fontWeight: 400 }}>
                Consignes en cas d&apos;incident
            </h3>

            <div className="alerte danger">
                <TriangleAlert size={18} aria-hidden="true" />
                <span>
                    En cas de danger ou de blessé, appelez immédiatement le{' '}
                    <a href="tel:15" style={linkStyle}>15 (SAMU)</a>, le{' '}
                    <a href="tel:18" style={linkStyle}>18 (Pompiers)</a>, le{' '}
                    <a href="tel:17" style={linkStyle}>17 (Police / Gendarmerie)</a> ou le{' '}
                    <a href="tel:112" style={linkStyle}>112</a> (numéro d&apos;urgence européen).
                </span>
            </div>

            <h4 className="avec-icone" style={sectionTitleStyle}><Car size={16} aria-hidden="true" />Accident ou incident de circulation</h4>
            <ol style={listStyle}>
                <li style={itemStyle}>
                    <strong>Sécurisez la zone</strong> — coupez le moteur, allumez les feux de détresse, enfilez le gilet
                    de sécurité et placez le triangle de présignalisation si vous pouvez le faire sans danger.
                </li>
                <li style={itemStyle}>
                    <strong>Secourez les victimes</strong> — alertez les secours (15, 18 ou 112) et prodiguez les premiers
                    secours dans la limite de votre formation.
                </li>
                <li style={itemStyle}>
                    <strong>Prévenez Onyx</strong>, le cadre de permanence :{' '}
                    <a href="tel:0184832800" style={linkStyle}>01 84 83 28 00</a>.
                </li>
                <li style={itemStyle}>
                    <strong>Remplissez le constat amiable</strong> avec l&apos;autre conducteur, sans reconnaître de
                    responsabilité. Notez l&apos;identité, la plaque et l&apos;assureur de l&apos;autre conducteur, ainsi
                    que les coordonnées des témoins. Si l&apos;autre partie refuse le constat ou prend la fuite, notez sa
                    plaque et appelez la police (<a href="tel:17" style={linkStyle}>17</a>). Le constat doit être
                    transmis à l&apos;assurance sous 5 jours ouvrés.
                </li>
                <li style={itemStyle}>
                    <strong>Photographiez</strong> les dégâts, la position des véhicules, les plaques d&apos;immatriculation
                    et le constat avant tout déplacement des véhicules, sauf si la sécurité l&apos;impose.
                </li>
            </ol>

            <h4 className="avec-icone" style={sectionTitleStyle}><Camera size={16} aria-hidden="true" />Flash radar ou infraction</h4>
            <ul style={listStyle}>
                <li style={itemStyle}>
                    L&apos;avis de contravention est envoyé à l&apos;UL, titulaire de la carte grise, qui doit désigner
                    le conducteur dans les 45 jours suivant l&apos;envoi de l&apos;avis.
                </li>
                <li style={itemStyle}>
                    Déclarez le flash dès que possible, avec la date, le lieu et le n° de fiche inter, pour que l&apos;UL
                    puisse identifier qui conduisait.
                </li>
            </ul>

            <h4 className="avec-icone" style={sectionTitleStyle}><Clock size={16} aria-hidden="true" />Délai de déclaration</h4>
            <p style={{ margin: 0 }}>
                Déclarez l&apos;incident dans cette application <strong>dans les 24 heures</strong> en complétant le
                formulaire qui suit (date, lieu, n° de fiche inter et, pour un accident, les dégâts, les appels passés,
                le constat et les photos).
            </p>
        </div>
    );
}
