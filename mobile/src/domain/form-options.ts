import type {
  AnswerTree,
  AnswerValue,
  ContentNode,
  OptionItem,
} from '@forms';
import { mergeReferenceOptions, resolveOptions } from '@forms';

export function resolveFieldOptionItems(
  node: ContentNode,
  answers: AnswerTree,
  options: Record<string, Array<{ _id: string; name: string }>>,
  scope: AnswerValue[],
): OptionItem[] {
  if (node.kind !== 'field') return [];

  if (node.type === 'boolean' && !node.options) {
    return [
      { value: 'بله', label: 'بله' },
      { value: 'خیر', label: 'خیر' },
    ];
  }

  if (node.options?.kind === 'reference') {
    const modelOptions = (options[node.options.model] ?? []).map((option) => ({
      value: option._id,
      label: option.name,
    }));
    const merged = mergeReferenceOptions(node.options, modelOptions);
    return resolveOptions(
      {
        ...node,
        options: { kind: 'literal', items: merged },
      },
      answers,
      scope,
    );
  }

  return resolveOptions(node, answers, scope);
}
