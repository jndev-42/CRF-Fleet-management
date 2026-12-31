import { CircleParking, Landmark, Phone } from 'lucide-react';
import type { UL } from './ULsTab';
import styles from './ULsTab.module.css';

interface ULCardProps {
    ul: UL;
    canEdit: boolean;
    canDelete: boolean;
    onEdit: () => void;
    onDelete: () => void;
}

/** Une UL de la liste : rattachement, contacts, places de parking et tampon. */
export default function ULCard({ ul, canEdit, canDelete, onEdit, onDelete }: ULCardProps) {
    return (
        <div className={`detail-card ${styles.carte}`}>
            <div className={styles.infos}>
                <div>
                    <div className={styles.titre}>
                        <h3 className={styles.nom}>Unité Locale {ul.name}</h3>
                        {ul.dtCode && (
                            <span className="vehicle-type-badge">
                                <Landmark size={14} aria-hidden="true" />
                                {ul.dtCode}
                            </span>
                        )}
                    </div>
                    <div className={styles.ids}>
                        ID: <code>{ul.id}</code> · Slug: <code>{ul.slug}</code>
                    </div>
                </div>
                {ul.phoneNumbers && ul.phoneNumbers.length > 0 && (
                    <div className={styles.faits}>
                        {ul.phoneNumbers.map((phone, idx) => (
                            <span key={idx}>
                                <Phone size={16} aria-hidden="true" />
                                <span>{phone.label}: {phone.number}</span>
                            </span>
                        ))}
                    </div>
                )}
                {ul.defaultParkingSpots && ul.defaultParkingSpots.length > 0 && (
                    <div className={styles.faits}>
                        {ul.defaultParkingSpots.map((spot, idx) => (
                            <span key={idx}>
                                <CircleParking size={16} aria-hidden="true" />
                                <span>{spot}</span>
                            </span>
                        ))}
                    </div>
                )}
                {ul.stampImage && (
                    <div className={styles.tampon}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- tampon en data URL */}
                        <img src={ul.stampImage} alt="Tampon UL" />
                        <span>Tampon officiel configuré</span>
                    </div>
                )}
            </div>
            <div className={styles.actions}>
                {canEdit && <button className="btn btn-secondary btn-sm" onClick={onEdit}>Modifier</button>}
                {canDelete && <button className="btn btn-danger btn-sm" onClick={onDelete}>Supprimer</button>}
            </div>
        </div>
    );
}
