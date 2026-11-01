import type { ClaimContent } from "@reasontracker/engine/debate-core/Claim.ts";

/** Non-whitespace characters displayed per minute when using text-based duration. */
export const TEXT_CHARACTERS_PER_MINUTE = 1000;

/** Claim text alternatives use their longest entry so short variants never shorten narration timing. */
export function calculateTextDurationSeconds(text: ClaimContent): number {
    return countDurationCharacters(text) / TEXT_CHARACTERS_PER_MINUTE * 60;
}

function countDurationCharacters(text: ClaimContent): number {
    return typeof text === "string"
        ? [...text].filter((character) => !/\s/.test(character)).length
        : Math.max(0, ...text.map(countDurationCharacters));
}