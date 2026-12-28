import type { LiteralAnswerAliases } from "./normalize-answers.ts";

/**
 * Legacy label variants whose Persian text changed between accident form
 * versions, so label matching alone cannot recover the option value.
 *
 * Keys are the field's templated path (`vehicles[].plateType`) as reported by
 * `walkNodes`; values map an old label to the value the current definition
 * declares.
 */
export const LEGACY_ACCIDENT_OPTION_ALIASES: LiteralAnswerAliases = {
	collision: {
		"برخورد با وسیله نقلیه": "vehicle_vehicle",
		"برخورد با شیء ثابت": "vehicle_fixed_object",
		"برخورد با موتورسیکلت": "vehicle_motorcycle",
		"برخورد با حیوان": "vehicle_animal",
	},
	"vehicles[].plateType": {
		"منطقه آزاد": "free_zone_permanent",
	},
};
