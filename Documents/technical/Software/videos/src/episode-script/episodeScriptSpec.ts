import { z } from "zod";
import type { Claim, ClaimContent } from "@reasontracker/engine/debate-core/Claim.ts";

const authorKeySchema = z.string()
	.regex(/^[A-Za-z][A-Za-z0-9_-]*$/, "Use letters, numbers, underscores, or hyphens, starting with a letter.");
const nonEmptyStringSchema = z.string().trim().min(1);
// Claim text alternatives may arrive in any order; renderers sort them by visible length.
const claimContentSchema = z.union([nonEmptyStringSchema, z.array(nonEmptyStringSchema).min(1)]);
const secondsSchema = z.number().finite();
const numericDurationSchema = secondsSchema.nonnegative();
const durationSchema = z.union([numericDurationSchema, z.literal("text")]);
const anchorSchema = z.enum(["canvas", "camera"]);

const objectLayoutShape = {
	height: z.number().finite().positive(),
	originX: z.number().finite().optional(),
	originY: z.number().finite().optional(),
	rotation: z.number().finite().default(0),
	scale: z.number().finite().positive().default(1),
	width: z.number().finite().positive(),
	x: z.number().finite(),
	y: z.number().finite(),
};
const objectLayoutSchema = z.object(objectLayoutShape).strict();
const objectLayoutUpdateSchema = objectLayoutSchema.partial().refine(
	(layout) => Object.keys(layout).length > 0,
	"Provide at least one layout change.",
);
const mediaLayoutSchema = z.object({
	height: z.number().finite().positive().optional(),
	originX: z.number().finite().optional(),
	originY: z.number().finite().optional(),
	rotation: z.number().finite().default(0),
	scale: z.number().finite().positive().default(1),
	width: z.number().finite().positive().optional(),
	x: z.number().finite(),
	y: z.number().finite(),
}).strict().superRefine((layout, context) => {
	if (layout.width === undefined && layout.height === undefined) {
		context.addIssue({
			code: "custom",
			message: "Provide exactly one media dimension: layout.width or layout.height.",
		});
	}
	if (layout.width !== undefined && layout.height !== undefined) {
		context.addIssue({
			code: "custom",
			message: "Provide only one media dimension: layout.width or layout.height, not both.",
		});
	}
});
const mediaLayoutUpdateSchema = z.object({
	height: z.number().finite().positive().optional(),
	originX: z.number().finite().optional(),
	originY: z.number().finite().optional(),
	rotation: z.number().finite().optional(),
	scale: z.number().finite().positive().optional(),
	width: z.number().finite().positive().optional(),
	x: z.number().finite().optional(),
	y: z.number().finite().optional(),
}).strict().superRefine((layout, context) => {
	if (Object.keys(layout).length === 0) {
		context.addIssue({ code: "custom", message: "Provide at least one media layout change." });
	}
	if (layout.width !== undefined && layout.height !== undefined) {
		context.addIssue({
			code: "custom",
			message: "Provide only one media dimension: layout.width or layout.height, not both.",
		});
	}
});
const graphLayoutSchema = z.object({
	x: z.number().finite(),
	y: z.number().finite(),
}).strict();
const cameraLayoutSchema = z.object({
	height: z.number().finite().positive(),
	width: z.number().finite().positive(),
	x: z.number().finite(),
	y: z.number().finite(),
}).strict();

export const claimSideSchema = z.enum(["pro", "con"])
	.transform((side) => side === "pro" ? "pro-main" as const : "con-main" as const);

const actionTimingShape = {
	blocking: z.boolean().optional(),
	duration: numericDurationSchema.optional(),
	label: nonEmptyStringSchema.optional(),
	offsetSeconds: secondsSchema.optional(),
};

const textActionTimingShape = {
	...actionTimingShape,
	duration: durationSchema.optional(),
};

const cssStyleValueSchema = z.union([z.string(), z.number().finite()]);
const cssStyleSchema = z.record(z.string(), cssStyleValueSchema).refine(
	(style) => ![
		"bottom",
		"height",
		"left",
		"right",
		"rotate",
		"rotation",
		"scale",
		"top",
		"transformOrigin",
		"width",
	].some((property) => property in style),
	"Use numeric layout fields for object position, size, scale, rotation, and transform origin.",
);
const mediaSourceSchema = z.string().refine(
	(source) => source.startsWith("media/")
		&& source.length > "media/".length
		&& !source.split("/").includes(".."),
	"Use a media path relative to the episode JSON file, such as media/example.png.",
);

const objectAddShape = {
	...actionTimingShape,
	anchor: anchorSchema.default("canvas"),
	duration: z.literal(0).optional(),
	key: authorKeySchema,
	layout: objectLayoutSchema,
	style: cssStyleSchema.optional(),
};

const objectUpdateShape = {
	...actionTimingShape,
	key: authorKeySchema,
	layout: objectLayoutUpdateSchema.optional(),
	style: cssStyleSchema.optional(),
};

const objectAddBaseSchema = z.object(objectAddShape).strict();
const objectUpdateBaseSchema = z.object(objectUpdateShape).strict();

const confidenceTargetSchema = authorKeySchema;
const relevanceTargetSchema = z.object({
	relevanceOf: authorKeySchema,
}).strict();
const claimTargetSchema = z.union([
	confidenceTargetSchema,
	relevanceTargetSchema,
]);

const graphClaimPresentationShape = {
	showScore: z.boolean().optional(),
	textReveal: z.boolean().optional(),
};

const screenFillGraphTimingSchema = z.object({
	firstFill: numericDurationSchema,
	reorient: numericDurationSchema,
	sprout: numericDurationSchema,
	wave: numericDurationSchema,
}).strict();
const screenFillClaimPresentationSchema = z.object({
	mode: z.literal("screen-fill"),
	timing: z.object({
		graph: screenFillGraphTimingSchema,
		hold: numericDurationSchema,
		reveal: durationSchema,
		settle: numericDurationSchema.positive(),
	}).strict(),
}).strict();
const graphClaimPresentationSchema = z.discriminatedUnion("mode", [
	z.object({ mode: z.literal("graph") }).strict(),
	screenFillClaimPresentationSchema,
]);

const episodeClaimShape = {
	defaultConfidence: z.number().finite().optional(),
	defaultRelevance: z.number().finite().optional(),
	key: authorKeySchema,
	reversible: z.boolean().optional(),
	reversedContent: claimContentSchema.optional(),
	text: claimContentSchema,
};

const scoreboardLayoutSchema = z.object({
	anchor: anchorSchema.default("camera"),
	height: z.number().finite().positive(),
	numberWidth: z.number().finite().positive(),
	thermometerWidth: z.number().finite().positive(),
	x: z.number().finite(),
	y: z.number().finite(),
}).strict();

const newGraphClaimSchema = z.object({
	...episodeClaimShape,
	side: claimSideSchema,
	target: claimTargetSchema,
	...graphClaimPresentationShape,
}).strict();

const graphClaimStateSchema = z.object({
	defaultConfidence: z.number().finite().optional(),
	defaultRelevance: z.number().finite().optional(),
	key: authorKeySchema,
	reversible: z.boolean().optional(),
	reversedContent: claimContentSchema.optional(),
	side: claimSideSchema.optional(),
	target: claimTargetSchema.optional(),
	text: claimContentSchema.optional(),
	...graphClaimPresentationShape,
}).strict();

const graphCreateActionSchema = z.object({
	...textActionTimingShape,
	anchor: anchorSchema.default("canvas"),
	claims: z.array(newGraphClaimSchema).optional(),
	hideScores: z.boolean().optional(),
	key: authorKeySchema,
	layout: graphLayoutSchema,
	mainClaim: z.object({
		...episodeClaimShape,
		...graphClaimPresentationShape,
	}).strict(),
	type: z.literal("graph.create"),
}).strict();

const graphAddClaimActionSchema = z.object({
	...textActionTimingShape,
	...episodeClaimShape,
	graph: authorKeySchema,
	presentation: graphClaimPresentationSchema.optional(),
	side: claimSideSchema,
	target: claimTargetSchema,
	...graphClaimPresentationShape,
	type: z.literal("graph.addClaim"),
}).strict().superRefine((action, context) => {
	if (action.presentation?.mode !== "screen-fill") {
		return;
	}
	if (action.duration !== undefined) {
		context.addIssue({
			code: "custom",
			message: "A screen-fill claim uses presentation.timing instead of duration.",
			path: ["duration"],
		});
	}
	if (!action.textReveal && action.presentation.timing.reveal !== 0) {
		context.addIssue({
			code: "custom",
			message: "A screen-fill claim without textReveal must use reveal: 0.",
			path: ["presentation", "timing", "reveal"],
		});
	}
	if (action.textReveal && action.presentation.timing.reveal === 0) {
		context.addIssue({
			code: "custom",
			message: "A screen-fill claim with textReveal requires a positive or text reveal duration.",
			path: ["presentation", "timing", "reveal"],
		});
	}
});

const graphSetActionSchema = z.object({
	...textActionTimingShape,
	claims: z.array(graphClaimStateSchema).min(1),
	graph: authorKeySchema,
	type: z.literal("graph.set"),
}).strict();

const graphPatchActionSchema = z.object({
	...textActionTimingShape,
	claims: z.array(graphClaimStateSchema),
	graph: authorKeySchema,
	removeConnectionsFrom: z.array(authorKeySchema),
	type: z.literal("graph.patch"),
}).strict();

const scoreboardCreateActionSchema = z.object({
	...actionTimingShape,
	duration: z.literal(0).optional(),
	graph: authorKeySchema,
	layout: scoreboardLayoutSchema,
	type: z.literal("scoreboard.create"),
}).strict();

const cameraTargetTimingShape = {
	offsetSeconds: secondsSchema.default(0),
};

const cameraObjectsTargetSchema = z.object({
	...cameraTargetTimingShape,
	objects: z.array(nonEmptyStringSchema).min(1),
	"x%": z.number().finite().optional(),
	"y%": z.number().finite().optional(),
	"zoom%": z.number().finite().positive().optional(),
}).strict();
const cameraLayoutTargetSchema = z.object({
	...cameraTargetTimingShape,
	layout: cameraLayoutSchema,
}).strict();
const cameraTargetSchema = z.union([cameraObjectsTargetSchema, cameraLayoutTargetSchema]);

const cameraMoveActionSchema = z.object({
	...actionTimingShape,
	target: cameraTargetSchema,
	type: z.literal("camera.move"),
}).strict();

const cameraCutActionSchema = z.object({
	...actionTimingShape,
	target: cameraTargetSchema,
	type: z.literal("camera.cut"),
}).strict();

const mediaAddActionSchema = z.object({
	...objectAddShape,
	layout: mediaLayoutSchema,
	source: mediaSourceSchema,
	type: z.literal("media.add"),
}).strict();

const mediaUpdateActionSchema = z.object({
	...objectUpdateShape,
	layout: mediaLayoutUpdateSchema.optional(),
	source: mediaSourceSchema.optional(),
	type: z.literal("media.update"),
}).strict().refine(
	(action) => action.source !== undefined || action.layout !== undefined || Object.keys(action.style ?? {}).length > 0,
	"Provide a source, layout change, or at least one style change.",
);

const balanceAddActionSchema = z.object({
	...objectAddShape,
	scorePercent: z.number().finite().min(-100).max(100),
	type: z.literal("balance.add"),
}).strict();

const balanceUpdateActionSchema = z.object({
	...objectUpdateShape,
	scorePercent: z.number().finite().min(-100).max(100).optional(),
	type: z.literal("balance.update"),
}).strict().refine(
	(action) => action.scorePercent !== undefined || action.layout !== undefined || Object.keys(action.style ?? {}).length > 0,
	"Provide a scorePercent, layout change, or at least one style change.",
);

const captionsShowActionSchema = z.object({
	...textActionTimingShape,
	anchor: anchorSchema.default("camera"),
	position: z.literal("center").optional(),
	text: nonEmptyStringSchema,
	type: z.literal("captions.show"),
}).strict();

const waitActionSchema = z.object({
	...actionTimingShape,
	duration: numericDurationSchema.positive().optional(),
	type: z.literal("wait"),
}).strict();

export const episodeActionSchema = z.discriminatedUnion("type", [
	graphCreateActionSchema,
	graphAddClaimActionSchema,
	graphSetActionSchema,
	graphPatchActionSchema,
	scoreboardCreateActionSchema,
	cameraMoveActionSchema,
	cameraCutActionSchema,
	mediaAddActionSchema,
	mediaUpdateActionSchema,
	balanceAddActionSchema,
	balanceUpdateActionSchema,
	captionsShowActionSchema,
	waitActionSchema,
]);

const operationTimingDefaultsShape = {
	blocking: z.boolean().optional(),
	offsetSeconds: secondsSchema.optional(),
};

const numericTimingDefaultsSchema = z.object({
	...operationTimingDefaultsShape,
	duration: numericDurationSchema.optional(),
}).strict();
const textTimingDefaultsSchema = z.object({
	...operationTimingDefaultsShape,
	duration: durationSchema.optional(),
}).strict();
const graphAddClaimDefaultsSchema = textTimingDefaultsSchema.extend({
	presentation: graphClaimPresentationSchema.optional(),
}).strict();

const defaultsSchema = z.object({
	"balance.add": numericTimingDefaultsSchema.optional(),
	"balance.update": numericTimingDefaultsSchema.optional(),
	"camera.cut": z.object(operationTimingDefaultsShape).strict().optional(),
	"camera.move": numericTimingDefaultsSchema.optional(),
	"captions.show": textTimingDefaultsSchema.optional(),
	"graph.addClaim": graphAddClaimDefaultsSchema.optional(),
	"graph.create": textTimingDefaultsSchema.optional(),
	"graph.patch": textTimingDefaultsSchema.optional(),
	"graph.set": textTimingDefaultsSchema.optional(),
	"media.add": z.object(operationTimingDefaultsShape).strict().optional(),
	"media.update": numericTimingDefaultsSchema.optional(),
	"scoreboard.create": z.object(operationTimingDefaultsShape).strict().optional(),
	"wait": z.object({
		...operationTimingDefaultsShape,
		duration: numericDurationSchema.positive().optional(),
	}).strict().optional(),
}).strict();

const defaultsUpdateActionSchema = z.object({
	defaults: defaultsSchema.refine(
		(defaults) => Object.keys(defaults).length > 0,
		"Provide at least one defaults entry.",
	),
	type: z.literal("defaults.update"),
}).strict();

export const episodeScriptSpecSchema = z.object({
	schemaVersion: z.literal(4),
	script: z.array(z.discriminatedUnion("type", [
		...episodeActionSchema.options,
		defaultsUpdateActionSchema,
	])).min(1),
	settings: z.object({
		composition: z.object({
			fps: z.number().int().positive(),
			height: z.number().int().positive(),
			id: nonEmptyStringSchema,
			width: z.number().int().positive(),
		}).strict(),
	}).strict(),
}).strict();

export type ClaimSide = z.infer<typeof claimSideSchema>;
export type Anchor = z.infer<typeof anchorSchema>;
export type Duration = z.infer<typeof durationSchema>;
export type EpisodeClaim = Omit<Claim, "content" | "id"> & {
	key: string
	text: ClaimContent
};
export type EpisodeDefaults = z.infer<typeof defaultsSchema>;
export type EpisodeAction = z.infer<typeof episodeScriptSpecSchema>["script"][number];
export type EpisodeOperation = Exclude<EpisodeAction, { type: "defaults.update" }>;
export type GraphAddClaimPresentation = z.infer<typeof graphClaimPresentationSchema>;
export type EpisodeScriptSpecInput = z.input<typeof episodeScriptSpecSchema>;
export type EpisodeScriptSpec = z.infer<typeof episodeScriptSpecSchema>;
export type GraphAddClaimAction = z.infer<typeof graphAddClaimActionSchema>;
export type GraphClaimState = z.infer<typeof graphClaimStateSchema>;
export type GraphCreateAction = z.infer<typeof graphCreateActionSchema>;
export type GraphPatchAction = z.infer<typeof graphPatchActionSchema>;
export type GraphSetAction = z.infer<typeof graphSetActionSchema>;
export type CssStyle = z.infer<typeof cssStyleSchema>;
export type GraphLayout = z.infer<typeof graphLayoutSchema>;
export type MediaLayout = z.infer<typeof mediaLayoutSchema>;
export type MediaLayoutUpdate = z.infer<typeof mediaLayoutUpdateSchema>;
export type ObjectLayout = z.infer<typeof objectLayoutSchema>;
export type ObjectAdd = z.infer<typeof objectAddBaseSchema>;
export type ObjectUpdate = z.infer<typeof objectUpdateBaseSchema>;
export type ScoreboardLayout = z.infer<typeof scoreboardLayoutSchema>;
