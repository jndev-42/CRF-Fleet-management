'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CircleCheck, KeyRound } from 'lucide-react';
import IncidentReportModal from '@/components/vehicle/modals/IncidentReportModal';
import MechanicalCheckModal from '@/components/vehicle/modals/MechanicalCheckModal';
import CheckOutForm from './CheckOutForm';
import CheckInForm from './CheckInForm';
import VehicleInfoCard from './VehicleInfoCard';
import VehicleDocumentsCard from '@/components/vehicle/VehicleDocumentsCard';
import QRActions from './QRActions';
import { useLicenseBlocked } from './useLicenseBlocked';
import { canManageVehicles } from '@/lib/roles';
import { vehiclePhotoUrl } from '@/lib/vehiclePhoto';
import { QrAccessError, QrDone, QrLoading, QrScopeNotice, QrScreen } from '../QrScreen';
import type { QRVehicle } from './types';
import styles from '../qr.module.css';

export default function QRVehiclePage() {
    const params = useParams();
    const token = params.token as string;
    const router = useRouter();

    const [vehicle, setVehicle] = useState<QRVehicle | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const { data: session } = useSession();
    const currentUserId = session?.user?.id ?? null;
    const [toast, setToast] = useState<{ message: string; type: string } | null>(null);
    const [step, setStep] = useState<'view' | 'checkout' | 'checkin'>('view');
    const [done, setDone] = useState<'checkedout' | 'checkedin' | null>(null);
    const [showIncidentReport, setShowIncidentReport] = useState(false);
    const [showMechanicalCheck, setShowMechanicalCheck] = useState(false);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const licenseBlocked = useLicenseBlocked();

    function showToast(message: string, type = 'success') {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ message, type });
        toastTimerRef.current = setTimeout(() => setToast(null), 4000);
    }

    const fetchVehicleAbortRef = useRef<AbortController | null>(null);

    const fetchVehicle = useCallback(async () => {
        fetchVehicleAbortRef.current?.abort();
        const controller = new AbortController();
        fetchVehicleAbortRef.current = controller;
        setLoading(true);
        try {
            const res = await fetch(`/api/qr/${token}/vehicle`, { signal: controller.signal });
            if (res.status === 401) {
                router.push(`/login?callbackUrl=${encodeURIComponent(`/qr/${token}`)}`);
                return;
            }
            if (!res.ok) {
                const data = await res.json();
                setError(data.error || 'Erreur de chargement');
                return;
            }
            const data = await res.json();
            setVehicle(data);
        } catch (e) {
            if (e instanceof Error && e.name === 'AbortError') return;
            setError('Erreur de connexion');
        } finally {
            if (fetchVehicleAbortRef.current === controller) setLoading(false);
        }
    }, [token, router]);

    useEffect(() => {
        fetchVehicle();
        return () => fetchVehicleAbortRef.current?.abort();
    }, [fetchVehicle]);

    const activeTrip = vehicle?.activeTrip;
    const canCheckIn = !!activeTrip && (
        activeTrip.driverId === currentUserId ||
        activeTrip.secondDriverId === currentUserId
    );
    const canPerformMechanicalCheck = !!activeTrip && (
        canCheckIn || canManageVehicles(session?.user?.roles || [])
    );

    // ── Render ────────────────────────────────────────────────────────────────

    return (
        <QrScreen label="Accès QR Code">
            {loading && <QrLoading />}

            {!loading && error && <QrAccessError message={error} />}

            {/* Success state */}
            {!loading && done && (
                <QrDone
                    icon={done === 'checkedout' ? KeyRound : CircleCheck}
                    title={done === 'checkedout' ? 'Véhicule emprunté !' : 'Véhicule rendu !'}
                >
                    <p className={styles.outcomeText}>
                        {done === 'checkedout'
                            ? 'Bon trajet ! N\'oubliez pas de scanner ce QR Code à votre retour pour rendre le véhicule.'
                            : 'Merci pour votre retour. Le véhicule est de nouveau disponible.'}
                    </p>
                    <button
                        className="btn btn-secondary"
                        onClick={() => { setDone(null); fetchVehicle(); setStep('view'); }}
                    >
                        Retour
                    </button>
                </QrDone>
            )}

            {/* Vehicle card */}
            {!loading && !error && vehicle && !done && (
                <>
                    <QrScopeNotice>Accès via QR Code — limité à ce véhicule uniquement.</QrScopeNotice>

                    <VehicleInfoCard
                        vehicle={vehicle}
                        photoSrc={vehiclePhotoUrl(`/api/qr/${encodeURIComponent(token)}/photo`, vehicle.photoUpdatedAt)}
                    />

                    {step === 'view' && !!vehicle.documents?.length && (
                        <VehicleDocumentsCard
                            documents={vehicle.documents}
                            documentUrl={(documentId) => `/api/qr/${encodeURIComponent(token)}/documents/${encodeURIComponent(documentId)}`}
                        />
                    )}

                    {/* Actions */}
                    {step === 'view' && (
                        <QRActions
                            vehicle={vehicle}
                            canCheckIn={canCheckIn}
                            canPerformMechanicalCheck={canPerformMechanicalCheck}
                            licenseBlocked={licenseBlocked}
                            onCheckOut={() => setStep('checkout')}
                            onCheckIn={() => setStep('checkin')}
                            onMechanicalCheck={() => setShowMechanicalCheck(true)}
                            onDeclareIncident={() => setShowIncidentReport(true)}
                        />
                    )}

                    {/* Checkout form */}
                    {step === 'checkout' && (
                        <div>
                            <button className={`btn btn-secondary ${styles.back}`} onClick={() => setStep('view')}>
                                <ArrowLeft size={16} aria-hidden="true" />
                                Retour
                            </button>
                            <h2 className={`section-title ${styles.formTitle}`}>{`Emprunter ${vehicle.name}`}</h2>
                            <CheckOutForm
                                vehicle={vehicle}
                                token={token}
                                onSuccess={() => {
                                    setDone('checkedout');
                                    showToast('Véhicule emprunté avec succès !');
                                }}
                            />
                        </div>
                    )}

                    {/* Checkin form */}
                    {step === 'checkin' && (
                        <div>
                            <button className={`btn btn-secondary ${styles.back}`} onClick={() => setStep('view')}>
                                <ArrowLeft size={16} aria-hidden="true" />
                                Retour
                            </button>
                            <h2 className={`section-title ${styles.formTitle}`}>{`Rendre ${vehicle.name}`}</h2>
                            <CheckInForm
                                vehicle={vehicle}
                                token={token}
                                onSuccess={() => {
                                    setDone('checkedin');
                                    showToast('Véhicule rendu avec succès !');
                                }}
                            />
                        </div>
                    )}

                    {showIncidentReport && vehicle && (
                        <IncidentReportModal
                            vehicle={vehicle}
                            tripId={activeTrip?.id}
                            onClose={() => setShowIncidentReport(false)}
                            onSuccess={() => {
                                showToast('Incident déclaré avec succès !');
                                fetchVehicle();
                            }}
                        />
                    )}

                    {showMechanicalCheck && vehicle && (
                        <MechanicalCheckModal
                            vehicleName={vehicle.name}
                            qrToken={token}
                            onClose={() => setShowMechanicalCheck(false)}
                            onSuccess={() => {
                                setShowMechanicalCheck(false);
                                showToast('Vérification mécanique enregistrée !');
                                fetchVehicle();
                            }}
                        />
                    )}
                </>
            )}

            {/* Toast */}
            {toast && (
                <div className="toast-container">
                    <div className={`toast ${toast.type}`}>{toast.message}</div>
                </div>
            )}
        </QrScreen>
    );
}
