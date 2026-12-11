import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/auth';
import { isInactive } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';

const reportSchema = z.object({
  /** `bug` (défaut) : traces jointes ; `feature` : demande d'évolution, sans aucune trace. */
  type: z.enum(['bug', 'feature']).default('bug'),
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional(),
  logs: z.string().max(20000).optional(),
  networkLogs: z.string().max(10000).optional(),
  userAgent: z.string().optional(),
  pageUrl: z.string().optional(),
});

async function postHandler(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return unauthorizedResponse();
  }

  const roles = session.user.roles || ['INACTIF'];
  if (isInactive(roles)) {
    return forbiddenResponse();
  }

  let data: z.infer<typeof reportSchema>;
  try {
    data = reportSchema.parse(await request.json());
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: 'Données invalides', details: e.issues }, { status: 400 });
    }
    return NextResponse.json({ error: 'Corps invalide' }, { status: 400 });
  }

  const { type, title, description, logs, networkLogs, userAgent, pageUrl } = data;
  const isFeature = type === 'feature';
  const userName = session.user.name || 'Inconnu';
  const userEmail = session.user.email || 'inconnu@example.com';
  const userRoles = roles.join(', ');
  const date = new Date().toISOString();

  const header = [
    isFeature ? "## Demande d'évolution" : '## Bug Report',
    '',
    // Une demande d'évolution ne porte aucune trace technique (ni UA, ni logs).
    isFeature
      ? `**Demandeur:** ${userName} (${userEmail})  **Rôle:** ${userRoles}  **Date:** ${date}  **Page:** ${pageUrl || 'N/A'}`
      : `**Reporter:** ${userName} (${userEmail})  **Rôle:** ${userRoles}  **Date:** ${date}  **Page:** ${pageUrl || 'N/A'}  **UA:** ${userAgent || 'N/A'}`,
    '',
    '---',
    '',
    '## Description',
    '',
    description || '_Aucune description fournie._',
  ];

  const traces = isFeature ? [] : [
    '',
    '---',
    '',
    '<details><summary>Console Logs (last 50)</summary>',
    '',
    '```',
    logs || '(aucun log)',
    '```',
    '',
    '</details>',
    '',
    '<details><summary>Network Requests (last 30)</summary>',
    '',
    '```',
    networkLogs || '(aucune requête)',
    '```',
    '',
    '</details>',
  ];

  const body = [...header, ...traces].join('\n');
  const labels = isFeature ? ['feature request', 'user-report'] : ['bug', 'user-report'];

  const githubToken = process.env.GITHUB_TOKEN;
  if (!githubToken) {
    return NextResponse.json({ error: 'GitHub token non configuré' }, { status: 502 });
  }

  const ghRes = await fetch('https://api.github.com/repos/jndev-42/CRF-Fleet-management/issues', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${githubToken}`,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title, body, labels }),
  });

  if (!ghRes.ok) {
    const errText = await ghRes.text();
    console.error('GitHub API error:', ghRes.status, errText);
    return NextResponse.json({ error: 'Erreur lors de la création du ticket GitHub' }, { status: 502 });
  }

  const issue = await ghRes.json() as { html_url: string };
  return NextResponse.json({ issueUrl: issue.html_url }, { status: 201 });
}

export const POST = withAudit(postHandler, { action: "Signalement d'un bug ou d'une demande d'évolution", entityType: 'bug' });
