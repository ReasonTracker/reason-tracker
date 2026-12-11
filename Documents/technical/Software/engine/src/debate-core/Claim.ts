import { z } from "zod";
import { idSchema } from "./typeUtils.ts";

export const claimIdSchema = idSchema.transform((id) => id as string & { readonly __brand: "ClaimId" });
export const claimContentSchema = z.union([z.string(), z.array(z.string()).readonly()]);

export const claimSchema = z.strictObject({
	id: claimIdSchema,
	content: claimContentSchema,
	reversible: z.boolean().optional(),
	reversedContent: claimContentSchema.optional(),
	defaultConfidence: z.number().optional(),
	defaultRelevance: z.number().optional(),
});

export const claimCreateSchema = claimSchema.extend({ id: claimIdSchema.optional() });
export const claimPatchSchema = claimSchema.partial().extend({
	id: claimIdSchema,
	reversible: claimSchema.shape.reversible.unwrap().nullish(),
	reversedContent: claimSchema.shape.reversedContent.unwrap().nullish(),
	defaultConfidence: claimSchema.shape.defaultConfidence.unwrap().nullish(),
	defaultRelevance: claimSchema.shape.defaultRelevance.unwrap().nullish(),
});

export type ClaimId = z.infer<typeof claimIdSchema>;
export type ClaimContent = z.infer<typeof claimContentSchema>;
export type Claim = z.infer<typeof claimSchema>;
export type ClaimCreate = z.infer<typeof claimCreateSchema>;
export type ClaimPatch = z.infer<typeof claimPatchSchema>;
