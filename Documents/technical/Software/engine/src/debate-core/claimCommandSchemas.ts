import { z } from "zod";
import { claimCreateSchema, claimIdSchema, claimPatchSchema } from "./Claim.ts";
import { confidenceConnectorCreateSchema, relevanceConnectorCreateSchema } from "./Connector.ts";

export const addConfidenceClaimCommandSchema = z.strictObject({
	type: z.literal("confidence/claim/add"),
	claim: claimCreateSchema,
	connector: confidenceConnectorCreateSchema.omit({ source: true }),
});
export const addRelevanceClaimCommandSchema = z.strictObject({
	type: z.literal("relevance/claim/add"),
	claim: claimCreateSchema,
	connector: relevanceConnectorCreateSchema.omit({ source: true }),
});
export const updateClaimCommandSchema = z.strictObject({
	type: z.literal("claim/update"),
	patch: claimPatchSchema,
});
export const deleteClaimCommandSchema = z.strictObject({
	type: z.literal("claim/delete"),
	claimId: claimIdSchema,
});
