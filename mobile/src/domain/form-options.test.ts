import { describe, expect, it } from 'vitest';
import type { FieldNode } from '@forms';

import { resolveFieldOptionItems } from './form-options';

const manualDuplicate = '64b'.padEnd(22, '0') + '10';
const manualDasti = '64b'.padEnd(22, '0') + '11';

const referenceField = (options: FieldNode['options'], extra: Partial<FieldNode> = {}): FieldNode => ({
  kind: 'field',
  key: 'collision',
  type: 'reference',
  label: 'نوع برخورد',
  order: 1,
  options,
  ...extra,
});

const modelOptions = {
  collision_type: [
    { _id: 'id-1', name: 'نوع برخورد' },
    { _id: 'id-2', name: 'برخورد دیگر' },
  ],
};

describe('resolveFieldOptionItems', () => {
  it('merges manual items after model records and skips normalized duplicates', () => {
    const node = referenceField({
      kind: 'reference',
      model: 'collision_type',
      manualItems: [
        { value: manualDuplicate, label: 'نوع  برخورد' },
        { value: manualDasti, label: 'دستی' },
      ],
    });

    const items = resolveFieldOptionItems(
      node,
      {},
      { collision_type: [{ _id: 'id-1', name: 'نوع برخورد' }] },
      [],
    );

    expect(items).toEqual([
      { value: 'id-1', label: 'نوع برخورد' },
      { value: manualDasti, label: 'دستی' },
    ]);
  });

  it('filters model records with allowedIds but keeps manual items', () => {
    const node = referenceField({
      kind: 'reference',
      model: 'collision_type',
      allowedIds: ['id-1'],
      manualItems: [
        { value: manualDuplicate, label: 'نوع  برخورد' },
        { value: manualDasti, label: 'دستی' },
      ],
    });

    const items = resolveFieldOptionItems(node, {}, modelOptions, []);

    expect(items).toEqual([
      { value: 'id-1', label: 'نوع برخورد' },
      { value: manualDasti, label: 'دستی' },
    ]);
  });

  it('applies a static optionsFilter to the merged list', () => {
    const node = referenceField(
      {
        kind: 'reference',
        model: 'collision_type',
        manualItems: [
          { value: manualDuplicate, label: 'نوع  برخورد' },
          { value: manualDasti, label: 'دستی' },
        ],
      },
      {
        optionsFilter: { mode: 'static', values: [manualDasti] },
      },
    );

    const items = resolveFieldOptionItems(node, {}, modelOptions, []);

    expect(items).toEqual([{ value: manualDasti, label: 'دستی' }]);
  });

  it('returns yes/no for a boolean field without options', () => {
    const node: FieldNode = {
      kind: 'field',
      key: 'flag',
      type: 'boolean',
      label: 'وضعیت',
      order: 1,
    };

    expect(resolveFieldOptionItems(node, {}, {}, [])).toEqual([
      { value: 'بله', label: 'بله' },
      { value: 'خیر', label: 'خیر' },
    ]);
  });
});
