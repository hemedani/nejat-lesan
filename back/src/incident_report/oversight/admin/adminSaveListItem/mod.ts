import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { adminSaveListItemFn } from "./adminSaveListItem.fn.ts";
import { adminSaveListItemValidator } from "./adminSaveListItem.val.ts";

export const adminSaveListItemSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "adminSaveListItem",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: adminSaveListItemFn,
		validator: adminSaveListItemValidator(),
	});
