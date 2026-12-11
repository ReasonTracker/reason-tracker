import { z } from "zod";
import {
	confidenceConnectorCreateSchema,
	confidenceConnectorIdSchema,
	confidenceConnectorPatchSchema,
	relevanceConnectorCreateSchema,
	relevanceConnectorIdSchema,
	relevanceConnectorPatchSchema,
} from "./Connector.ts";

export const connectClaimWithConfidenceCommandSchema = z.strictObject({
	type: z.literal("confidence/connect"),
	connector: confidenceConnectorCreateSchema,
});
export const connectClaimWithRelevanceCommandSchema = z.strictObject({
	type: z.literal("relevance/connect"),
	connector: relevanceConnectorCreateSchema,
});
export const disconnectConfidenceCommandSchema = z.strictObject({
	type: z.literal("confidence/disconnect"),
	confidenceConnectorId: confidenceConnectorIdSchema,
});
export const disconnectRelevanceCommandSchema = z.strictObject({
	type: z.literal("relevance/disconnect"),
	relevanceConnectorId: relevanceConnectorIdSchema,
});
export const updateConnectorCommandSchema = z.strictObject({
	type: z.literal("connector/update"),
	patch: z.union([confidenceConnectorPatchSchema, relevanceConnectorPatchSchema]),
});
