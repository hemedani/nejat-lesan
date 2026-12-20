import { describe, expect, it } from 'vitest';
import {
  evalRule,
  FORM_ICON_NAMES,
  isFormIconName,
  isNodeRequired,
  resolveOptions,
  seedDefaultAnswers,
  validateForm,
  visiblePages,
} from '@forms';
import type { AnswerTree, ContentNode, FieldNode } from '@forms';
import { qaAccidentFormDefinition } from './qa-accident-form';
import { canLeavePage, reachablePages, setFieldAnswer } from './form-state';
import { toStoredValue } from './form-datetime';

const definition = qaAccidentFormDefinition;

const fieldKeysOf = (pageKey: string): string[] => {
  const page = definition.pages.find((candidate) => candidate.key === pageKey);
  const keys: string[] = [];
  const visit = (nodes: ContentNode[]) => {
    for (const node of nodes) {
      keys.push(node.key);
      if (node.kind !== 'field') visit(node.children);
    }
  };
  for (const section of page?.sections ?? []) visit(section.nodes ?? []);
  return keys;
};

const nodeOf = (key: string): ContentNode | undefined => {
  let found: ContentNode | undefined;
  const visit = (nodes: ContentNode[]) => {
    for (const node of nodes) {
      if (node.key === key) found = node;
      if (node.kind !== 'field') visit(node.children);
    }
  };
  for (const page of definition.pages) {
    for (const section of page.sections ?? []) visit(section.nodes ?? []);
  }
  return found;
};

const fieldOf = (key: string): FieldNode | undefined => {
  const node = nodeOf(key);
  return node?.kind === 'field' ? (node as FieldNode) : undefined;
};

const optionsOf = (key: string) => {
  const source = fieldOf(key)?.options;
  return source?.kind === 'literal' ? source.items ?? [] : [];
};

const valuesOf = (key: string) => optionsOf(key).map((item) => item.value);

const ALL_COLLISIONS = [
  'vehicle_vehicle', 'rollover', 'off_road', 'vehicle_fixed_object', 'fire',
  'vehicle_animal', 'multiple', 'vehicle_multiple', 'vehicle_parked',
  'vehicle_motorcycle', 'vehicle_pedestrian', 'motorcycle_bicycle',
  'occupant_ejected', 'motorcycle_motorcycle', 'vehicle_bicycle',
  'bicycle_pedestrian', 'motorcycle_pedestrian', 'pedestrian_fall', 'rider',
  'unknown',
];

const PEDESTRIAN_COLLISIONS = [
  'vehicle_pedestrian', 'bicycle_pedestrian', 'motorcycle_pedestrian',
  'pedestrian_fall',
];

describe('Accident form definition — structure', () => {
  it('covers every step of the report', () => {
    expect(definition.pages.map((page) => page.key)).toEqual([
      'location', 'basics', 'accidentDetails', 'environment', 'vehiclesPage',
      'people', 'facilityDamage', 'review',
    ]);
  });

  it('numbers the steps without gaps and ends on the review step', () => {
    expect(definition.pages.map((page) => page.order)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    expect(definition.pages.at(-1)?.key).toBe('review');
    expect(definition.pages.at(-1)?.ui).toBe('review');
  });

  it('uses only field types the engine renders', () => {
    const supported = new Set([
      'text', 'textarea', 'number', 'date', 'time', 'datetime', 'select',
      'multi_select', 'boolean', 'choice_group', 'reference', 'plate', 'file',
      'location', 'computed',
    ]);
    const visit = (nodes: ContentNode[]) => {
      for (const node of nodes) {
        if (node.kind === 'field') expect(supported.has(node.type)).toBe(true);
        if (node.kind !== 'field') visit(node.children);
      }
    };
    for (const page of definition.pages) {
      for (const section of page.sections ?? []) visit(section.nodes ?? []);
    }
  });

  it('has no duplicate keys anywhere, since rules address fields by key', () => {
    const seen = new Set<string>();
    const visit = (nodes: ContentNode[]) => {
      for (const node of nodes) {
        expect(seen.has(node.key)).toBe(false);
        seen.add(node.key);
        if (node.kind !== 'field') visit(node.children);
      }
    };
    for (const page of definition.pages) {
      expect(seen.has(page.key)).toBe(false);
      seen.add(page.key);
      for (const section of page.sections ?? []) {
        expect(seen.has(section.key)).toBe(false);
        seen.add(section.key);
        visit(section.nodes ?? []);
      }
    }
  });

  it('declares only icons the shared form-icon vocabulary can draw', () => {
    const declared: unknown[] = [];
    for (const page of definition.pages) {
      declared.push(page.icon);
      for (const section of page.sections ?? []) {
        declared.push(section.icon);
        const visit = (nodes: ContentNode[]) => {
          for (const node of nodes) {
            declared.push('icon' in node ? node.icon : undefined);
            if (node.kind !== 'field') visit(node.children);
          }
        };
        visit(section.nodes ?? []);
      }
    }
    const present = declared.filter(
      (icon): icon is string =>
        typeof icon === 'string' && icon.trim() !== '',
    );
    expect(present.filter((icon) => !isFormIconName(icon))).toEqual([]);
    expect(FORM_ICON_NAMES.length).toBeGreaterThan(0);
  });

  it('nests a repeatable inside a repeatable for passengers', () => {
    const keys = fieldKeysOf('vehiclesPage');
    expect(keys).toContain('vehicles');
    expect(keys).toContain('passengers');
    expect(keys).toContain('passenger_health');
  });

  it('keeps literal choices unbound so their data keys are stored losslessly', () => {
    expect(fieldOf('severity')?.binding).toBeUndefined();
    expect(fieldOf('collision')?.binding).toBeUndefined();
    expect(fieldOf('lighting')?.binding).toBeUndefined();
    expect(fieldOf('date_of_accident')?.binding).toEqual({
      kind: 'pure',
      path: 'date_of_accident',
    });
  });

  it('never binds a relation to a field that is not a reference list', () => {
    const offenders: string[] = [];
    const visit = (nodes: ContentNode[]) => {
      for (const node of nodes) {
        if (node.kind === 'field') {
          const binding = node.binding;
          const options = node.options;
          if (
            binding && (binding.kind === 'relation' || binding.kind === 'dto') &&
            options?.kind !== 'reference'
          ) {
            offenders.push(node.key);
          }
        } else {
          visit(node.children);
        }
      }
    };
    for (const page of definition.pages) {
      for (const section of page.sections ?? []) visit(section.nodes ?? []);
    }
    expect(offenders).toEqual([]);
  });
});

describe('Accident form — spec vocabulary', () => {
  it('offers the four directions and four lanes with data-key values', () => {
    expect(valuesOf('direction')).toEqual([
      'outbound', 'inbound', 'mahshahr_to_bandar_imam',
      'bandar_imam_to_mahshahr',
    ]);
    expect(valuesOf('lane')).toEqual([
      'right_shoulder', 'lane_1', 'lane_2', 'median_shoulder',
    ]);
  });

  it('offers all twenty collisions with exact labels', () => {
    expect(valuesOf('collision')).toEqual(ALL_COLLISIONS);
    expect(optionsOf('collision')[0]).toMatchObject({
      value: 'vehicle_vehicle',
      label: 'برخورد وسیله نقلیه با یک وسیله نقلیه',
    });
    expect(optionsOf('collision').at(-1)).toMatchObject({
      value: 'unknown',
      label: 'نامشخص',
    });
  });

  it('marks dangerous severity and vehicle choices as danger', () => {
    expect(optionsOf('severity').find((item) => item.value === 'fatal')?.tone)
      .toBe('danger');
    expect(
      optionsOf('vehicleType').find((item) => item.value === 'hazmat_tanker')
        ?.tone,
    ).toBe('danger');
  });

  it('shows cargo only for the five cargo vehicle types', () => {
    const cargo = fieldOf('cargo')!;
    const withCargo = ['pickup', 'light_truck', 'truck', 'trailer', 'hazmat_tanker'];
    for (const vehicleType of valuesOf('vehicleType')) {
      expect(
        evalRule(cargo.visibleWhen!, { vehicleType }),
        `cargo visibility for ${vehicleType}`,
      ).toBe(withCargo.includes(vehicleType));
    }
    expect(isNodeRequired(cargo, { vehicleType: 'truck' })).toBe(true);
  });

  it('uses a single composite plate body with the five numbered layouts', () => {
    const plate = fieldOf('plate')!;
    expect(plate.plateVariants).toHaveLength(5);
    expect(plate.plateVariants?.map((variant) => variant.parts.length)).toEqual([
      4, 2, 2, 3, 5,
    ]);
    expect(fieldOf('plateType')?.clearOnChange).toEqual(['plate']);
    expect(evalRule(plate.visibleWhen!, { plateType: 'unavailable' })).toBe(false);
    expect(evalRule(plate.visibleWhen!, { plateType: 'national' })).toBe(true);
  });
});

describe('Accident form — conditional people step', () => {
  it('is reachable only for the four pedestrian collision ids', () => {
    for (const collision of ALL_COLLISIONS) {
      expect(
        reachablePages(definition, { collision }).some((page) => page.key === 'people'),
        `people page for ${collision}`,
      ).toBe(PEDESTRIAN_COLLISIONS.includes(collision));
    }
    expect(reachablePages(definition, {}).some((page) => page.key === 'people'))
      .toBe(false);
  });

  it('confirms before removing people and keeps them between pedestrian ids', () => {
    const before: AnswerTree = {
      collision: 'vehicle_pedestrian',
      pedestrians: [{ pedestrian_health: 'injured' }],
    };
    const between = setFieldAnswer(
      definition,
      before,
      'collision',
      'bicycle_pedestrian',
    );
    expect(between.pedestrians).toEqual([{ pedestrian_health: 'injured' }]);
    const away = setFieldAnswer(definition, before, 'collision', 'rollover');
    expect(away.pedestrians).toBeUndefined();
  });

  it('declares the confirmation copy on the collision field', () => {
    expect(fieldOf('collision')?.confirmOnChange).toMatchObject({
      title: 'تغییر نوع برخورد',
      confirmLabel: 'تغییر و حذف اطلاعات',
    });
  });
});

describe('Accident form — vehicle minimum follows the collision', () => {
  it('waives the minimum for bicycle_pedestrian and pedestrian_fall only', () => {
    for (const collision of ['bicycle_pedestrian', 'pedestrian_fall']) {
      expect(
        canLeavePage(definition, { collision }, 'vehiclesPage'),
        `vehicle minimum for ${collision}`,
      ).toBe(true);
    }
    expect(canLeavePage(definition, { collision: 'rollover' }, 'vehiclesPage'))
      .toBe(false);
    expect(canLeavePage(definition, {}, 'vehiclesPage')).toBe(false);
  });

  it('still demands a complete vehicle even after a row is added', () => {
    expect(
      canLeavePage(
        definition,
        { collision: 'rollover', vehicles: [{ vehicleType: 'car' }] },
        'vehiclesPage',
      ),
    ).toBe(false);
  });

  it('accepts the vehicles page once each row is complete', () => {
    const answers: AnswerTree = {
      collision: 'rollover',
      vehicles: [{
        vehicleType: 'car',
        plateType: 'national',
        plate: { prefix: '12', letter: 'ب', serial: '345', iran: '67' },
        mobility: 'moving',
        driver: [{
          driver_presence: 'present',
          driver_documents: 'no',
        }],
      }],
    };
    expect(canLeavePage(definition, answers, 'vehiclesPage')).toBe(true);
  });
});

describe('Accident form — damage question', () => {
  it('reaches the damage page before the question is answered', () => {
    expect(reachablePages(definition, {}).map((page) => page.key))
      .toContain('facilityDamage');
  });

  it('reaches it when there is no damage at all', () => {
    expect(
      reachablePages(definition, { hasDamage: 'no' }).map((page) => page.key),
    ).toContain('facilityDamage');
  });

  it('never renders the damage list when damage is refused', () => {
    const damages = nodeOf('damages');
    expect(damages?.visibleWhen).toBeDefined();
    expect(evalRule(damages!.visibleWhen!, { hasDamage: 'no' })).toBe(false);
    expect(evalRule(damages!.visibleWhen!, { hasDamage: 'yes' })).toBe(true);
  });

  it('blocks the page once damage is confirmed but nothing is recorded', () => {
    expect(canLeavePage(definition, { hasDamage: 'yes' }, 'facilityDamage'))
      .toBe(false);
    expect(canLeavePage(definition, { hasDamage: 'no' }, 'facilityDamage'))
      .toBe(true);
  });

  it('confirms and clears damage cards only when answering no', () => {
    expect(fieldOf('hasDamage')?.confirmOnChange).toMatchObject({
      title: 'تغییر پاسخ آسیب تجهیزات',
      confirmLabel: 'تأیید و پاک کردن',
    });
    const before: AnswerTree = {
      hasDamage: 'yes',
      damages: [{ equipmentType: 'guardrail' }],
    };
    const cleared = setFieldAnswer(definition, before, 'hasDamage', 'no');
    expect(cleared.damages).toBeUndefined();
    const kept = setFieldAnswer(
      definition,
      { hasDamage: 'no' },
      'hasDamage',
      'yes',
    );
    expect(kept.hasDamage).toBe('yes');
  });

  it('uses catalog-backed equipment types and component options', () => {
    expect(valuesOf('equipmentType')).toContain('guardrail');
    expect(valuesOf('equipmentType')).toContain('other');
    expect(fieldOf('component')?.options).toEqual({
      kind: 'catalog_components',
      typePath: 'equipmentType',
    });
    expect(fieldOf('equipmentType')?.confirmOnChange?.title)
      .toBe('تغییر نوع تجهیز');
  });
});

describe('Accident form — warnings and cascades', () => {
  it('warns, but does not block, on damage-only severity with a casualty', () => {
    const result = validateForm(definition, {
      severity: 'property',
      vehicles: [{ passengers: [{ passenger_health: 'injured' }] }],
    });
    expect(
      result.warnings.some((issue) =>
        issue.message ===
          'شدت خسارتی است، اما برای افراد مصدومیت یا فوت ثبت شده است.'
      ),
    ).toBe(true);
    expect(fieldOf('severity')?.requiredWhen?.op).toBe('always');
  });

  it('warns when a damage-only severity hides a driver casualty', () => {
    const result = validateForm(definition, {
      severity: 'property',
      vehicles: [{ driver: [{ driver_presence: 'fatal' }] }],
    });
    expect(
      result.warnings.some((issue) =>
        issue.message ===
          'شدت خسارتی است، اما برای افراد مصدومیت یا فوت ثبت شده است.'
      ),
    ).toBe(true);
  });

  it('warns when a vehicle collision has only one vehicle on file', () => {
    const one = validateForm(definition, {
      collision: 'vehicle_vehicle',
      vehicles: [{}],
    });
    expect(
      one.warnings.some((issue) =>
        issue.message ===
          'برای نوع برخورد انتخاب‌شده کمتر از دو وسیله ثبت شده است.'
      ),
    ).toBe(true);
    const two = validateForm(definition, {
      collision: 'vehicle_vehicle',
      vehicles: [{}, {}],
    });
    expect(
      two.warnings.some((issue) =>
        issue.message ===
          'برای نوع برخورد انتخاب‌شده کمتر از دو وسیله ثبت شده است.'
      ),
    ).toBe(false);
  });

  it('clears the composite plate when the plate type changes', () => {
    const before: AnswerTree = {
      plateType: 'national',
      plate: { prefix: '12', letter: 'ب', serial: '345', iran: '67' },
    };
    const after = setFieldAnswer(definition, before, 'plateType', 'motorcycle');
    expect(after.plate).toBeUndefined();
    expect(after.plateType).toBe('motorcycle');
  });

  it('clears cargo when the vehicle type leaves the cargo set', () => {
    const before: AnswerTree = {
      vehicleType: 'truck',
      cargo: 'building',
    };
    const after = setFieldAnswer(definition, before, 'vehicleType', 'car');
    expect(after.cargo).toBeUndefined();
    const kept = setFieldAnswer(definition, before, 'vehicleType', 'pickup');
    expect(kept.cargo).toBe('building');
  });

  it('shows driver document files only for yes and requires them', () => {
    const photos = fieldOf('driver_document_photos')!;
    expect(evalRule(photos.visibleWhen!, { driver_documents: 'yes' })).toBe(true);
    expect(evalRule(photos.visibleWhen!, { driver_documents: 'no' })).toBe(false);
    expect(photos.requiredMessage)
      .toBe('اگر مدارک در دسترس است، دست‌کم یک فایل اضافه کنید.');
  });
});

describe('Accident form — client arrangement retained', () => {
  it('asks for the driver before the passengers', () => {
    const order = fieldKeysOf('vehiclesPage');
    expect(order.indexOf('driver')).toBeGreaterThan(-1);
    expect(order.indexOf('driver')).toBeLessThan(order.indexOf('passengers'));
  });

  it('has no driver health field, because driver_presence already records it', () => {
    const order = fieldKeysOf('vehiclesPage');
    expect(order).not.toContain('driver_health');
    expect(order).toContain('driver_presence');
  });

  it('starts the accident date and time at now', () => {
    expect(fieldOf('date_of_accident')?.defaultSource).toBe('now');
    expect(fieldOf('time_of_accident')?.defaultSource).toBe('now');
  });

  it('seeds them in the format the picker itself writes', () => {
    const now = new Date(2026, 9, 12, 14, 37, 0, 0);
    expect(seedDefaultAnswers(definition, {}, now)).toEqual({
      date_of_accident: toStoredValue('date', now),
      time_of_accident: toStoredValue('time', now),
    });
  });

  it('leaves a date the officer already chose alone', () => {
    const now = new Date(2026, 9, 12, 14, 37, 0, 0);
    const answers: AnswerTree = { date_of_accident: '2026-09-30' };
    expect(seedDefaultAnswers(definition, answers, now)).toEqual({
      date_of_accident: '2026-09-30',
      time_of_accident: toStoredValue('time', now),
    });
  });

  it('no longer carries the traffic and emergency page', () => {
    expect(definition.pages.map((page) => page.key)).not.toContain(
      'emergencyActions',
    );
    const gone = ['traffic', 'emergency', 'emergencyNotes', 'support'];
    for (const key of gone) expect(nodeOf(key)).toBeUndefined();
  });
});

describe('Accident form — a complete report validates cleanly', () => {
  it('produces no errors once every required answer is present', () => {
    const answers: AnswerTree = {
      direction: 'outbound',
      lane: 'lane_1',
      incident_coords: { lat: 30.86, lng: 48.94 },
      date_of_accident: '2026-10-01',
      time_of_accident: '12:30',
      severity: 'property',
      collision: 'rollover',
      lighting: 'day',
      weather: 'clear',
      vehicles: [{
        vehicleType: 'car',
        plateType: 'national',
        plate: { prefix: '12', letter: 'ب', serial: '345', iran: '67' },
        mobility: 'moving',
        driver: [{
          driver_presence: 'present',
          driver_documents: 'no',
        }],
      }],
      hasDamage: 'no',
    };
    expect(validateForm(definition, answers).errors).toEqual([]);
    for (const page of visiblePages(definition, answers)) {
      expect(
        canLeavePage(definition, answers, page.key),
        `page ${page.key} should be submittable`,
      ).toBe(true);
    }
  });

  it('rejects legacy Persian literals by option membership', () => {
    const result = validateForm(definition, {
      direction: 'اهواز به بندر امام',
      severity: 'خسارتی',
    });
    for (const path of ['direction', 'severity']) {
      expect(
        result.errors.some((issue) =>
          issue.path === path && issue.message === 'گزینه انتخابی معتبر نیست.'
        ),
      ).toBe(true);
    }
  });

  it('has no options for a field whose source is not literal', () => {
    expect(resolveOptions(fieldOf('component')!, {})).toEqual([]);
  });
});
