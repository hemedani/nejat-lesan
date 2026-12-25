export type ReviewUploadKind = "image" | "video" | "doc" | "geo" | "json";

export function uploadKindFor(
	file: { name?: string; type?: string },
): "image" | "video" | "doc" | "geo" | "json" {
	const type = (file.type ?? "").toLowerCase();
	const name = (file.name ?? "").toLowerCase();
	const extension = name.includes(".")
		? name.slice(name.lastIndexOf(".") + 1)
		: "";
	if (type.startsWith("image/")) return "image";
	if (type.startsWith("video/")) return "video";
	if (type === "application/json" || type.endsWith("+json")) return "geo";
	if (extension === "geojson" || extension === "json") return "geo";
	return "doc";
}
