import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../mod.ts";
import { reviewUpdateFormAnswersFn } from "./reviewUpdateFormAnswers.fn.ts";
import { reviewUpdateFormAnswersValidator } from "./reviewUpdateFormAnswers.val.ts";

export const reviewUpdateFormAnswersSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		fn: reviewUpdateFormAnswersFn,
		actName: "reviewUpdateFormAnswers",
		preAct: [
			setTokens,
			setUser,
			grantAccess({
				levels: ["Manager", "Ghost", "OrgHead", "UnitHead"],
			}),
		],
		validator: reviewUpdateFormAnswersValidator(),
		validationRunType: "create",
	});
