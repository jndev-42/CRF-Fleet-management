import { describe, it, expect, vi } from 'vitest';
import type { Transaction } from '@libsql/client';
import { DELETED_CHECKLIST_ITEM_LABEL, freezeChecklistLabels, readChecklist } from '@/lib/checklistLabels';

function fakeTx(items: { id: string; label: string }[]) {
    const execute = vi.fn().mockResolvedValue({ rows: items });
    return { tx: { execute } as unknown as Pick<Transaction, 'execute'>, execute };
}

describe('freezeChecklistLabels', () => {
    const items = [{ id: 'p1', label: 'Pneus' }, { id: 'p2', label: 'Huile' }, { id: 'p3', label: 'Ajouté depuis' }];

    it('conserve le libellé des seuls points de la réponse, cochés ou non', async () => {
        const { tx, execute } = fakeTx(items);
        const json = await freezeChecklistLabels(tx, 'VL001', { p1: true, p2: false });
        expect(JSON.parse(json!)).toEqual({ p1: 'Pneus', p2: 'Huile' });
        expect(execute.mock.calls[0][0].args).toEqual(['VL001']);
    });

    it('omet un point inconnu du véhicule', async () => {
        const { tx } = fakeTx(items);
        expect(JSON.parse((await freezeChecklistLabels(tx, 'VL001', { p1: true, autre: true }))!)).toEqual({ p1: 'Pneus' });
    });

    it('renvoie null quand aucun point de la réponse n\'est connu', async () => {
        const { tx } = fakeTx(items);
        expect(await freezeChecklistLabels(tx, 'VL001', { autre: true })).toBeNull();
    });

    it.each([undefined, null, {}])('aucune réponse (%o) : null, sans lecture en base', async (answers) => {
        const { tx, execute } = fakeTx(items);
        expect(await freezeChecklistLabels(tx, 'VL001', answers)).toBeNull();
        expect(execute).not.toHaveBeenCalled();
    });
});

describe('readChecklist', () => {
    it('préfère le libellé figé au libellé actuel', () => {
        expect(readChecklist('{"p1":true,"p2":false}', '{"p1":"Pneus","p2":"Huile"}', { p1: 'Roues' })).toEqual([
            { id: 'p1', label: 'Pneus', checked: true },
            { id: 'p2', label: 'Huile', checked: false },
        ]);
    });

    it('ancienne sortie : libellé actuel, sinon « Point supprimé » ; un point ajouté depuis n\'apparaît pas', () => {
        expect(readChecklist('{"p1":true,"p2":false}', null, { p1: 'Roues', p3: 'Ajouté depuis' })).toEqual([
            { id: 'p1', label: 'Roues', checked: true },
            { id: 'p2', label: DELETED_CHECKLIST_ITEM_LABEL, checked: false },
        ]);
    });

    it('point sans libellé figé dans une sortie récente : « Point supprimé »', () => {
        expect(readChecklist('{"p1":true,"x":true}', '{"p1":"Pneus"}', {})).toEqual([
            { id: 'p1', label: 'Pneus', checked: true },
            { id: 'x', label: 'Point supprimé', checked: true },
        ]);
    });

    it.each([null, undefined, '', '{}', '{illisible', '[]', 'null', '"texte"'])('réponse %o : pas de checklist', (answers) => {
        expect(readChecklist(answers, '{"p1":"Pneus"}', { p1: 'Pneus' })).toBeNull();
    });

    it('libellés figés illisibles : repli sur le libellé actuel', () => {
        expect(readChecklist('{"p1":true}', '{illisible', { p1: 'Roues' })).toEqual([{ id: 'p1', label: 'Roues', checked: true }]);
    });

    it('un identifiant homonyme d\'une propriété héritée n\'a pas de libellé', () => {
        expect(readChecklist('{"constructor":true}', '{}', {})).toEqual([{ id: 'constructor', label: 'Point supprimé', checked: true }]);
    });
});
