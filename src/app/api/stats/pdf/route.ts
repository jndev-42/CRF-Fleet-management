import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { fetchStatsData } from '@/lib/stats-trips';
import { db } from '@/lib/db';
import { isInactive } from '@/lib/roles';
import { resolveStatsScope, DT_BACKING_UL_LABEL } from '@/lib/dt/statsScope';
import { z } from 'zod';
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer';
import { createElement, type JSXElementConstructor, type ReactElement } from 'react';
import StatsPdfDocument from '@/components/stats/StatsPdfDocument';
import path from 'path';
import sharp from 'sharp';
import { withAudit } from '@/lib/audit/log';

const postSchema = z.object({
  dateFrom: z.string().min(1),
  dateTo: z.string().min(1),
  ulId: z.string().optional(),
});

async function generatePdf(dateFrom: string, dateTo: string, ulIds: string[], scopeLabel?: string): Promise<Buffer> {
  const withUlBreakdown = scopeLabel !== undefined;
  const data = await fetchStatsData(dateFrom, dateTo, withUlBreakdown ? { ulIds } : { ulId: ulIds[0] });
  const ulPlaceholders = ulIds.map(() => '?').join(', ');

  const incidentRows = await db.execute({
    sql: `SELECT t.checkOutAt, u.name AS driverName, v.name as vehicleName, t.incident,
        CASE WHEN ul.isDtStructure = 1 THEN ? ELSE ul.name END AS ulName
      FROM Trip t
      JOIN Vehicle v ON v.id = t.vehicleId
      LEFT JOIN "UniteLocale" ul ON ul.id = v.ulId
      JOIN "User" u ON u.id = t.driverId
      WHERE DATE(t.checkOutAt) >= ? AND DATE(t.checkOutAt) <= ?
        AND v.ulId IN (${ulPlaceholders})
        AND t.incident IS NOT NULL AND t.incident != ''
      ORDER BY t.checkOutAt ASC`,
    args: [DT_BACKING_UL_LABEL, dateFrom, dateTo, ...ulIds],
  });

  const generatedAt = new Date().toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const logoPng = await sharp(path.join(process.cwd(), 'public', 'crf-logo.svg'))
    .resize(96, 96)
    .png()
    .toBuffer();
  const logoSrc = `data:image/png;base64,${logoPng.toString('base64')}`;

  const element = createElement(StatsPdfDocument, {
    data,
    incidentRows: incidentRows.rows.map((r) => ({
      checkOutAt: String(r.checkOutAt),
      driverName: String(r.driverName),
      vehicleName: String(r.vehicleName),
      incident: String(r.incident),
      ...(withUlBreakdown ? { ulName: String(r.ulName ?? '') } : {}),
    })),
    dateFrom,
    dateTo,
    generatedAt,
    ...(scopeLabel ? { scopeLabel } : {}),
    logoSrc,
  }) as unknown as ReactElement<DocumentProps, JSXElementConstructor<DocumentProps>>;

  const buffer = await renderToBuffer(element);

  return Buffer.from(buffer);
}

async function postHandler(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ success: false, error: 'Non autorisé' }, { status: 401 });
    }

    const roles = (session.user.roles || ['INACTIF']) as string[];
    if (isInactive(roles)) {
      return NextResponse.json({ success: false, error: 'Accès non autorisé' }, { status: 403 });
    }

    const body = await request.json();
    const parsed = postSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Paramètres invalides' }, { status: 400 });
    }

    const { dateFrom, dateTo, ulId: requestedUlId } = parsed.data;

    // Cloisonnement UL, comme `GET /api/stats` : l'UL de session, ou en DT active les UL de la DT.
    const scope = resolveStatsScope(session.user, requestedUlId);
    if (!scope.ok) {
      if ('empty' in scope) {
        return NextResponse.json({ success: false, error: 'Aucune unité locale active' }, { status: 400 });
      }
      return NextResponse.json({ success: false, error: scope.error }, { status: scope.status });
    }

    let buffer: Buffer;
    if (scope.dt) {
      // Périmètre annoncé sous le titre : nom de la DT, et de l'UL si le filtre est posé.
      const dtRow = await db.execute({
        sql: `SELECT name FROM "DirectionTerritoriale" WHERE id = ?`,
        args: [session.user.dtId as string],
      });
      let label = String(dtRow.rows[0]?.name ?? 'DT');
      if (requestedUlId) {
        const ulRow = await db.execute({
          sql: `SELECT name, isDtStructure FROM "UniteLocale" WHERE id = ?`,
          args: [requestedUlId],
        });
        const r = ulRow.rows[0];
        const ulName = r ? (Number(r.isDtStructure ?? 0) === 1 ? DT_BACKING_UL_LABEL : String(r.name)) : requestedUlId;
        label = `${label} — ${ulName}`;
      }
      buffer = await generatePdf(dateFrom, dateTo, scope.ulIds, label);
    } else {
      buffer = await generatePdf(dateFrom, dateTo, [scope.ulId]);
    }

    // NextResponse body must be BodyInit-compatible — convert Buffer to Uint8Array
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="stats-martine.pdf"',
        'Content-Length': String(buffer.length),
      },
    });
  } catch (error) {
    console.error('[POST /api/stats/pdf]', error);
    return NextResponse.json({ success: false, error: 'Erreur lors de la génération du PDF' }, { status: 500 });
  }
}

export const POST = withAudit(postHandler, { action: "Export PDF des statistiques de trajets", entityType: 'stats' });
