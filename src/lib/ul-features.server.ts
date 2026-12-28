import { NextResponse } from 'next/server';
import type { Client } from '@libsql/client';
import { db } from '@/lib/db';
import { MENU_VISIBILITIES, type MenuVisibility } from '@/lib/menuVisibility';
import {
    DEFAULT_UL_FEATURES,
    disabledFeatureMessage,
    parseUlFeatures,
    type UlFeatures,
    type UlOptionalFeature,
} from '@/lib/ul-features';

/** Lit les fonctionnalités activées d'une UL en base (`NULL` / introuvable → tout activé). */
export async function getUlFeatures(
    ulId: string | null | undefined,
    client: Client = db,
): Promise<UlFeatures> {
    if (!ulId || ulId === 'default') {
        return { ...DEFAULT_UL_FEATURES };
    }

    const res = await client.execute({
        sql: `SELECT enabledFeatures FROM "UniteLocale" WHERE id = ?`,
        args: [ulId],
    });
    if (!res?.rows || res.rows.length === 0) {
        return { ...DEFAULT_UL_FEATURES };
    }

    return parseUlFeatures(res.rows[0].enabledFeatures);
}

/** Lit la visibilité globale `MenuSetting` d'une fonctionnalité (`available` par défaut). */
export async function getGlobalMenuVisibility(
    feature: UlOptionalFeature,
    client: Client = db,
): Promise<MenuVisibility> {
    const res = await client.execute({
        sql: `SELECT visibility FROM "MenuSetting" WHERE menu_key = ?`,
        args: [feature],
    });
    const raw = res?.rows?.[0]?.visibility;
    if (typeof raw === 'string' && (MENU_VISIBILITIES as readonly string[]).includes(raw)) {
        return raw as MenuVisibility;
    }
    return 'available';
}

/**
 * Garde serveur pour les routes QR publiques et les endpoints ciblant une UL donnée.
 * Retourne une réponse HTTP 403 explicite si la fonctionnalité est désactivée sur `ulId`,
 * sinon `null`.
 */
export async function requireUlFeature(
    ulId: string | null | undefined,
    feature: UlOptionalFeature,
    client: Client = db,
): Promise<NextResponse | null> {
    const features = await getUlFeatures(ulId, client);
    if (!features[feature]) {
        return NextResponse.json({ error: disabledFeatureMessage(feature) }, { status: 403 });
    }
    return null;
}
