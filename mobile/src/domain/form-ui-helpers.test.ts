import { describe, expect, it } from 'vitest';
import {
  findNode,
  qaAccidentFormDefinition,
  roadDamageFormDefinition,
  visibleNodeKeys,
} from '@forms';
import type { AnswerTree, FieldNode, FormDefinition, RepeatableNode } from '@forms';
import {
  buildReviewSummaries,
  seedAutoAddedRows,
  shouldConfirmChange,
} from './form-state';

const collidingWithPedestrians: AnswerTree = {
  collision: 'vehicle_vehicle',
  pedestrians: [{ pedestrian_health: 'healthy' }],
};

describe('shouldConfirmChange', () => {
  const collision = findNode(qaAccidentFormDefinition, 'collision') as FieldNode;

  it('confirms a collision change that would clear pedestrians', () => {
    expect(shouldConfirmChange(collision, collidingWithPedestrians, [], 'rollover')).toBe(true);
  });

  it('does not confirm when the value is unchanged', () => {
    expect(shouldConfirmChange(collision, collidingWithPedestrians, [], 'vehicle_vehicle')).toBe(false);
  });

  it('does not confirm when nobody would be cleared', () => {
    expect(shouldConfirmChange(collision, { collision: 'vehicle_vehicle' }, [], 'rollover')).toBe(false);
    expect(
      shouldConfirmChange(collision, { collision: 'vehicle_vehicle', pedestrians: [] }, [], 'rollover'),
    ).toBe(false);
  });

  it('does not confirm a change whose conditional clear rule does not match', () => {
    // vehicle_pedestrian is one of the pedestrian collisions, so the people
    // answers are kept and there is nothing destructive to confirm.
    expect(
      shouldConfirmChange(collision, collidingWithPedestrians, [], 'vehicle_pedestrian'),
    ).toBe(false);
  });

  it('does not confirm when the field declares no confirmation metadata', () => {
    const severity = findNode(qaAccidentFormDefinition, 'severity') as FieldNode;
    expect(shouldConfirmChange(severity, { severity: 'property' }, [], 'injury')).toBe(false);
  });

  it('checks explicit clearOnChange targets in the enclosing row scope', () => {
    const equipmentType = findNode(roadDamageFormDefinition, 'equipmentType') as FieldNode;
    const row = {
      equipmentType: 'guardrail',
      components: [{ component: 'guardrail.beam', quantity: '2' }],
      description: 'توضیح',
    };
    const answers: AnswerTree = { damages: [row] };

    expect(shouldConfirmChange(equipmentType, answers, [row], 'sign')).toBe(true);
    expect(shouldConfirmChange(equipmentType, { damages: [{}] }, [{}], 'sign')).toBe(false);
  });
});

const customRepeatable = (
  key: string,
  extra: Partial<RepeatableNode> = {},
  pageVisibleWhen?: FormDefinition['pages'][number]['visibleWhen'],
): FormDefinition => ({
  schemaVersion: 1,
  name: 'فرم آزمایشی',
  pages: [
    {
      key: 'page',
      title: 'صفحه',
      order: 1,
      ...(pageVisibleWhen ? { visibleWhen: pageVisibleWhen } : {}),
      sections: [
        {
          key: 'section',
          title: 'بخش',
          order: 1,
          nodes: [
            {
              kind: 'repeatable',
              key,
              label: 'ردیف',
              order: 1,
              autoAddFirst: true,
              children: [
                { kind: 'field', key: 'note', type: 'text', label: 'توضیح', order: 1 },
              ],
              ...extra,
            } as RepeatableNode,
          ],
        },
      ],
    },
  ],
});

describe('seedAutoAddedRows', () => {
  it('adds exactly one first row, records the key, and never repeats', () => {
    const visible = visibleNodeKeys(roadDamageFormDefinition, {});
    const first = seedAutoAddedRows(roadDamageFormDefinition, {}, [], visible);

    expect(first.answers.damages).toEqual([{}]);
    expect(first.seededKeys).toEqual(['damages']);

    const second = seedAutoAddedRows(
      roadDamageFormDefinition,
      first.answers,
      first.seededKeys,
      visible,
    );
    expect(second.answers).toBe(first.answers);
    expect(second.seededKeys).toEqual(['damages']);
  });

  it('does not seed a hidden repeatable', () => {
    const definition = customRepeatable('rows', {
      visibleWhen: { op: 'eq', path: 'show', value: 'yes' },
    });
    const answers: AnswerTree = { show: 'no' };
    const visible = visibleNodeKeys(definition, answers);
    const result = seedAutoAddedRows(definition, answers, [], visible);

    expect(result.answers).toBe(answers);
    expect(result.answers.rows).toBeUndefined();
    expect(result.seededKeys).toEqual([]);
  });

  it('does not seed a repeatable on a hidden page', () => {
    const definition = customRepeatable('rows', {}, {
      op: 'eq',
      path: 'show',
      value: 'yes',
    });
    const answers: AnswerTree = { show: 'no' };
    const visible = visibleNodeKeys(definition, answers);
    const result = seedAutoAddedRows(definition, answers, [], visible);

    expect(result.answers).toBe(answers);
    expect(result.seededKeys).toEqual([]);
  });

  it('leaves an existing row untouched', () => {
    const answers: AnswerTree = { damages: [{ equipmentType: 'guardrail' }] };
    const visible = visibleNodeKeys(roadDamageFormDefinition, answers);
    const result = seedAutoAddedRows(roadDamageFormDefinition, answers, [], visible);

    expect(result.answers).toBe(answers);
    expect(result.seededKeys).toEqual([]);
    expect((result.answers.damages as unknown[]).length).toBe(1);
  });

  it('adds nothing when maxItems is zero', () => {
    const definition = customRepeatable('rows', { maxItems: 0 });
    const visible = visibleNodeKeys(definition, {});
    const result = seedAutoAddedRows(definition, {}, [], visible);

    expect(result.answers).toEqual({});
    expect(result.seededKeys).toEqual([]);
  });

  it('keeps a persisted zero-row draft zero when the seed marker is present', () => {
    const stored: AnswerTree = {};
    const marker = ['damages'];
    const visible = visibleNodeKeys(roadDamageFormDefinition, stored);
    const result = seedAutoAddedRows(roadDamageFormDefinition, stored, marker, visible);

    expect(result.answers).toBe(stored);
    expect(result.answers.damages).toBeUndefined();
    expect(result.seededKeys).toEqual(['damages']);
  });
});

describe('buildReviewSummaries', () => {
  const answers: AnswerTree = {
    severity: 'property',
    collision: 'rollover',
    lighting: 'day',
    weather: 'rain',
    vehicles: [
      { vehicleType: 'car', plateType: 'national', mobility: 'moving' },
    ],
    // Stale answers for the now-hidden people page must not leak into review.
    pedestrians: [{ pedestrian_health: 'healthy' }],
  };

  it('skips hidden pages and hidden nodes', () => {
    const summaries = buildReviewSummaries(qaAccidentFormDefinition, answers);
    const pageKeys = summaries.map((summary) => summary.pageKey);

    expect(pageKeys).toContain('accidentDetails');
    expect(pageKeys).toContain('vehiclesPage');
    expect(pageKeys).not.toContain('people');
    expect(pageKeys).not.toContain('review');

    const vehicles = summaries.find((summary) => summary.pageKey === 'vehiclesPage');
    const nodeKeys = vehicles?.sections.flatMap((section) =>
      section.rows.map((row) => row.nodeKey),
    );
    expect(nodeKeys).toContain('vehicleType');
    // `cargo` is conditional on cargo-carrying vehicle types; this is a car.
    expect(nodeKeys).not.toContain('cargo');
    expect(JSON.stringify(summaries)).not.toContain('pedestrian_health');
  });

  it('renders option labels rather than raw option keys', () => {
    const summaries = buildReviewSummaries(qaAccidentFormDefinition, answers);
    const accident = summaries.find((summary) => summary.pageKey === 'accidentDetails');
    const environment = summaries.find((summary) => summary.pageKey === 'environment');
    const vehicles = summaries.find((summary) => summary.pageKey === 'vehiclesPage');

    const rowValue = (page: typeof accident, nodeKey: string) =>
      page?.sections.flatMap((section) => section.rows).find(
        (row) => row.nodeKey === nodeKey,
      )?.value;

    expect(rowValue(accident, 'severity')).toBe('خسارتی');
    expect(rowValue(accident, 'collision')).toBe('واژگونی و سقوط');
    expect(rowValue(environment, 'lighting')).toBe('روز');
    expect(rowValue(environment, 'weather')).toBe('بارانی');
    expect(rowValue(vehicles, 'vehicleType')).toBe('سواری');
    expect(rowValue(vehicles, 'plateType')).toBe('ملی');
    expect(rowValue(vehicles, 'mobility')).toBe('قابل حرکت');
    expect(JSON.stringify(summaries)).not.toContain('"vehicle_vehicle"');
  });

  it('includes repeatable counts and row values', () => {
    const summaries = buildReviewSummaries(qaAccidentFormDefinition, answers);
    const vehicles = summaries.find((summary) => summary.pageKey === 'vehiclesPage');
    const rows = vehicles?.sections.flatMap((section) => section.rows) ?? [];

    expect(rows.some((row) => row.nodeKey === 'vehicles' && row.value.includes('1'))).toBe(true);
    expect(rows.some((row) => row.value === 'سواری')).toBe(true);
    expect(rows.some((row) => row.value === 'ملی')).toBe(true);
  });

  it('preserves unknown values as plain text instead of dropping them', () => {
    const summaries = buildReviewSummaries(qaAccidentFormDefinition, {
      ...answers,
      severity: 'unknown_custom_value',
    });
    const accident = summaries.find((summary) => summary.pageKey === 'accidentDetails');
    const severity = accident?.sections
      .flatMap((section) => section.rows)
      .find((row) => row.nodeKey === 'severity');

    expect(severity?.value).toBe('unknown_custom_value');
  });

  it('does not mutate the answers tree', () => {
    const before = JSON.stringify(answers);
    const answersCopy = JSON.parse(before);
    buildReviewSummaries(qaAccidentFormDefinition, answersCopy);
    expect(JSON.stringify(answersCopy)).toBe(before);
  });
});
