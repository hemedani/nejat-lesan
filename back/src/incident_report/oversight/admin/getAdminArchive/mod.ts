import { grantAccess, setTokens, setUser } from "@lib";
import { coreApp } from "../../../../../mod.ts";
import { getAdminArchiveFn } from "./getAdminArchive.fn.ts";
import { getAdminArchiveValidator } from "./getAdminArchive.val.ts";

export const getAdminArchiveSetup = () =>
	coreApp.acts.setAct({
		schema: "incident_report",
		actName: "getAdminArchive",
		preAct: [setTokens, setUser, grantAccess({ levels: ["Manager"] })],
		fn: getAdminArchiveFn,
		validator: getAdminArchiveValidator(),
	});
