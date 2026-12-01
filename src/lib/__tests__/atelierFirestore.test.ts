import { describe, expect, it } from 'vitest';
import { Timestamp, serverTimestamp } from 'firebase/firestore';
import { stripUndefinedDeep } from '../atelierFirestore';

describe('stripUndefinedDeep', () => {
  it('removes undefined keys recursively while preserving Firestore Timestamp and serverTimestamp sentinel', () => {
    const ts = Timestamp.fromDate(new Date('2026-10-10T00:00:00Z'));
    const sentinel = serverTimestamp();

    const cleaned = stripUndefinedDeep({
      nome: 'Perfume Teste',
      opcional: undefined,
      custo: Number.NaN,
      infinito: Number.POSITIVE_INFINITY,
      data: ts,
      updatedAt: sentinel,
      aninhado: {
        a: 1,
        b: undefined,
      },
      lista: [1, undefined, { x: 'ok', y: undefined }],
    });

    expect('opcional' in cleaned).toBe(false);
    expect(cleaned.custo).toBe(0);
    expect(cleaned.infinito).toBe(0);
    expect(cleaned.data).toBe(ts);
    expect(cleaned.updatedAt).toBe(sentinel);
    expect(cleaned.aninhado).toEqual({ a: 1 });
    expect(cleaned.lista).toEqual([1, undefined, { x: 'ok' }]);
  });
});
