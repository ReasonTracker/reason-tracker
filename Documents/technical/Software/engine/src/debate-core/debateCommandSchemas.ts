import { z } from "zod";
import { claimCreateSchema } from "./Claim.ts";
import { debateBaseSchema, debateIdSchema } from "./Debate.ts";

export const debateMetadataPatchSchema = debateBaseSchema.pick({
	id: true,
	name: true,
	description: true,
}).partial().extend({ id: debateIdSchema });

export const createDebateCommandSchema = z.strictObject({
	type: z.literal("debate/create"),
	debate: debateBaseSchema.omit({ mainClaimId: true }),
	mainClaim: claimCreateSchema,
});
export const updateDebateCommandSchema = z.strictObject({
	type: z.literal("debate/update"),
	patch: debateMetadataPatchSchema,
});
