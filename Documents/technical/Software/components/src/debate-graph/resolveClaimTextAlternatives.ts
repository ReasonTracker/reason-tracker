import type { ClaimContent } from "@reasontracker/engine/debate-core/Claim.ts";

/** Smallest on-screen font size, in screen pixels, at which a claim text counts as readable. */
const MIN_READABLE_TEXT_PX = 14;
/** Average glyph width as a fraction of the font size. */
const AVERAGE_GLYPH_WIDTH_EM = 0.55;
/** Extra area reserved for word-wrap waste so estimated text fits inside the text area. */
const TEXT_FILL_SAFETY = 1.6;

const GRAPHEME_SEGMENTER = new Intl.Segmenter(undefined, { granularity: "grapheme" });
// Episode planning measures every claim on every frame, so measurements are cached per text.
const TEXT_MEASUREMENTS = new Map<string, TextMeasurement>();

type TextMeasurement = {
	longestWordLength: number
	visibleLength: number
};

export type ClaimTextAlternative = {
	fontSize: number
	/** Smallest screen scale at which this alternative is readable; the shortest alternative is always eligible. */
	minScreenScale: number
	text: string
};

/**
 * Sorts claim text alternatives shortest first and sizes each one for the claim card text area.
 * The longest alternative keeps `baseFontSize`; shorter alternatives grow to fill the text area.
 */
export function resolveClaimTextAlternatives(args: {
	baseFontSize: number
	content: ClaimContent
	lineHeight: number
	textAreaHeight: number
	textAreaWidth: number
}): ClaimTextAlternative[] {
	const texts = typeof args.content === "string" ? [args.content] : args.content;
	const entries = texts
		.map((text) => ({ ...measureText(text), text }))
		.sort((left, right) => left.visibleLength - right.visibleLength);
	// The running max keeps thresholds ordered when a longer alternative fills to a larger font.
	let minScreenScale = 0;
	return entries.map((entry, index) => {
		const fontSize = index === entries.length - 1
			? args.baseFontSize
			: calculateFillFontSize(entry, args);
		minScreenScale = index === 0 ? 0 : Math.max(minScreenScale, MIN_READABLE_TEXT_PX / fontSize);
		return { fontSize, minScreenScale, text: entry.text };
	});
}

/** Index of the longest alternative that is readable at `screenScale`. */
export function resolveClaimTextLevel(
	alternatives: readonly ClaimTextAlternative[],
	screenScale: number,
): number {
	let level = 0;
	for (let index = 1; index < alternatives.length; index += 1) {
		if (screenScale >= alternatives[index]!.minScreenScale) {
			level = index;
		}
	}
	return level;
}

function measureText(text: string): TextMeasurement {
	const cached = TEXT_MEASUREMENTS.get(text);
	if (cached) {
		return cached;
	}
	const plainText = toPlainText(text);
	const measurement = {
		longestWordLength: Math.max(1, ...plainText.split(" ").map(countGraphemes)),
		visibleLength: Math.max(1, countGraphemes(plainText)),
	};
	TEXT_MEASUREMENTS.set(text, measurement);
	return measurement;
}

function calculateFillFontSize(
	entry: TextMeasurement,
	args: { baseFontSize: number; lineHeight: number; textAreaHeight: number; textAreaWidth: number },
): number {
	const areaFontSize = Math.sqrt(
		(args.textAreaWidth * args.textAreaHeight)
		/ (entry.visibleLength * AVERAGE_GLYPH_WIDTH_EM * args.lineHeight * TEXT_FILL_SAFETY),
	);
	const singleLineFontSize = args.textAreaHeight / args.lineHeight;
	const longestWordFontSize = args.textAreaWidth / (entry.longestWordLength * AVERAGE_GLYPH_WIDTH_EM);
	return Math.max(
		args.baseFontSize,
		Math.min(areaFontSize, singleLineFontSize, longestWordFontSize),
	);
}

function toPlainText(markdown: string): string {
	return markdown
		.replace(/<[^>]*>/g, " ")
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/[*_`#>~]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

function countGraphemes(text: string): number {
	let count = 0;
	for (const _segment of GRAPHEME_SEGMENTER.segment(text)) {
		count += 1;
	}
	return count;
}
