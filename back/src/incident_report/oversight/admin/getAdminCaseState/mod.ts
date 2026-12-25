import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { getAdminCaseStateFn } from "./getAdminCaseState.fn.ts";
import { getAdminCaseStateValidator } from "./getAdminCaseState.val.ts";

export const getAdminCaseStateSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "getAdminCaseState",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: getAdminCaseStateFn,
		validator: getAdminCaseStateValidator(),
	});
