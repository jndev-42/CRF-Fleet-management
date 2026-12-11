'use client';

import { Camera, CalendarDays, Clock } from 'lucide-react';
import { MISSION_TYPE_LABELS } from '@/lib/mission-supplies';
import type { MissionPhotoPost } from './useMissionPhotoPosts';
import styles from './photos.module.css';

interface PhotoPostsListProps {
    posts: MissionPhotoPost[];
    onOpen: (post: MissionPhotoPost) => void;
}

/** « samedi 14 juin 2026 » — date ISO lue en date civile, sans décalage de fuseau. */
export function formatPostDate(isoDate: string): string {
    const [y, m, d] = isoDate.split('-').map(Number);
    if (!y || !m || !d) return isoDate;
    return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** « 08:00 – 18:30 », « à partir de 08:00 », ou « Horaires non renseignés ». */
export function formatPostHours(start: string | null, end: string | null): string {
    if (start && end) return `${start} – ${end}`;
    if (start) return `à partir de ${start}`;
    if (end) return `jusqu'à ${end}`;
    return 'Horaires non renseignés';
}

function photoLabel(count: number | null): string {
    if (count === null) return 'Photos';
    return count <= 1 ? `${count} photo` : `${count} photos`;
}

export default function PhotoPostsList({ posts, onOpen }: PhotoPostsListProps) {
    return (
        <ul className={styles.list}>
            {posts.map(post => (
                <li key={post.id}>
                    <button type="button" className={`card ${styles.postCard}`} onClick={() => onOpen(post)}>
                        <div className={styles.postMain}>
                            <span className={`${styles.typeBadge} ${styles[`type${post.mission_type}`] ?? ''}`}>
                                {MISSION_TYPE_LABELS[post.mission_type] ?? post.mission_type}
                            </span>
                            <span className={styles.postName}>{post.mission_name || 'Poste sans nom'}</span>
                        </div>
                        <div className={styles.postMeta}>
                            <span><CalendarDays size={14} aria-hidden="true" /> {formatPostDate(post.mission_date)}</span>
                            <span><Clock size={14} aria-hidden="true" /> {formatPostHours(post.start_time, post.end_time)}</span>
                        </div>
                        <span className={styles.photoCount}>
                            <Camera size={16} aria-hidden="true" />
                            {photoLabel(post.photo_count)}
                        </span>
                    </button>
                </li>
            ))}
        </ul>
    );
}
