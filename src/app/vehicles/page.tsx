'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { DashboardSkeletons } from '@/components/ui/Skeleton';
import AddVehicleModal from '@/components/vehicle/modals/AddVehicleModal';
import VehicleCalendar from '@/components/vehicle/VehicleCalendar';
import { useUL } from '@/lib/contexts/ULContext';
import { canManageVehicles, canUseFleetTable, canViewGlobalFleet, hasDTRole, isSuperAdmin } from '@/lib/roles';
import { driverOnlyRoles } from '@/lib/dt/driverRoles';
import FleetStatsRow from './FleetStatsRow';
import { computeFleetStats, countsAsMaintenance } from '@/lib/fleetStats';
import QuickBorrowSection from './QuickBorrowSection';
import QuickReturnSection from './QuickReturnSection';
import QuickReservationSection from './QuickReservationSection';
import VehicleCard from './VehicleCard';
import DtFilterPanel from './DtFilterPanel';
import DtVehicleResults from './DtVehicleResults';
import { useDtFilters } from './useDtFilters';
import { useFleetVehicles } from './useFleetVehicles';
import { useFleetTrackingView } from './useFleetTrackingView';
import FleetViewToggle from './FleetViewToggle';
import FleetScopeToggle, { type FleetScopeView } from './FleetScopeToggle';
import AttentionView from './AttentionView';
import { useAttentionView } from './useAttentionView';
import { useAttention } from './useAttention';
import FleetDisplayToggle from './FleetDisplayToggle';
import FleetColumnPicker from './FleetColumnPicker';
import FleetTable from './FleetTable';
import { useFleetViewPreference } from './useFleetViewPreference';
import { useIsPhone } from './useIsPhone';
import FleetTrackingPanel from '@/components/fleetTracking/FleetTrackingPanel';
import { DT_STATUS_META, applyDtFilters, buildDtSummary } from './dtFilters';

// useSearchParams() (filtres de la Vue DT dans l'URL) exige une frontière Suspense.
export default function VehiclesPage() {
  return (
    <Suspense fallback={<DashboardSkeletons count={6} />}>
      <VehiclesPageContent />
    </Suspense>
  );
}

function VehiclesPageContent() {
  const [filter, setFilter] = useState('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const { data: session, status } = useSession();
  const router = useRouter();
  const { activeUL, activeDT } = useUL();

  const userRoles = session?.user?.roles || [];
  const isAdmin = canManageVehicles(userRoles);
  // DT choisie dans le sélecteur : périmètre DT imposé, pas de retour à la Vue UL ici.
  // `activeDT` d'abord : l'UL d'appui d'un SUPER_ADMIN peut être hors de ses `availableULs`,
  // et `activeUL` retombe alors sur une autre UL (autre DT, ou aucune).
  const canAccessDtView = canViewGlobalFleet(userRoles) && Boolean(activeDT ?? activeUL?.dtId ?? activeUL?.dtCode);
  const dtActive = Boolean(activeDT) && canAccessDtView;
  const dtName = activeDT?.name ?? activeUL?.dtCode;
  // Porteur DT sur sa DT active : attribution des véhicules propres de la DT à une UL de la DT.
  const canAssign = dtActive && hasDTRole(userRoles);
  // DT active : deux vues, « Véhicules de la DT » (UL d'appui, vue normale) et « Vue globale »
  // (toutes les UL + la DT), gérables par le porteur DT. Sinon : Vue UL / Vue globale en lecture seule
  // (chauffeurs CHVL / CHVPSP et porteurs DT).
  const dt = useDtFilters(canAccessDtView);
  const { isDtView } = dt;
  // Vue globale hors DT active : seuls les rôles de chauffeur comptent pour emprunter ou réserver un
  // véhicule propre d'une DT (les droits de gestion de l'UL n'y valent rien).
  const sectionRoles = isDtView && !dtActive && !isSuperAdmin(userRoles) ? driverOnlyRoles(userRoles) : userRoles;
  // Suivi technique : gestionnaires véhicules seulement, jamais en Vue DT (lecture seule multi-UL).
  const tracking = useFleetTrackingView(isAdmin && !isDtView);
  // Points d'attention : gestionnaires véhicules, même sans vue globale.
  const attentionView = useAttentionView(isAdmin);
  const { isAttention } = attentionView;
  const scopeKey = activeDT ? `dt:${activeDT.id}` : activeUL?.id;
  // Relus en sortant du suivi technique, où un dossier ou un rendez-vous a pu changer.
  const attention = useAttention(isAdmin && !tracking.isTracking, scopeKey);
  const { reload: reloadAttention } = attention;
  // Cartes / Tableau : gestionnaires véhicules et DT, jamais sur téléphone (la préférence
  // enregistrée est conservée, simplement ignorée sous 768 px).
  const canTable = canUseFleetTable(userRoles);
  const isPhone = useIsPhone();
  // Pas de chargement sur téléphone : la préférence y est sans effet.
  const fleetView = useFleetViewPreference(canTable && !isPhone);
  // Bascule affichée une fois la préférence chargée : ni saut de « Cartes » à « Tableau »,
  // ni choix fait avant la réponse qui écraserait les colonnes enregistrées.
  const showDisplayToggle = canTable && !isPhone && fleetView.loaded;
  const showTable = showDisplayToggle && fleetView.preference.mode === 'table';

  const fleet = useFleetVehicles({
    enabled: status === 'authenticated',
    isDtView,
    dtWindow: dt.fetchWindow,
    ulKey: scopeKey,
  });
  const { vehicles, loading } = fleet;

  // Le calendrier charge ses propres données : une réservation, un emprunt ou un retour
  // fait depuis cette page doit aussi le rafraîchir, sinon il faut recharger la page.
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);
  const { refetch: refetchFleet } = fleet;
  const refreshFleetAndCalendar = useCallback(() => {
    refetchFleet();
    setCalendarRefreshKey(k => k + 1);
    reloadAttention();
  }, [refetchFleet, reloadAttention]);

  const selectScope = (view: FleetScopeView) => {
    if (view !== 'attention') {
      dt.setDtView(view === 'dt');
      return;
    }
    if (isAttention) return;
    attentionView.open(null);
    reloadAttention();
  };

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  const facets = useMemo(() => applyDtFilters(vehicles, { dispo: dt.dispo, types: dt.types }), [vehicles, dt.dispo, dt.types]);
  const periodInvalid = Boolean(dt.periodError);
  // Premier chargement tant que les données affichées ne sont pas celles de la Vue DT de l'UL active.
  const dtInitialLoading = !fleet.hasDtData || status === 'loading';
  const dtBusy = !dtInitialLoading && (loading || dt.pendingWindow);

  // Priorité à la maintenance : un véhicule IN_USE portant une maintenance active
  // est compté sous « Maintenance », pas sous « En mission ». Cf. `@/lib/fleetStats`.
  const stats = isDtView
    ? (periodInvalid || dtInitialLoading ? { total: null, available: null, inUse: null, maintenance: null } : facets.stats)
    : computeFleetStats(vehicles);

  if (status === 'unauthenticated') return null;

  return (
    <>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 className="page-title">Véhicules</h1>
          <p className="page-description">
            {tracking.isTracking ? `Le point sur la flotte — Croix-Rouge${activeUL ? ` ${activeUL.name}` : ''}` : isAttention ? `Points d'attention — ${dtActive ? `${dtName} et ses unités locales` : `Croix-Rouge${activeUL ? ` ${activeUL.name}` : ''}`}` : dtActive ? (isDtView ? `Vue globale — ${dtName} et ses unités locales` : `Véhicules de la DT — ${dtName}`) : isDtView ? `Vue globale de la flotte — ${dtName}` : `Vue d'ensemble de la flotte — Croix-Rouge${activeUL ? ` ${activeUL.name}` : ''}`}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {isAdmin && !isDtView && (
            <FleetViewToggle isTracking={tracking.isTracking} onChange={tracking.setTracking} />
          )}

          {(canAccessDtView || isAdmin) && !tracking.isTracking && (
            <FleetScopeToggle
              view={isAttention ? 'attention' : isDtView ? 'dt' : 'ul'}
              onSelect={selectScope}
              showGlobal={canAccessDtView}
              showAttention={isAdmin}
              attentionCount={attention.data?.vehicles.length ?? null}
              dtActive={dtActive}
              dtName={dtName}
              ulName={activeUL?.name}
            />
          )}
        </div>
      </div>

      {tracking.isTracking ? (
        <FleetTrackingPanel
          tab={tracking.tab}
          onSelectTab={tracking.setTab}
          tabFilter={tracking.tabFilter}
          onClearTabFilter={tracking.clearTabFilter}
          ulName={activeUL?.name}
          taskId={tracking.taskId}
          onOpenTask={tracking.setTaskId}
          dossierId={tracking.dossierId}
          onOpenDossier={tracking.setDossierId}
        />
      ) : isAttention ? (
        <AttentionView
          data={attention.data}
          error={attention.error}
          onRetry={reloadAttention}
          ul={attentionView.ul}
          onUlChange={attentionView.open}
        />
      ) : (
        <>
          {isDtView && (
            <div style={{
              padding: '12px 16px',
              marginBottom: 20,
              background: 'rgba(139, 92, 246, 0.12)',
              border: '1px solid rgba(139, 92, 246, 0.3)',
              borderRadius: 'var(--radius-md)',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              color: 'var(--text-primary)',
            }}>
              <span style={{ fontSize: 22 }}>🌐</span>
              <div>
                <strong style={{ display: 'block', fontSize: 14 }}>
                  {dtActive ? `Vue globale — ${dtName}` : `Vue globale — ${dtName} (Lecture seule)`}
                </strong>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {dtActive
                    ? `Les véhicules de la DT et ceux de toutes les Unités Locales associées à la ${dtName}. Vous gérez ces véhicules depuis leur fiche.`
                    : `Vous consultez l'ensemble de la flotte de toutes les Unités Locales associées à la ${dtName}. La liste et le calendrier sont en lecture seule.`}
                </span>
              </div>
            </div>
          )}

          <QuickBorrowSection
            vehicles={vehicles}
            userRoles={sectionRoles}
            currentUserEmail={session?.user?.email}
            isDtView={isDtView}
            vehiclesLoading={loading}
            onCheckOutSuccess={refreshFleetAndCalendar}
          />

          <QuickReservationSection
            vehicles={vehicles}
            userRoles={sectionRoles}
            currentUserEmail={session?.user?.email}
            isDtView={isDtView}
            vehiclesLoading={loading}
            onReservationSuccess={refreshFleetAndCalendar}
          />

          <QuickReturnSection
            vehicles={vehicles}
            currentUserEmail={session?.user?.email}
            currentUserUlId={activeUL?.id}
            isDtView={isDtView}
            onCheckInSuccess={refreshFleetAndCalendar}
          />

          <FleetStatsRow stats={stats} />

          <VehicleCalendar dtView={isDtView} refreshKey={calendarRefreshKey} />

          <div className="section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="section-title" style={{ margin: 0 }}>
              {isDtView ? (dtInitialLoading ? (dtActive ? 'Véhicules' : 'Véhicules de la DT') : `${dtActive ? 'Véhicules' : 'Véhicules de la DT'} (${vehicles.length})`) : 'Véhicules'}
            </h2>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            {showTable && (
              <FleetColumnPicker columns={fleetView.preference.columns} onChange={fleetView.setColumns} isDtView={isDtView} />
            )}
            {showDisplayToggle && (
              <FleetDisplayToggle mode={fleetView.preference.mode} onChange={fleetView.setMode} />
            )}
            {isAdmin && (!isDtView || dtActive) && (
              <button
                className="btn btn-primary"
                onClick={() => setShowAddModal(true)}
                aria-label="Ajouter un nouveau véhicule"
              >
                {dtActive ? '➕ Ajouter un véhicule à la DT' : '➕ Ajouter un véhicule'}
              </button>
            )}
            </div>
          </div>

          {isDtView ? (
            <>
              <DtFilterPanel
                mode={dt.mode}
                from={dt.from}
                to={dt.to}
                periodError={dt.periodError}
                dispo={dt.dispo}
                dispoCounts={periodInvalid || dtInitialLoading ? null : facets.dispoCounts}
                types={facets.activeTypes}
                typeOptions={facets.typeOptions}
                summary={periodInvalid ? '' : buildDtSummary({
                  count: facets.visible.length,
                  types: facets.activeTypes,
                  dispo: dt.dispo,
                  mode: dt.mode,
                  from: dt.from,
                  to: dt.to,
                  now: new Date(),
                })}
                busy={!periodInvalid && !fleet.error && (dtBusy || dtInitialLoading)}
                onModeChange={dt.setMode}
                onPeriodChange={dt.setPeriod}
                onToggleDispo={dt.toggleDispo}
                onToggleType={dt.toggleType}
                onReset={dt.reset}
              />
              <DtVehicleResults
                visible={facets.visible}
                totalCount={vehicles.length}
                initialLoading={dtInitialLoading || !fleetView.loaded}
                table={showTable ? { columns: fleetView.preference.columns, exportName: dtName } : null}
                busy={dtBusy}
                error={fleet.error}
                periodInvalid={periodInvalid}
                activeFilters={[
                  ...dt.dispo.map((s) => ({ key: `dispo-${s}`, label: DT_STATUS_META[s].chip, onRemove: () => dt.toggleDispo(s) })),
                  ...facets.activeTypes.map((t) => ({ key: `type-${t}`, label: t, onRemove: () => dt.toggleType(t) })),
                ]}
                renaultData={fleet.renaultData}
                manageable={dtActive}
                canAssign={canAssign}
                onAssigned={fleet.refetch}
                onRetry={fleet.refetch}
                onReset={dt.reset}
              />
            </>
          ) : (
            <>
              <div className="filters-bar" data-tour="filters" role="group" aria-label="Filtrer les véhicules par statut">
                {[
                  { key: 'ALL', label: 'Tous' },
                  { key: 'AVAILABLE', label: '🟢 Disponibles' },
                  { key: 'IN_USE', label: '🟡 En mission' },
                  { key: 'MAINTENANCE', label: '🔴 Maintenance' },
                ].map((f) => (
                  <button
                    key={f.key}
                    className={`filter-btn ${filter === f.key ? 'active' : ''}`}
                    onClick={() => setFilter(f.key)}
                    aria-pressed={filter === f.key}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {loading || status === 'loading' || !fleetView.loaded ? (
                <div role="status" aria-label="Chargement des véhicules…">
                  <DashboardSkeletons count={6} />
                </div>
              ) : (() => {
                const filteredVehicles =
                  filter === 'ALL'
                    ? vehicles
                    : vehicles.filter((v) =>
                        // Un véhicule IN_USE peut porter une maintenance active : son statut
                        // projeté reste IN_USE (le badge 🔧 le signale), il doit malgré tout
                        // apparaître sous le filtre « Maintenance ». Prédicat partagé avec le
                        // compteur : filtre et compteur désignent le même ensemble.
                        filter === 'MAINTENANCE'
                          ? countsAsMaintenance(v)
                          : v.status === filter,
                      );

                if (filteredVehicles.length === 0) {
                  return (
                    <div className="empty-state">
                      <div className="empty-state-icon">🚗</div>
                      <div className="empty-state-title">Aucun véhicule trouvé</div>
                      <p>Aucun véhicule ne correspond au filtre sélectionné.</p>
                    </div>
                  );
                }

                if (showTable) {
                  return <FleetTable vehicles={filteredVehicles} columns={fleetView.preference.columns} isDtView={false} exportName={activeDT?.name ?? activeUL?.name} />;
                }

                return (
                  <div className="vehicle-grid" data-tour="vehicle-card">
                    {filteredVehicles.map((vehicle, index) => (
                      <VehicleCard
                        key={vehicle.id}
                        vehicle={vehicle}
                        isDtView={false}
                        renaultData={fleet.renaultData[vehicle.name]}
                        isFirst={index === 0}
                        canAssign={canAssign}
                        onAssigned={fleet.refetch}
                      />
                    ))}
                  </div>
                );
              })()}
            </>
          )}
        </>
      )}

      <AddVehicleModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={() => {
          setShowAddModal(false);
          refreshFleetAndCalendar();
        }}
      />
    </>
  );
}
