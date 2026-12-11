import { z } from "zod";
import { claimIdSchema } from "./Claim.ts";
import { idSchema } from "./typeUtils.ts";

export const connectorIdSchema = idSchema.brand<"ConnectorId">();
export const confidenceConnectorIdSchema = connectorIdSchema.brand<"ConfidenceConnectorId">();
export const relevanceConnectorIdSchema = connectorIdSchema.brand<"RelevanceConnectorId">();
export const targetRelationSchema = z.enum(["proTarget", "conTarget"]);

export const confidenceConnectorSchema = z.strictObject({
	id: confidenceConnectorIdSchema,
	type: z.literal("confidence"),
	source: claimIdSchema,
	targetClaimId: claimIdSchema,
	targetRelationship: targetRelationSchema,
});
export const relevanceConnectorSchema = z.strictObject({
	id: relevanceConnectorIdSchema,
	type: z.literal("relevance"),
	source: claimIdSchema,
	targetConfidenceConnectorId: confidenceConnectorIdSchema,
	targetRelationship: targetRelationSchema,
});
export const connectorSchema = z.discriminatedUnion("type", [
	confidenceConnectorSchema,
	relevanceConnectorSchema,
]);

export const confidenceConnectorCreateSchema = confidenceConnectorSchema.extend({
	id: confidenceConnectorIdSchema.optional(),
});
export const relevanceConnectorCreateSchema = relevanceConnectorSchema.extend({
	id: relevanceConnectorIdSchema.optional(),
});
export const confidenceConnectorPatchSchema = confidenceConnectorSchema.omit({ type: true }).partial().extend({
	id: confidenceConnectorIdSchema,
	type: z.never().optional(),
	targetConfidenceConnectorId: z.never().optional(),
});
export const relevanceConnectorPatchSchema = relevanceConnectorSchema.omit({ type: true }).partial().extend({
	id: relevanceConnectorIdSchema,
	type: z.never().optional(),
	targetClaimId: z.never().optional(),
});

export type ConnectorId = z.infer<typeof connectorIdSchema>;
export type ConfidenceConnectorId = z.infer<typeof confidenceConnectorIdSchema>;
export type RelevanceConnectorId = z.infer<typeof relevanceConnectorIdSchema>;
export type TargetRelation = z.infer<typeof targetRelationSchema>;
export type ConfidenceConnector = z.infer<typeof confidenceConnectorSchema>;
export type RelevanceConnector = z.infer<typeof relevanceConnectorSchema>;
export type Connector = z.infer<typeof connectorSchema>;
export type ConfidenceConnectorCreate = z.infer<typeof confidenceConnectorCreateSchema>;
export type RelevanceConnectorCreate = z.infer<typeof relevanceConnectorCreateSchema>;
export type ConnectorCreate = ConfidenceConnectorCreate | RelevanceConnectorCreate;
export type ConfidenceConnectorPatch = z.infer<typeof confidenceConnectorPatchSchema>;
export type RelevanceConnectorPatch = z.infer<typeof relevanceConnectorPatchSchema>;
