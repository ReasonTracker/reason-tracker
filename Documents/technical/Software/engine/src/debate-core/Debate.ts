import { z } from "zod";
import { claimIdSchema, claimSchema } from "./Claim.ts";
import { connectorIdSchema, connectorSchema } from "./Connector.ts";
import { idSchema } from "./typeUtils.ts";
import type { PatchWithRequiredId } from "./typeUtils.ts";

export const debateIdSchema = idSchema.brand<"DebateId">();
export const debateBaseSchema = z.strictObject({
	id: debateIdSchema,
	description: z.string(),
	name: z.string(),
	mainClaimId: claimIdSchema,
});
export const debateDetailsSchema = z.strictObject({
	claims: z.record(claimIdSchema, claimSchema),
	connectors: z.record(connectorIdSchema, connectorSchema),
});
export const debateCoreSchema = debateBaseSchema.extend(debateDetailsSchema.shape);

export type DebateId = z.infer<typeof debateIdSchema>;
export type DebateBase = z.infer<typeof debateBaseSchema>;
export type DebateDetails = z.infer<typeof debateDetailsSchema>;
export type DebateCore = z.infer<typeof debateCoreSchema>;
export type DebatePatch = PatchWithRequiredId<DebateCore>;
