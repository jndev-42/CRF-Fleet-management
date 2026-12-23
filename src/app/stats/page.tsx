'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Download, FileText, AlertCircle } from 'lucide-react';

import { canViewStatsPage, canViewDtStats } from '@/lib/roles';
import { canSeeMenu } from '@/lib/menuVisibility';
import { useMenuSettings } from '@/lib/contexts/MenuSettingsContext';
import { DT_BACKING_UL_LABEL } from '@/lib/dt/statsScope';
import { MISSION_TYPES } from '@/lib/mission-types';
import { StatsData } from '@/components/stats/types';
import MultiSelectDropdown from '@/components/stats/MultiSelectDropdown';
import KPICards from '@/components/stats/KPICards';
import DriverBreakdown from '@/components/stats/DriverBreakdown';
import VehicleBreakdown from '@/components/stats/VehicleBreakdown';
import UlBreakdown from '@/components/stats/UlBreakdown';
import FunFactor from '@/components/stats/FunFactor';
import ExportModal from '@/components/stats/ExportModal';
import ExportReadyModal from '@/components/stats/ExportReadyModal';
import ExpenseStatsSection from '@/components/stats/ExpenseStatsSection';

// Recharts uses browser APIs — SSR disabled
const ChartsSection = dynamic(() => import('@/components/stats/ChartsSection'), { ssr: false });

interface VehicleOption {
  id: string;
  name: string;
  ulId?: string;
}

interface UlOption {
  id: string;
  name: string;
}

interface DriverOption {
  id: string;
  name: string;
}

function getDefaultDates(): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 60);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

function diffDays(from: string, to: string): number {
  const f = new Date(from).getTime();
  const t = new Date(to).getTime();
  return (t - f) / (1000 * 60 * 60 * 24);
}

export default function StatsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { getVisibility, isFeatureEnabled } = useMenuSettings();

  const userRoles = (session?.user?.roles || []) as string[];
  // DT active : stats agrégées sur les UL de la DT et ses véhicules propres (jamais les frais).
  const dtId = (session?.user?.dtId ?? null) as string | null;
  const dtUlIds = (session?.user?.dtUlIds ?? []) as string[];
  const backingUlId = (session?.user?.ulId ?? '') as string;
  const dtUlKey = dtUlIds.join(',');
  const inDt = !!dtId;
  const expensesAllowed = (isFeatureEnabled ? isFeatureEnabled('expenses') : true) && canSeeMenu(getVisibility('expenses'), userRoles);
  const canViewExpensesStats = !inDt && expensesAllowed && (userRoles.includes('SUPER_ADMIN') || userRoles.includes('PRESIDENT') || userRoles.includes('TRESORIER'));

  const [activeTabState, setActiveTab] = useState<'vehicles' | 'expenses'>('vehicles');
  // Sans droit sur les frais (ex. DT active), l'onglet Véhicules s'impose même si Frais était ouvert.
  const activeTab = canViewExpensesStats ? activeTabState : 'vehicles';

  const defaults = getDefaultDates();
  const [dateFrom, setDateFrom] = useState(defaults.from);
  const [dateTo, setDateTo] = useState(defaults.to);
  const [vehicleId, setVehicleId] = useState('');
  const [driverIds, setDriverIds] = useState<string[]>([]);
  const [missionType, setMissionType] = useState('');
  const [dtDrivers, setDtDrivers] = useState<DriverOption[]>([]);
  const [ulFilter, setUlFilter] = useState('');
  const [ulOptions, setUlOptions] = useState<UlOption[]>([]);
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  // Changement de DT : les filtres de la DT précédente n'ont plus de sens (UL hors périmètre → 400).
  // Ajustement d'état pendant le rendu (pattern React), sans effet.
  const [prevDtId, setPrevDtId] = useState(dtId);
  if (prevDtId !== dtId) {
    setPrevDtId(dtId);
    setUlFilter('');
    setVehicleId('');
    setDriverIds([]);
    setDtDrivers([]);
    setUlOptions([]);
    setVehicles([]);
  }
  // Les conducteurs proposés se recalculent à chaque changement de période ou d'UL.
  const driversScopeKey = `${dateFrom}|${dateTo}|${ulFilter}`;
  const [prevDriversScopeKey, setPrevDriversScopeKey] = useState(driversScopeKey);
  if (prevDriversScopeKey !== driversScopeKey) {
    setPrevDriversScopeKey(driversScopeKey);
    setDtDrivers([]);
  }
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [data, setData] = useState<StatsData | null>(null);
  // Liste partagée + anciennes valeurs encore présentes dans les trajets de la période,
  // pour qu'un type présent dans le graphique reste sélectionnable dans le filtre.
  const missionTypeFilterOptions = [
    ...MISSION_TYPES,
    ...(data?.byMissionType ?? [])
      .map((m) => m.missionType)
      .filter((t): t is string => !!t && !(MISSION_TYPES as readonly string[]).includes(t)),
  ];
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showExportModal, setShowExportModal] = useState<'csv' | 'pdf' | null>(null);
  const [exportReadyType, setExportReadyType] = useState<'csv' | 'pdf' | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const rangeError = diffDays(dateFrom, dateTo) > 62
    ? 'La plage affichée est limitée à 2 mois. Utilisez l\'export pour des plages plus larges.'
    : diffDays(dateFrom, dateTo) < 0
    ? 'La date de début doit être antérieure à la date de fin.'
    : null;

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    } else if (status === 'authenticated') {
      const roles = (session?.user?.roles || ['GUEST']) as string[];
      if (!(inDt ? canViewDtStats(roles) : canViewStatsPage(roles))) {
        router.push('/');
      }
    }
  }, [status, session, router, inDt]);

  // Fetch vehicles and drivers for filter dropdowns
  useEffect(() => {
    if (status !== 'authenticated') return;

    // DT active : véhicules de toute la DT (vue globale) ; conducteurs tirés des résultats.
    const dtUlIds = dtUlKey ? dtUlKey.split(',') : [];
    Promise.all([
      fetch(inDt ? '/api/vehicles?view=dt' : '/api/vehicles').then((r) => r.json()),
      inDt ? Promise.resolve({}) : fetch('/api/users?drivers=true').then((r) => r.json()),
      inDt ? fetch('/api/ul').then((r) => r.json()) : Promise.resolve({}),
    ]).then(([vehiclesJson, usersJson, ulJson]) => {
      if (inDt) {
        const uls = ((ulJson as { uls?: Array<{ id: string; name: string }> }).uls ?? [])
          .filter((u) => dtUlIds.includes(u.id));
        setUlOptions([
          ...(dtUlIds.includes(backingUlId) ? [{ id: backingUlId, name: DT_BACKING_UL_LABEL }] : []),
          ...uls.map((u) => ({ id: u.id, name: u.name })),
        ]);
      }
      if (Array.isArray(vehiclesJson)) {
        setVehicles(
          (vehiclesJson as Array<{ id: string; name: string; ulId?: string }>).map((v) => ({
            id: v.id,
            name: v.name,
            ulId: v.ulId,
          }))
        );
      }
      if ((usersJson as { users?: unknown }).users) {
        setDrivers(
          ((usersJson as { users: unknown }).users as Array<{ id: string; name: string }>).map((u) => ({
            id: u.id,
            name: u.name,
          }))
        );
      }
    }).catch((err) => console.error('Failed to load filter options', err));
  }, [status, inDt, dtId, dtUlKey, backingUlId]);

  // DT active : conducteurs présents dans les résultats (la liste d'une UL n'a pas de sens ici).
  // Cumulées : filtrer un conducteur ne doit pas retirer les autres de la liste.
  const driverOptions = inDt ? dtDrivers : drivers;

  // DT active avec une UL choisie : seuls ses véhicules sont proposés.
  const vehicleOptions = inDt && ulFilter ? vehicles.filter((v) => v.ulId === ulFilter) : vehicles;

  const fetchStatsAbortRef = useRef<AbortController | null>(null);

  const fetchStats = useCallback(async () => {
    if (rangeError) return;
    fetchStatsAbortRef.current?.abort();
    const controller = new AbortController();
    fetchStatsAbortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        dateFrom,
        dateTo,
      });
      if (vehicleId) params.set('vehicleId', vehicleId);
      if (driverIds.length > 0) params.set('driverId', driverIds.join(','));
      if (missionType) params.set('missionType', missionType);
      if (inDt && ulFilter) params.set('ulId', ulFilter);

      const res = await fetch(`/api/stats?${params.toString()}`, { signal: controller.signal });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? 'Erreur lors du chargement des statistiques');
        setData(null);
      } else {
        setData(json.data);
        if (inDt && json.data?.byDriver) {
          setDtDrivers((prev) => {
            const known = new Map(prev.map((d) => [d.id, d]));
            for (const d of json.data.byDriver as Array<{ driverId: string; driverName: string }>) {
              known.set(d.driverId, { id: d.driverId, name: d.driverName });
            }
            return [...known.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
          });
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      console.error(err);
      setError('Erreur réseau');
      setData(null);
    } finally {
      if (fetchStatsAbortRef.current === controller) setLoading(false);
    }
  }, [dateFrom, dateTo, vehicleId, driverIds, missionType, ulFilter, inDt, rangeError]);

  useEffect(() => {
    if (status === 'authenticated' && activeTab === 'vehicles') {
      fetchStats();
    }
    return () => fetchStatsAbortRef.current?.abort();
  }, [status, fetchStats, activeTab]);

  const [exportDownloadUrl, setExportDownloadUrl] = useState<string | undefined>(undefined);
  const [exportFilename, setExportFilename] = useState<string | undefined>(undefined);

  function extractFilename(res: Response, fallback: string): string {
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    return match ? match[1] : fallback;
  }

  async function handleExportCSV(from: string, to: string) {
    setShowExportModal(null);
    setExportingCsv(true);
    setExportReadyType(null);
    if (exportDownloadUrl) URL.revokeObjectURL(exportDownloadUrl);
    setExportDownloadUrl(undefined);
    try {
      const endpoint = activeTab === 'expenses' ? '/api/stats/expenses/csv' : '/api/stats/csv';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dateFrom: from, dateTo: to, ...(inDt && ulFilter ? { ulId: ulFilter } : {}) }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        alert(json.error ?? 'Erreur lors de la génération du CSV');
        return;
      }
      const filename = extractFilename(res, activeTab === 'expenses' ? 'notes-de-frais-martine.csv' : 'trips-martine.csv');
      const blob = await res.blob();
      setExportDownloadUrl(URL.createObjectURL(blob));
      setExportFilename(filename);
      setExportReadyType('csv');
    } catch (err) {
      console.error(err);
      alert('Erreur lors de la génération du CSV');
    } finally {
      setExportingCsv(false);
    }
  }

  async function handleExportPDF(from: string, to: string) {
    setShowExportModal(null);
    setExportingPdf(true);
    setExportReadyType(null);
    if (exportDownloadUrl) URL.revokeObjectURL(exportDownloadUrl);
    setExportDownloadUrl(undefined);
    try {
      const endpoint = activeTab === 'expenses' ? '/api/stats/expenses/pdf' : '/api/stats/pdf';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dateFrom: from, dateTo: to, ...(inDt && ulFilter ? { ulId: ulFilter } : {}) }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        alert(json.error ?? 'Erreur lors de la génération du PDF');
        return;
      }
      const filename = extractFilename(res, activeTab === 'expenses' ? 'stats-notes-de-frais-martine.pdf' : 'stats-martine.pdf');
      const blob = await res.blob();
      setExportDownloadUrl(URL.createObjectURL(blob));
      setExportFilename(filename);
      setExportReadyType('pdf');
    } catch (err) {
      console.error(err);
      alert('Erreur lors de la génération du PDF');
    } finally {
      setExportingPdf(false);
    }
  }

  if (status === 'unauthenticated') return null;

  return (
    <>
      <div className="page-header" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="page-title">Statistiques</h1>
          <p className="page-description">
            {activeTab === 'vehicles' ? 'Analyse des emprunts véhicules' : 'Analyse des notes de frais'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setShowExportModal('csv')}
            disabled={exportingCsv}
          >
            <Download size={14} />
            {exportingCsv ? 'Génération...' : 'Export CSV'}
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setShowExportModal('pdf')}
            disabled={exportingPdf}
          >
            <FileText size={14} />
            {exportingPdf ? 'Génération...' : 'Export PDF'}
          </button>
        </div>
      </div>

      {/* Tabs navigation bar */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-primary)', paddingBottom: '12px', marginBottom: '20px' }}>
        <button
          type="button"
          onClick={() => setActiveTab('vehicles')}
          style={{
            padding: '8px 16px',
            borderRadius: 'var(--radius-md)',
            border: 'none',
            fontSize: '0.875rem',
            fontWeight: 600,
            cursor: 'pointer',
            background: activeTab === 'vehicles' ? 'var(--crf-red)' : 'var(--bg-secondary)',
            color: activeTab === 'vehicles' ? '#ffffff' : 'var(--text-secondary)',
            transition: 'all 0.2s ease',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          🚗 Véhicules
        </button>

        {canViewExpensesStats && (
          <button
            type="button"
            onClick={() => setActiveTab('expenses')}
            style={{
              padding: '8px 16px',
              borderRadius: 'var(--radius-md)',
              border: 'none',
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: 'pointer',
              background: activeTab === 'expenses' ? 'var(--crf-red)' : 'var(--bg-secondary)',
              color: activeTab === 'expenses' ? '#ffffff' : 'var(--text-secondary)',
              transition: 'all 0.2s ease',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            💶 Frais
          </button>
        )}
      </div>

      {activeTab === 'expenses' && canViewExpensesStats ? (
        <ExpenseStatsSection
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateFromChange={setDateFrom}
          onDateToChange={setDateTo}
        />
      ) : (
        <>
          {/* Filters bar */}
          <div className="stats-filters-bar">
            <span className="stats-filter-label">Période</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="date"
                className="stats-date-input"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
              <span className="stats-filter-sep">→</span>
              <input
                type="date"
                className="stats-date-input"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>

            {inDt && (
              <select
                className="stats-date-input"
                value={ulFilter}
                onChange={(e) => { setUlFilter(e.target.value); setVehicleId(''); }}
                aria-label="Filtrer par unité locale"
              >
                <option value="">Toutes les unités locales</option>
                {ulOptions.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            )}

            <select
              className="stats-date-input"
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              aria-label="Filtrer par véhicule"
            >
              <option value="">Tous les véhicules</option>
              {vehicleOptions.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>

            <MultiSelectDropdown
              options={driverOptions.map((d) => ({ id: d.id, label: d.name }))}
              value={driverIds}
              onChange={setDriverIds}
              placeholder="Tous les chauffeurs"
            />

            <select
              className="stats-date-input"
              value={missionType}
              onChange={(e) => setMissionType(e.target.value)}
              aria-label="Filtrer par type de mission"
            >
              <option value="">Tous types</option>
              {missionTypeFilterOptions.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>

            {rangeError ? (
              <div className="stats-date-error">
                <AlertCircle size={13} />
                {rangeError}
              </div>
            ) : (
              <div className="stats-filter-hint">
                Affichage limité à 2 mois • Pour des plages plus larges, utilisez l&apos;export
              </div>
            )}
          </div>

          {/* Loading skeleton */}
          {(loading || status === 'loading') && !rangeError && (
            <>
              <div className="stats-skeleton-grid">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="kpi-card">
                    <div className="skel" style={{ width: 36, height: 36, borderRadius: 8 }} />
                    <div className="skel" style={{ width: '60%', height: 10 }} />
                    <div className="skel" style={{ width: '40%', height: 28 }} />
                    <div className="skel" style={{ width: '70%', height: 10 }} />
                  </div>
                ))}
              </div>
              <div className="charts-grid">
                <div className="chart-card" style={{ height: 280 }}>
                  <div className="skel" style={{ height: '100%' }} />
                </div>
                <div className="chart-card" style={{ height: 280 }}>
                  <div className="skel" style={{ height: '100%' }} />
                </div>
                <div className="chart-card chart-card-full" style={{ height: 220 }}>
                  <div className="skel" style={{ height: '100%' }} />
                </div>
              </div>
              <div className="breakdown-grid">
                <div className="breakdown-card">
                  <div className="skel" style={{ height: 220 }} />
                </div>
                <div className="breakdown-card">
                  <div className="skel" style={{ height: 220 }} />
                </div>
              </div>
            </>
          )}

          {/* Error state */}
          {error && !loading && (
            <div className="empty-state">
              <div className="empty-state-icon">⚠️</div>
              <div className="empty-state-title">{error}</div>
            </div>
          )}

          {/* Data */}
          {data && !loading && !rangeError && (
            <>
              <KPICards data={data.global} />

              <ChartsSection
                byDriver={data.byDriver}
                kmOverTime={data.kmOverTime}
                byMissionType={data.byMissionType}
              />

              <div className="breakdown-grid">
                <DriverBreakdown byDriver={data.byDriver} />
                <VehicleBreakdown byVehicle={data.byVehicle} />
              </div>

              {data.byUl && <UlBreakdown byUl={data.byUl} />}

              <FunFactor byDriver={data.byDriver} />
            </>
          )}

          {/* Empty state when no trips in range */}
          {data && !loading && !rangeError && data.global.totalTrips === 0 && (
            <div className="empty-state" style={{ marginTop: -16 }}>
              <div className="empty-state-icon">📊</div>
              <div className="empty-state-title">Aucune sortie sur cette période</div>
              <p>Modifiez la plage de dates pour afficher des statistiques.</p>
            </div>
          )}
        </>
      )}

      {/* Export modals */}
      {showExportModal === 'csv' && (
        <ExportModal
          type="csv"
          defaultFrom={dateFrom}
          defaultTo={dateTo}
          onConfirm={handleExportCSV}
          onClose={() => setShowExportModal(null)}
        />
      )}
      {showExportModal === 'pdf' && (
        <ExportModal
          type="pdf"
          defaultFrom={dateFrom}
          defaultTo={dateTo}
          onConfirm={handleExportPDF}
          onClose={() => setShowExportModal(null)}
        />
      )}

      {/* Export ready modal (CSV or PDF) */}
      {exportReadyType && exportDownloadUrl && exportFilename && (
        <ExportReadyModal
          type={exportReadyType}
          downloadUrl={exportDownloadUrl}
          filename={exportFilename}
          onClose={() => {
            setExportReadyType(null);
            URL.revokeObjectURL(exportDownloadUrl);
            setExportDownloadUrl(undefined);
            setExportFilename(undefined);
          }}
        />
      )}
    </>
  );
}
