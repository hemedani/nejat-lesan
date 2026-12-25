import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../mod.ts";
import { reviewUpdateFn } from "./reviewUpdate.fn.ts";
import { reviewUpdateValidator } from "./reviewUpdate.val.ts";

export const reviewUpdateSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		fn: reviewUpdateFn,
		actName: "reviewUpdate",
		preAct: [
			setTokens,
			setUser,
			grantAccess({
				levels: ["Manager", "Ghost", "OrgHead", "UnitHead"],
			}),
		],
		validator: reviewUpdateValidator(),
		validationRunType: "create",
	});
