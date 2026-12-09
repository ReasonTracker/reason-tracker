import type { PresentationClaimOccurrenceId } from "../animationContracts.ts";

/**
 * Debug record of column packing, filled by `buildDebateFrame` only when a caller
 * passes a collector. All coordinates are absolute scene coordinates.
 */
export type PackingTrace = {
	columns: PackingTraceColumn[]
};

/** One parent claim's child column, packed top to bottom. */
export type PackingTraceColumn = {
	/** Left edge of the child claims in the column. */
	columnLeftX: number
	items: PackingTraceItem[]
	parentCenterY: number
	parentClaimOccurrenceId: PresentationClaimOccurrenceId
};

export type PackingTraceItem = {
	/**
	 * Contact that set `minimumDistanceFromPrevious`, or absent when nothing in the
	 * previous item's subtree overlaps this item's subtree horizontally.
	 */
	binding?: {
		lower: PackingTraceSlice
		upper: PackingTraceSlice
		/** Horizontal position where the two slices are closest. */
		x: number
	}
	claimOccurrenceId: PresentationClaimOccurrenceId
	connectorType: "confidence" | "relevance"
	/** Required center-to-center distance from the previous item, including the lane gap. */
	minimumDistanceFromPrevious: number
	/** Lane gap included in `minimumDistanceFromPrevious`. */
	laneGap: number
	packedCenterY: number
	preferredCenterY: number
};

/** A trapezoid of reserved space with linearly changing top and bottom edges. */
export type PackingTraceSlice = {
	bottomAtLeft: number
	bottomAtRight: number
	left: number
	right: number
	source: PackingTraceSliceSource
	topAtLeft: number
	topAtRight: number
};

export type PackingTraceSliceSource = {
	/** Claim whose box, delivery aggregator, or outgoing connector reserved the slice. */
	claimOccurrenceId: PresentationClaimOccurrenceId
	part: "aggregator" | "claim" | "connector"
};
