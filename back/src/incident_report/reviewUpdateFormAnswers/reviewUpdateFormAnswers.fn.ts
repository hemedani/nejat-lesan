import { type ActFn } from "@deps";
import { coreApp, incident_report } from "../../../mod.ts";
import { type MyContext } from "@lib";
import { applyReviewFormAnswers } from "../../shared/reviewFormAnswers.ts";

export const reviewUpdateFormAnswersFn: ActFn = async (body) => {
	const { set, get } = body.details;
	const { user }: MyContext = coreApp.contextFns
		.getContextModel() as MyContext;
	const { _id, expectedUpdatedAt, answers } = set as {
		_id: string;
		expectedUpdatedAt: Date;
		answers: Record<string, unknown>;
	};

	return await applyReviewFormAnswers({
		source: "incident_report",
		model: incident_report as never,
		_id,
		expectedUpdatedAt,
		answers,
		user,
		get,
	});
};
