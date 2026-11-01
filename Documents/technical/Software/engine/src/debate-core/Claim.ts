import type { PatchWithRequiredId } from "./typeUtils.ts";
import type { CreateWithOptionalId } from "./typeUtils.ts";

export interface Claim {
	id: ClaimId
	content: ClaimContent
	reversible?: boolean
	reversedContent?: ClaimContent

	/** Optional starting confidence, used only while this claim has no child claims. */
	defaultConfidence?: number

	/** Optional starting relevance, used only while this claim has no child claims. */
	defaultRelevance?: number
}

/** One markdown text, or alternative markdown texts in any order that renderers choose between by available space. */
export type ClaimContent = string | readonly string[];

export type ClaimCreate = CreateWithOptionalId<Claim>;
export type ClaimPatch = PatchWithRequiredId<Claim>;

export type ClaimId = string & { readonly __brand: "ClaimId" };
