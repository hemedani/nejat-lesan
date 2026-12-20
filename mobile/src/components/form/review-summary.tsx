import { StyleSheet, Text, View } from 'react-native';

import type { ReviewSummaryEntry } from '@/domain/form-state';
import { Button } from '@/components/ui/button';
import { AppTheme, Radius } from '@/constants/theme';

/**
 * Read-only summaries of the source pages on the review step.
 *
 * Each page carries its own «ویرایش» action, so the officer returns directly to
 * the page holding the answers to correct and the review page keeps rendering
 * its own final fields below these cards.
 */
export function ReviewSummary({
  summaries,
  pageTitles = {},
  onEditPage,
}: {
  summaries: ReviewSummaryEntry[];
  pageTitles?: Record<string, string>;
  onEditPage: (pageKey: string) => void;
}) {
  if (summaries.length === 0) return null;

  return (
    <View style={styles.wrap}>
      {summaries.map((summary) => (
        <View key={summary.pageKey} style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {pageTitles[summary.pageKey] ?? summary.pageKey}
            </Text>
            <Button
              accessibilityLabel={`ویرایش ${pageTitles[summary.pageKey] ?? summary.pageKey}`}
              label="ویرایش"
              onPress={() => onEditPage(summary.pageKey)}
              size="md"
              style={styles.editButton}
              variant="outline"
            />
          </View>

          {summary.sections.map((section) => (
            <View key={section.key} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              {section.rows.map((row, index) => (
                <View key={`${row.nodeKey}-${index}`} style={styles.row}>
                  <Text style={styles.label}>{row.label}</Text>
                  <Text style={styles.value}>{row.value || '—'}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  card: {
    backgroundColor: AppTheme.colors.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AppTheme.colors.border,
    padding: 14,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: AppTheme.colors.textBody,
    textAlign: 'right',
  },
  editButton: { minHeight: 36, paddingHorizontal: 12 },
  section: {
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AppTheme.colors.hairline,
    paddingTop: 8,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: AppTheme.colors.textSecondary,
    textAlign: 'right',
  },
  row: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 2,
  },
  label: {
    fontSize: 12,
    color: AppTheme.colors.textSecondary,
    textAlign: 'right',
    flexShrink: 1,
  },
  value: {
    fontSize: 12,
    color: AppTheme.colors.textBody,
    textAlign: 'left',
    flexShrink: 1,
  },
});
