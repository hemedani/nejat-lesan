import { useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type {
  AnswerTree,
  AnswerValue,
  ContentNode,
  FieldNode,
  RepeatableNode,
} from '@forms';
import { equipmentUnitById, isNodeVisible, resolveOptions } from '@forms';
import { addNestedRow, readRows, removeNestedRow } from '@/domain/form-state';
import { CardShell } from '@/components/form-fields';
import { AppTheme } from '@/constants/theme';

type NodeRenderer = (
  node: ContentNode,
  scope: AnswerValue[],
  path: (string | number)[],
) => ReactNode;

/**
 * Presentation for an `equipment_damage` repeatable.
 *
 * All visibility, option availability and validation still come from the shared
 * engine through `renderNode`; this component only adds the damage-card layout
 * with its component rows and the catalog unit label beside each quantity.
 */
export function DamageCard({
  node,
  answers,
  scope,
  path,
  onChange,
  renderNode,
}: {
  node: RepeatableNode;
  answers: AnswerTree;
  scope: AnswerValue[];
  path: (string | number)[];
  onChange: (next: AnswerTree) => void;
  renderNode: NodeRenderer;
}) {
  const [openRow, setOpenRow] = useState<number | null>(0);
  const rows = readRows(answers, scope, node.key);
  const max = node.maxItems;
  const atMax = typeof max === 'number' && rows.length >= max;

  const componentUnitLabel = (
    componentField: FieldNode | undefined,
    row: Record<string, AnswerValue>,
    componentScope: AnswerValue[],
  ): string | undefined => {
    if (!componentField) return undefined;
    const selectedValue = row[componentField.key];
    if (selectedValue === undefined) return undefined;

    const selected = resolveOptions(componentField, answers, componentScope).find(
      (option) => option.value === selectedValue,
    );
    const unitId = selected?.unitId;
    if (!unitId) return undefined;

    if (unitId === 'custom') {
      const customUnit = row.customUnit;
      if (typeof customUnit === 'string' && customUnit.trim() !== '') {
        return customUnit.trim();
      }
    }
    return equipmentUnitById(unitId)?.label;
  };

  const renderComponents = (
    components: RepeatableNode,
    damageScope: AnswerValue[],
    damagePath: (string | number)[],
  ) => {
    if (!isNodeVisible(components, answers, damageScope)) return null;

    const componentRows = readRows(answers, damageScope, components.key);
    const componentMax = components.maxItems;
    const componentAtMax =
      typeof componentMax === 'number' && componentRows.length >= componentMax;
    const componentField = components.children.find(
      (child): child is FieldNode =>
        child.kind === 'field' && child.options?.kind === 'catalog_components',
    );
    const componentPath = [...damagePath, components.key];

    return (
      <View key={components.key} style={styles.components}>
        <View style={styles.componentHead}>
          <Text style={styles.componentTitle}>{components.label}</Text>
          <Text style={styles.count}>
            {componentRows.length}
            {typeof componentMax === 'number' ? ` / ${componentMax}` : ''}
          </Text>
        </View>

        {componentRows.map((componentRow, componentIndex) => {
          const componentRowPath = [...componentPath, componentIndex];
          const componentScope: AnswerValue[] = [
            ...damageScope,
            componentRow as AnswerValue,
          ];
          const unitLabel = componentUnitLabel(componentField, componentRow, componentScope);

          return (
            <CardShell
              key={componentIndex}
              index={componentIndex}
              title={components.itemLabel ?? components.label}
              onRemove={
                componentRows.length > (components.minItems ?? 0)
                  ? () => onChange(removeNestedRow(answers, componentPath, componentIndex))
                  : undefined
              }
            >
              <View style={styles.componentFields}>
                {components.children.map((child) => {
                  if (!isNodeVisible(child, answers, componentScope)) return null;
                  const rendered = renderNode(child, componentScope, componentRowPath);
                  if (
                    child.kind === 'field' &&
                    child.key === 'quantity' &&
                    unitLabel
                  ) {
                    return (
                      <View key={child.key} style={styles.quantityRow}>
                        <View style={styles.quantityField}>{rendered}</View>
                        <Text style={styles.unit}>{unitLabel}</Text>
                      </View>
                    );
                  }
                  return rendered;
                })}
              </View>
            </CardShell>
          );
        })}

        <Text
          style={[styles.add, componentAtMax && styles.addDisabled]}
          onPress={() => {
            if (componentAtMax) return;
            onChange(addNestedRow(answers, componentPath, {}));
          }}
        >
          {componentAtMax
            ? `حداکثر ${componentMax} مورد`
            : `+ افزودن ${components.itemLabel ?? components.label}`}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.repeatable}>
      <View style={styles.repeatableHead}>
        <Text style={styles.repeatableTitle}>{node.label}</Text>
        <Text style={styles.count}>
          {rows.length}
          {typeof max === 'number' ? ` / ${max}` : ''}
        </Text>
      </View>

      {node.description ? <Text style={styles.hint}>{node.description}</Text> : null}

      {rows.map((row, index) => {
        const expanded = openRow === index;
        const rowPath = [...path, node.key, index];
        const rowScope: AnswerValue[] = [...scope, row as AnswerValue];

        return (
          <CardShell
            key={index}
            index={index}
            title={node.itemLabel ?? node.label}
            onRemove={
              rows.length > (node.minItems ?? 0)
                ? () => onChange(removeNestedRow(answers, [...path, node.key], index))
                : undefined
            }
          >
            {expanded ? (
              <View style={styles.rows}>
                {node.children.map((child) =>
                  child.kind === 'repeatable' ? (
                    renderComponents(child, rowScope, rowPath)
                  ) : (
                    renderNode(child, rowScope, rowPath)
                  ),
                )}
                <Text style={styles.link} onPress={() => setOpenRow(null)}>
                  بستن
                </Text>
              </View>
            ) : (
              <Text style={styles.link} onPress={() => setOpenRow(index)}>
                تکمیل اطلاعات
              </Text>
            )}
          </CardShell>
        );
      })}

      <Text
        style={[styles.add, atMax && styles.addDisabled]}
        onPress={() => {
          if (atMax) return;
          onChange(addNestedRow(answers, [...path, node.key], {}));
          setOpenRow(rows.length);
        }}
      >
        {atMax ? `حداکثر ${max} مورد` : `+ افزودن ${node.itemLabel ?? node.label}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  repeatable: { gap: 8 },
  repeatableHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  repeatableTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: AppTheme.colors.textBody,
    textAlign: 'right',
  },
  count: { fontSize: 12, color: AppTheme.colors.textSecondary },
  hint: { fontSize: 11, color: AppTheme.colors.textSecondary, textAlign: 'right' },
  rows: { gap: 10 },
  components: {
    gap: 8,
    borderWidth: 1,
    borderColor: AppTheme.colors.border,
    borderRadius: 12,
    padding: 10,
    backgroundColor: AppTheme.colors.background,
  },
  componentHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  componentTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: AppTheme.colors.textBody,
    textAlign: 'right',
  },
  componentFields: { gap: 8 },
  quantityRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  quantityField: { flex: 1 },
  unit: {
    fontSize: 12,
    color: AppTheme.colors.textSecondary,
    paddingBottom: 10,
  },
  link: { fontSize: 13, color: AppTheme.colors.primary, textAlign: 'right' },
  add: { fontSize: 13, color: AppTheme.colors.primary, textAlign: 'center', paddingVertical: 8 },
  addDisabled: { color: AppTheme.colors.textSecondary },
});
