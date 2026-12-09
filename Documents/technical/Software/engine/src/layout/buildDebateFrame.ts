import type { DebateCore } from "../debate-core/Debate.ts";
import type {
	PresentationClaimOccurrence,
	PresentationClaimOccurrenceId,
	PresentationConfidenceConnectorOccurrence,
	PresentationConnectorOccurrenceId,
	PresentationRelevanceConnectorOccurrence,
} from "./buildPresentationGraphFromDebateCore.ts";
import type {
	ConfidenceConnectionFrameState,
	DebateFrame,
	PlannerOptions,
	RelevanceConnectionFrameState,
} from "../animationContracts.ts";
import type { Point } from "../geometry/Point.ts";
import { calculateConnectorCorridor } from "../geometry/calculateConnectorCorridor.ts";
import { fitPathGeometryCorners } from "../geometry/path-geometry/buildPathGeometry.ts";
import {
	crossProduct,
	dotProduct,
	leftNormal,
	normalizePoint,
	rightNormal,
} from "../geometry/path-geometry/pathGeometryMath.ts";
import type { ResolvedPresentationMath } from "./resolvePresentationMath.ts";
import type { PackingTrace, PackingTraceSlice, PackingTraceSliceSource } from "./PackingTrace.ts";

/** Smallest rendered width or length treated as nonzero by contour packing. */
const CONTOUR_GEOMETRY_EPSILON = 1e-6;
/** Longest fillet arc length approximated by one contour chord. */
const CONTOUR_ARC_SAMPLE_LENGTH_PX = 12;
/**
 * Steepest angle, measured from horizontal, of the aggregator's slanted sides. When the
 * incoming relevance connectors are too narrow to span the height change at this angle,
 * the sides lengthen beyond the connector width instead. A steeper angle allows a
 * narrower trapezoid.
 */
const MAX_AGGREGATOR_SIDE_ANGLE_RADIANS = Math.PI / 4;

/** A horizontal slice of rendered geometry, with linearly changing vertical bounds. */
type ClaimContourSlice = {
	bottomAtLeft: number
	bottomAtRight: number
	left: number
	right: number
	/** Owner of the reserved space; read only by the packing trace. */
	source?: PackingTraceSliceSource
	topAtLeft: number
	topAtRight: number
};

/** A contour slice paired with the column-local center offset of the item that owns it. */
type OffsetContourSlice = ClaimContourSlice & { yOffset: number };

/** Rendered geometry in a claim subtree, relative to its root claim. */
type ClaimContour = ClaimContourSlice[];

/** One claim placed in a parent's child column, relative to the parent claim center. */
type ColumnPlacement = {
	center: number
	claimOccurrenceId: PresentationClaimOccurrenceId
	connectorType: "confidence" | "relevance"
	targetSideOffset: number
};

export function buildDebateFrame(args: {
	debateCore: DebateCore
	options: PlannerOptions
	origin?: Point
	/** Debug collector; when present, each packed column is appended in layout order. */
	packingTrace?: PackingTrace
	resolvedMath: ResolvedPresentationMath
	visualScales?: Partial<Record<PresentationClaimOccurrenceId, number>>
}): DebateFrame {
	const frame: DebateFrame = {
		claims: {},
		confidenceConnections: {},
		relevanceConnections: {},
	};
	const measuredContours = new Map<PresentationClaimOccurrenceId, ClaimContour>();
	const resolvedColumns = new Map<PresentationClaimOccurrenceId, ColumnPlacement[]>();
	/** Column-local packing details, converted to scene coordinates once the column is laid out. */
	const columnTraceItems = new Map<PresentationClaimOccurrenceId, Array<{
		binding?: { lower: OffsetContourSlice; upper: OffsetContourSlice; x: number }
		claimOccurrenceId: PresentationClaimOccurrenceId
		connectorType: "confidence" | "relevance"
		laneGap: number
		minimumDistanceFromPrevious: number
		packedCenter: number
		preferredCenter: number
	}>>();

	const resolveClaimLaneGap = (
		firstClaimOccurrenceId: PresentationClaimOccurrenceId,
		secondClaimOccurrenceId: PresentationClaimOccurrenceId,
	): number => (
		args.options.claimLaneAxisGap * (
			(resolveSourcesScale(args.resolvedMath, firstClaimOccurrenceId)
				+ resolveSourcesScale(args.resolvedMath, secondClaimOccurrenceId)) / 2
		)
	);

	const resolveClaimHalfHeight = (claimOccurrenceId: PresentationClaimOccurrenceId): number => (
		(args.options.claimHeight * resolveVisualScale(args, claimOccurrenceId)) / 2
	);

	const resolveAggregatorWidth = (claimOccurrenceId: PresentationClaimOccurrenceId): number => {
		const claimOccurrence = getClaimOccurrence(args.resolvedMath, claimOccurrenceId);
		return resolveDeliveryAggregatorWidth({
			childEdgeHeight: args.options.claimHeight
				* resolveSourcesScale(args.resolvedMath, claimOccurrenceId),
			claimEdgeHeight: args.options.claimHeight
				* resolveVisualScale(args, claimOccurrenceId),
			relevanceWidth: args.options.claimHeight
				* resolveAggregatorRelevanceSpan(args.resolvedMath, claimOccurrence),
		});
	};

	const resolveChildColumnOffset = (claimOccurrenceId: PresentationClaimOccurrenceId): number => {
		const claimOccurrence = getClaimOccurrence(args.resolvedMath, claimOccurrenceId);
		const childOccurrences = [
			...getOrderedConfidenceOccurrences(args.resolvedMath, claimOccurrence),
			...getOrderedRelevanceOccurrences(args.resolvedMath, claimOccurrence),
		];
		const childScale = childOccurrences.length > 0
			? Math.max(...childOccurrences.map((occurrence) =>
				resolveVisualScale(args, occurrence.sourceClaimOccurrenceId)))
			: resolveSourcesScale(args.resolvedMath, claimOccurrenceId);
		const connectorCorridor = calculateConnectorCorridor({
			bendRun: args.options.claimHeight * childScale,
			straightShare: args.options.connectorStraightShare,
		});
		return (args.options.claimWidth * resolveVisualScale(args, claimOccurrenceId))
			+ connectorCorridor.width
			+ resolveAggregatorWidth(claimOccurrenceId);
	};

	/**
	 * Places a claim's confidence children at their delivery ports, then stacks the
	 * relevance claims that modify this claim's own delivery below them, starting
	 * under the claim's delivery aggregator.
	 */
	const resolveColumn = (claimOccurrenceId: PresentationClaimOccurrenceId): ColumnPlacement[] => {
		const cached = resolvedColumns.get(claimOccurrenceId);
		if (cached) {
			return cached;
		}

		const claimOccurrence = getClaimOccurrence(args.resolvedMath, claimOccurrenceId);
		const targetSideOffsets = resolveConfidenceTargetSideOffsets({
			claimOccurrence,
			options: args.options,
			resolvedMath: args.resolvedMath,
		});
		const relevanceSideOffsets = resolveRelevanceTargetSideOffsets({
			claimOccurrence,
			options: args.options,
			resolvedMath: args.resolvedMath,
		});
		const items: Array<{
			claimOccurrenceId: PresentationClaimOccurrenceId
			connectorType: "confidence" | "relevance"
			contour: ClaimContour
			preferredCenter: number
			targetSideOffset: number
		}> = getOrderedConfidenceOccurrences(args.resolvedMath, claimOccurrence).map((occurrence) => {
			const targetSideOffset = getRequiredNumber(
				targetSideOffsets[occurrence.id],
				`target side offset for ${occurrence.id}`,
			);
			return {
				claimOccurrenceId: occurrence.sourceClaimOccurrenceId,
				connectorType: "confidence",
				contour: measureClaim(occurrence.sourceClaimOccurrenceId),
				preferredCenter: targetSideOffset,
				targetSideOffset,
			};
		});
		let previousRelevance: {
			claimOccurrenceId: PresentationClaimOccurrenceId
			preferredBottom: number
		} | undefined;
		for (const relevanceOccurrence of getOrderedRelevanceOccurrences(
			args.resolvedMath,
			claimOccurrence,
		)) {
			const relevanceClaimOccurrenceId = relevanceOccurrence.sourceClaimOccurrenceId;
			const halfHeight = resolveClaimHalfHeight(relevanceClaimOccurrenceId);
			const preferredTop = previousRelevance
				? previousRelevance.preferredBottom
					+ resolveClaimLaneGap(previousRelevance.claimOccurrenceId, relevanceClaimOccurrenceId)
				: resolveAggregatorHalfHeight(args, claimOccurrenceId)
					+ (args.options.claimLaneAxisGap
						* resolveSourcesScale(args.resolvedMath, relevanceClaimOccurrenceId));
			items.push({
				claimOccurrenceId: relevanceClaimOccurrenceId,
				connectorType: "relevance",
				contour: measureClaim(relevanceClaimOccurrenceId),
				preferredCenter: preferredTop + halfHeight,
				targetSideOffset: getRequiredNumber(
					relevanceSideOffsets[relevanceOccurrence.id],
					`target side offset for ${relevanceOccurrence.id}`,
				),
			});
			previousRelevance = {
				claimOccurrenceId: relevanceClaimOccurrenceId,
				preferredBottom: preferredTop + (halfHeight * 2),
			};
		}

		const separations = items.map((item, index) => {
			const previous = items[index - 1];
			const laneGap = previous
				? resolveClaimLaneGap(previous.claimOccurrenceId, item.claimOccurrenceId)
				: 0;
			return {
				laneGap,
				...(previous
					? resolveContourSeparation(previous.contour, item.contour, laneGap)
					: { distance: 0 }),
			};
		});
		const centers = resolvePackedCenters(items.map((item, index) => ({
			minimumDistanceFromPrevious: separations[index]!.distance,
			preferredCenter: item.preferredCenter,
		})));
		const column = items.map((item, index) => ({
			center: centers[index] ?? item.preferredCenter,
			claimOccurrenceId: item.claimOccurrenceId,
			connectorType: item.connectorType,
			targetSideOffset: item.targetSideOffset,
		}));
		if (args.packingTrace) {
			columnTraceItems.set(claimOccurrenceId, items.map((item, index) => {
				const separation = separations[index]!;
				const center = column[index]!.center;
				const previousCenter = column[index - 1]?.center ?? 0;
				return {
					binding: separation.binding && {
						lower: { ...separation.binding.lower, yOffset: center },
						upper: { ...separation.binding.upper, yOffset: previousCenter },
						x: separation.binding.x,
					},
					claimOccurrenceId: item.claimOccurrenceId,
					connectorType: item.connectorType,
					laneGap: separation.laneGap,
					minimumDistanceFromPrevious: separation.distance,
					packedCenter: center,
					preferredCenter: item.preferredCenter,
				};
			}));
		}
		resolvedColumns.set(claimOccurrenceId, column);
		return column;
	};

	const measureClaim = (claimOccurrenceId: PresentationClaimOccurrenceId): ClaimContour => {
		const cached = measuredContours.get(claimOccurrenceId);
		if (cached) {
			return cached;
		}

		const claimOccurrence = getClaimOccurrence(args.resolvedMath, claimOccurrenceId);
		const scale = resolveVisualScale(args, claimOccurrenceId);
		const sourcesScale = resolveSourcesScale(args.resolvedMath, claimOccurrenceId);
		const claimWidth = args.options.claimWidth * scale;
		const claimHalfHeight = (args.options.claimHeight * scale) / 2;
		const childHalfHeight = (args.options.claimHeight * sourcesScale) / 2;
		const aggregatorWidth = resolveAggregatorWidth(claimOccurrenceId);
		const contour: ClaimContour = [];
		addContourRectangle(contour, 0, claimWidth, -claimHalfHeight, claimHalfHeight);
		tagContourSlices(contour, 0, { claimOccurrenceId, part: "claim" });
		if (aggregatorWidth > 0) {
			addContourSlice(contour, {
				bottomAtLeft: claimHalfHeight,
				bottomAtRight: childHalfHeight,
				left: claimWidth,
				right: claimWidth + aggregatorWidth,
				topAtLeft: -claimHalfHeight,
				topAtRight: -childHalfHeight,
			});
			tagContourSlices(contour, contour.length - 1, { claimOccurrenceId, part: "aggregator" });
		}

		const childColumnOffset = resolveChildColumnOffset(claimOccurrenceId);
		for (const placement of resolveColumn(claimOccurrenceId)) {
			addTranslatedContour(
				contour,
				measureClaim(placement.claimOccurrenceId),
				childColumnOffset,
				placement.center,
			);
			const connectorStartIndex = contour.length;
			addPlacementConnectorContour({
				claimWidth,
				placement,
				aggregatorWidth,
				childColumnOffset,
				claimHalfHeight,
				childHalfHeight,
				options: args.options,
				contour,
				resolvedMath: args.resolvedMath,
			});
			tagContourSlices(contour, connectorStartIndex, {
				claimOccurrenceId: placement.claimOccurrenceId,
				part: "connector",
			});
		}

		measuredContours.set(claimOccurrenceId, contour);
		return contour;
	};

	const layoutClaim = (
		claimOccurrenceId: PresentationClaimOccurrenceId,
		claimLeftEdgeX: number,
		claimCenterY: number,
	): void => {
		const occurrence = getClaimOccurrence(args.resolvedMath, claimOccurrenceId);
		const scale = resolveVisualScale(args, claimOccurrenceId);
		const sourcesScale = resolveSourcesScale(args.resolvedMath, claimOccurrenceId);
		const score = args.resolvedMath.claimScores[claimOccurrenceId];
		const originalContent = args.resolvedMath.originalContents[claimOccurrenceId];
		const derivedContent = args.resolvedMath.derivedContents[claimOccurrenceId];
		const displayContent = args.resolvedMath.displayContents[claimOccurrenceId];
		const originalSide = args.resolvedMath.originalSides[claimOccurrenceId];
		const derivedSide = args.resolvedMath.derivedSides[claimOccurrenceId];
		const displaySide = args.resolvedMath.displaySides[claimOccurrenceId];
		if (!score || !originalContent || !derivedContent || !displayContent || !originalSide || !derivedSide || !displaySide) {
			throw new Error(`Missing resolved presentation values for ${claimOccurrenceId}`);
		}

		frame.claims[claimOccurrenceId] = {
			claimId: occurrence.claimId,
			derivedContent,
			derivedSide,
			displayContent,
			displaySide,
			id: claimOccurrenceId,
			opacity: 1,
			originalContent,
			originalSide,
			originalValue: score.originalValue,
			position: {
				x: claimLeftEdgeX + ((args.options.claimWidth * scale) / 2),
				y: claimCenterY,
			},
			scale,
			sourcesScale,
			value: score.value,
		};

		const column = resolveColumn(claimOccurrenceId);
		if (column.length === 0) {
			return;
		}

		const childLeftEdgeX = claimLeftEdgeX + resolveChildColumnOffset(claimOccurrenceId);
		const traceItems = columnTraceItems.get(claimOccurrenceId);
		if (args.packingTrace && traceItems) {
			args.packingTrace.columns.push({
				columnLeftX: childLeftEdgeX,
				items: traceItems.map((item) => ({
					binding: item.binding && {
						lower: toTraceSlice(item.binding.lower, childLeftEdgeX, claimCenterY),
						upper: toTraceSlice(item.binding.upper, childLeftEdgeX, claimCenterY),
						x: childLeftEdgeX + item.binding.x,
					},
					claimOccurrenceId: item.claimOccurrenceId,
					connectorType: item.connectorType,
					laneGap: item.laneGap,
					minimumDistanceFromPrevious: item.minimumDistanceFromPrevious,
					packedCenterY: claimCenterY + item.packedCenter,
					preferredCenterY: claimCenterY + item.preferredCenter,
				})),
				parentCenterY: claimCenterY,
				parentClaimOccurrenceId: claimOccurrenceId,
			});
		}
		for (const placement of column) {
			layoutClaim(placement.claimOccurrenceId, childLeftEdgeX, claimCenterY + placement.center);
		}
	};

	const rootClaimOccurrenceId = args.resolvedMath.presentationGraph.rootClaimOccurrenceId;
	const rootScale = resolveVisualScale(args, rootClaimOccurrenceId);
	layoutClaim(
		rootClaimOccurrenceId,
		(args.origin?.x ?? (args.options.claimWidth * rootScale) / 2) - ((args.options.claimWidth * rootScale) / 2),
		args.origin?.y ?? 0,
	);
	buildConnectionStates({
		frame,
		options: args.options,
		resolvedMath: args.resolvedMath,
	});

	return frame;
}

function buildConnectionStates(args: {
	frame: DebateFrame
	options: PlannerOptions
	resolvedMath: ResolvedPresentationMath
}): void {
	for (const claimOccurrence of Object.values(args.resolvedMath.presentationGraph.claimOccurrences)) {
		const confidenceOccurrences = getOrderedConfidenceOccurrences(
			args.resolvedMath,
			claimOccurrence,
		);
		const confidenceOffsets = resolveConfidenceTargetSideOffsets({
			claimOccurrence,
			options: args.options,
			resolvedMath: args.resolvedMath,
		});

		confidenceOccurrences.forEach((occurrence) => {
			const deliveryScale = getRequiredNumber(
				args.resolvedMath.deliveryScales[occurrence.sourceClaimOccurrenceId],
				`delivery scale for ${occurrence.sourceClaimOccurrenceId}`,
			);
			const score = args.resolvedMath.claimScores[occurrence.sourceClaimOccurrenceId];
			const connectorScore = args.resolvedMath.connectorScores[occurrence.id];
			const displaySide = args.resolvedMath.displaySides[occurrence.sourceClaimOccurrenceId];
			if (!score || !connectorScore || !displaySide) {
				throw new Error(`Missing resolved connection values for ${occurrence.id}`);
			}

			const state: ConfidenceConnectionFrameState = {
				aggregatorScore: score.value,
				aggregatorVolumeTransitions: [],
				confidenceConnectorId: occurrence.confidenceConnectorId,
				deliveryScore: connectorScore.deliveryScore,
				deliveryScale,
				deliveryTargetScale: deliveryScale,
				id: occurrence.id,
				relevanceMultiplier: connectorScore.relevanceMultiplier,
				relevanceConnectorOccurrenceIds: occurrence.relevanceConnectorOccurrenceIds,
				score: score.value,
				shellReveal: 1,
				displaySide,
				sourceClaimOccurrenceId: occurrence.sourceClaimOccurrenceId,
				sourceScale: deliveryScale,
				targetClaimOccurrenceId: occurrence.targetClaimOccurrenceId,
				targetSideOffset: confidenceOffsets[occurrence.id] ?? 0,
				volumeTransitions: [],
			};
			args.frame.confidenceConnections[occurrence.id] = state;
		});

		const relevanceOccurrences = getOrderedRelevanceOccurrences(
			args.resolvedMath,
			claimOccurrence,
		);
		const relevanceOffsets = resolveRelevanceTargetSideOffsets({
			claimOccurrence,
			options: args.options,
			resolvedMath: args.resolvedMath,
		});

		relevanceOccurrences.forEach((relevanceOccurrence) => {
			const relevanceScore = args.resolvedMath.claimScores[
				relevanceOccurrence.sourceClaimOccurrenceId
			];
			const relevanceDisplaySide = args.resolvedMath.displaySides[
				relevanceOccurrence.sourceClaimOccurrenceId
			];
			if (!relevanceScore || !relevanceDisplaySide) {
				throw new Error(`Missing resolved relevance values for ${relevanceOccurrence.id}`);
			}

			const relevanceState: RelevanceConnectionFrameState = {
				id: relevanceOccurrence.id,
				relevanceConnectorId: relevanceOccurrence.relevanceConnectorId,
				scale: resolveDeliveryScale(args.resolvedMath, relevanceOccurrence.sourceClaimOccurrenceId),
				score: relevanceScore.value,
				shellReveal: 1,
				displaySide: relevanceDisplaySide,
				sourceClaimOccurrenceId: relevanceOccurrence.sourceClaimOccurrenceId,
				targetConfidenceConnectorOccurrenceId:
					relevanceOccurrence.targetConfidenceConnectorOccurrenceId,
				targetSideOffset: relevanceOffsets[relevanceOccurrence.id] ?? 0,
				volumeTransitions: [],
			};
			args.frame.relevanceConnections[relevanceOccurrence.id] = relevanceState;
		});
	}
}

function getOrderedConfidenceOccurrences(
	resolvedMath: ResolvedPresentationMath,
	claimOccurrence: PresentationClaimOccurrence,
): PresentationConfidenceConnectorOccurrence[] {
	return claimOccurrence.confidenceConnectorOccurrenceIds
		.map((connectorOccurrenceId) => getConfidenceOccurrence(resolvedMath, connectorOccurrenceId))
		.sort((left, right) => compareConnectorOccurrences(resolvedMath, left, right));
}

/**
 * Returns the relevance connectors that modify this claim's own outgoing confidence
 * delivery. They land on this claim's delivery aggregator and stack in its child column.
 */
function getOrderedRelevanceOccurrences(
	resolvedMath: ResolvedPresentationMath,
	claimOccurrence: PresentationClaimOccurrence,
): PresentationRelevanceConnectorOccurrence[] {
	const outgoingOccurrence = claimOccurrence.incomingConnectorOccurrenceId
		? resolvedMath.presentationGraph.connectorOccurrences[claimOccurrence.incomingConnectorOccurrenceId]
		: undefined;
	if (outgoingOccurrence?.type !== "confidence") {
		return [];
	}

	return outgoingOccurrence.relevanceConnectorOccurrenceIds
		.map((connectorOccurrenceId) => getRelevanceOccurrence(resolvedMath, connectorOccurrenceId))
		.sort((left, right) => compareConnectorOccurrences(resolvedMath, left, right));
}

function compareConnectorOccurrences(
	resolvedMath: ResolvedPresentationMath,
	left: PresentationConfidenceConnectorOccurrence | PresentationRelevanceConnectorOccurrence,
	right: PresentationConfidenceConnectorOccurrence | PresentationRelevanceConnectorOccurrence,
): number {
	const sideDifference = displaySideRank(
		getRequiredDisplaySide(resolvedMath, left.sourceClaimOccurrenceId),
	) - displaySideRank(getRequiredDisplaySide(resolvedMath, right.sourceClaimOccurrenceId));
	return sideDifference || left.id.localeCompare(right.id);
}

function getClaimOccurrence(
	resolvedMath: ResolvedPresentationMath,
	claimOccurrenceId: PresentationClaimOccurrenceId,
): PresentationClaimOccurrence {
	const occurrence = resolvedMath.presentationGraph.claimOccurrences[claimOccurrenceId];
	if (!occurrence) {
		throw new Error(`Missing presentation claim occurrence: ${claimOccurrenceId}`);
	}

	return occurrence;
}

function getConfidenceOccurrence(
	resolvedMath: ResolvedPresentationMath,
	connectorOccurrenceId: PresentationConnectorOccurrenceId,
): PresentationConfidenceConnectorOccurrence {
	const occurrence = resolvedMath.presentationGraph.connectorOccurrences[connectorOccurrenceId];
	if (!occurrence || occurrence.type !== "confidence") {
		throw new Error(`Missing presentation confidence occurrence: ${connectorOccurrenceId}`);
	}

	return occurrence;
}

function getRelevanceOccurrence(
	resolvedMath: ResolvedPresentationMath,
	connectorOccurrenceId: PresentationConnectorOccurrenceId,
): PresentationRelevanceConnectorOccurrence {
	const occurrence = resolvedMath.presentationGraph.connectorOccurrences[connectorOccurrenceId];
	if (!occurrence || occurrence.type !== "relevance") {
		throw new Error(`Missing presentation relevance occurrence: ${connectorOccurrenceId}`);
	}

	return occurrence;
}

/**
 * Horizontal width of a symmetric delivery aggregator. Each slanted side drops half the
 * difference between the claim-side and children-side edge heights. The bottom side is as
 * long as the incoming relevance connectors are wide, unless that would make it steeper
 * than `MAX_AGGREGATOR_SIDE_ANGLE_RADIANS`; then it lengthens to run at that angle.
 */
export function resolveDeliveryAggregatorWidth(args: {
	childEdgeHeight: number
	claimEdgeHeight: number
	relevanceWidth: number
}): number {
	if (args.relevanceWidth <= 0) {
		return 0;
	}

	const drop = Math.abs(args.claimEdgeHeight - args.childEdgeHeight) / 2;
	const sideLength = Math.max(
		args.relevanceWidth,
		drop / Math.sin(MAX_AGGREGATOR_SIDE_ANGLE_RADIANS),
	);
	return Math.sqrt((sideLength ** 2) - (drop ** 2));
}

/**
 * Sum of the scales of the relevance connectors that land on a claim's delivery
 * aggregator. Multiplied by `claimHeight`, this is their combined width.
 */
function resolveAggregatorRelevanceSpan(
	resolvedMath: ResolvedPresentationMath,
	claimOccurrence: PresentationClaimOccurrence,
): number {
	return getOrderedRelevanceOccurrences(resolvedMath, claimOccurrence).reduce(
		(span, relevanceOccurrence) => span + resolveDeliveryScale(
			resolvedMath,
			relevanceOccurrence.sourceClaimOccurrenceId,
		),
		0,
	);
}

/**
 * Half of the taller delivery-aggregator edge. The claim-side edge matches the claim
 * box and the child-side edge matches the claim's pre-relevance `sourcesScale`.
 */
function resolveAggregatorHalfHeight(
	args: {
		options: PlannerOptions
		resolvedMath: ResolvedPresentationMath
		visualScales?: Partial<Record<PresentationClaimOccurrenceId, number>>
	},
	claimOccurrenceId: PresentationClaimOccurrenceId,
): number {
	const claimOccurrence = getClaimOccurrence(args.resolvedMath, claimOccurrenceId);
	if (getOrderedRelevanceOccurrences(args.resolvedMath, claimOccurrence).length === 0) {
		return (args.options.claimHeight * resolveVisualScale(args, claimOccurrenceId)) / 2;
	}

	return (args.options.claimHeight * Math.max(
		resolveVisualScale(args, claimOccurrenceId),
		resolveSourcesScale(args.resolvedMath, claimOccurrenceId),
	)) / 2;
}

function resolveConnectionEnvelope(args: {
	options: PlannerOptions
	scale: number
}): { bottomOffset: number; topOffset: number } {
	const pipeWidth = args.options.claimHeight * args.scale;
	return {
		bottomOffset: pipeWidth / 2,
		topOffset: -(pipeWidth / 2),
	};
}

function resolveCenteredOffsets(
	envelopes: Array<{ bottomOffset: number; topOffset: number }>,
): number[] {
	const totalHeight = envelopes.reduce(
		(sum, envelope) => sum + (envelope.bottomOffset - envelope.topOffset),
		0,
	);
	let nextTop = -(totalHeight / 2);

	return envelopes.map((envelope) => {
		const offset = nextTop - envelope.topOffset;
		nextTop += envelope.bottomOffset - envelope.topOffset;
		return offset;
	});
}

function resolveRelevanceTargetSideOffsets(args: {
	claimOccurrence: PresentationClaimOccurrence
	options: PlannerOptions
	resolvedMath: ResolvedPresentationMath
}): Partial<Record<PresentationConnectorOccurrenceId, number>> {
	const relevanceOccurrences = getOrderedRelevanceOccurrences(
		args.resolvedMath,
		args.claimOccurrence,
	);
	const offsets = resolveCenteredOffsets(
		[...relevanceOccurrences].reverse().map((occurrence) => resolveConnectionEnvelope({
			options: args.options,
			scale: resolveDeliveryScale(args.resolvedMath, occurrence.sourceClaimOccurrenceId),
		})),
	).reverse();
	return Object.fromEntries(
		relevanceOccurrences.map((occurrence, index) => [occurrence.id, offsets[index] ?? 0]),
	) as Partial<Record<PresentationConnectorOccurrenceId, number>>;
}

function displaySideRank(side: "proMain" | "conMain"): number {
	return side === "proMain" ? 0 : 1;
}

function getRequiredNumber(value: number | undefined, label: string): number {
	if (value === undefined || !Number.isFinite(value)) {
		throw new Error(`Missing finite ${label}`);
	}

	return value;
}

function resolveSourcesScale(
	resolvedMath: ResolvedPresentationMath,
	claimOccurrenceId: PresentationClaimOccurrenceId,
): number {
	return getRequiredNumber(
		resolvedMath.sourcesScales[claimOccurrenceId],
		`source scale for ${claimOccurrenceId}`,
	);
}

function resolveDeliveryScale(
	resolvedMath: ResolvedPresentationMath,
	claimOccurrenceId: PresentationClaimOccurrenceId,
): number {
	return getRequiredNumber(
		resolvedMath.deliveryScales[claimOccurrenceId],
		`delivery scale for ${claimOccurrenceId}`,
	);
}

/** Rendered claim-box scale: the claim's `sourcesScale` multiplied by its relevance. */
function resolveVisualScale(
	args: {
		resolvedMath: ResolvedPresentationMath
		visualScales?: Partial<Record<PresentationClaimOccurrenceId, number>>
	},
	claimOccurrenceId: PresentationClaimOccurrenceId,
): number {
	return getRequiredNumber(
		args.visualScales?.[claimOccurrenceId]
		?? args.resolvedMath.deliveryScales[claimOccurrenceId],
		`visual scale for ${claimOccurrenceId}`,
	);
}

function resolveDeliveryOffsets(args: {
	baseClaimHeight: number
	connections: Array<{
		fluidShare: number
		shellScale: number
		side: "proMain" | "conMain"
	}>
	parentHeight: number
}): number[] {
	const fluidWidths = args.connections.map((connection) => (
		args.parentHeight * connection.fluidShare
	));
	const totalFluidWidth = fluidWidths.reduce((sum, width) => sum + width, 0);
	let intervalStart = -(totalFluidWidth / 2);

	return args.connections.map((connection, index) => {
		const intervalEnd = intervalStart + (fluidWidths[index] ?? 0);
		const shellWidth = args.baseClaimHeight * connection.shellScale;
		const shellCenter = connection.side === "conMain"
			? intervalStart + (shellWidth / 2)
			: intervalEnd - (shellWidth / 2);
		intervalStart = intervalEnd;
		return shellCenter;
	});
}

function resolveConfidenceTargetSideOffsets(args: {
	claimOccurrence: PresentationClaimOccurrence
	options: PlannerOptions
	resolvedMath: ResolvedPresentationMath
}): Partial<Record<PresentationConnectorOccurrenceId, number>> {
	const confidenceOccurrences = getOrderedConfidenceOccurrences(
		args.resolvedMath,
		args.claimOccurrence,
	);
	const offsets = resolveDeliveryOffsets({
		baseClaimHeight: args.options.claimHeight,
		connections: confidenceOccurrences.map((occurrence) => ({
			fluidShare: getRequiredNumber(
				args.resolvedMath.parentFluidShares[occurrence.sourceClaimOccurrenceId],
				`parent fluid share for ${occurrence.sourceClaimOccurrenceId}`,
			),
			shellScale: resolveDeliveryScale(args.resolvedMath, occurrence.sourceClaimOccurrenceId),
			side: getRequiredDisplaySide(args.resolvedMath, occurrence.sourceClaimOccurrenceId),
		})),
		parentHeight: args.options.claimHeight
			* resolveSourcesScale(args.resolvedMath, args.claimOccurrence.id),
	});
	return Object.fromEntries(
		confidenceOccurrences.map((occurrence, index) => [occurrence.id, offsets[index] ?? 0]),
	) as Partial<Record<PresentationConnectorOccurrenceId, number>>;
}

function addPlacementConnectorContour(args: {
	aggregatorWidth: number
	childColumnOffset: number
	childHalfHeight: number
	claimHalfHeight: number
	claimWidth: number
	contour: ClaimContour
	options: PlannerOptions
	placement: ColumnPlacement
	resolvedMath: ResolvedPresentationMath
}): void {
	const width = args.options.claimHeight * resolveDeliveryScale(
		args.resolvedMath,
		args.placement.claimOccurrenceId,
	);
	if (width <= CONTOUR_GEOMETRY_EPSILON) {
		return;
	}

	const source = { x: args.childColumnOffset, y: args.placement.center };
	let target: Point;
	let targetNormal: Point;
	if (args.placement.connectorType === "confidence") {
		target = {
			x: args.claimWidth + args.aggregatorWidth,
			y: args.placement.targetSideOffset,
		};
		targetNormal = { x: 1, y: 0 };
	} else {
		const edgeStart = {
			x: args.claimWidth,
			y: args.claimHalfHeight,
		};
		const edgeEnd = {
			x: args.claimWidth + args.aggregatorWidth,
			y: args.childHalfHeight,
		};
		const tangent = normalizeVector({
			x: edgeEnd.x - edgeStart.x,
			y: edgeEnd.y - edgeStart.y,
		});
		const edgeCenter = {
			x: (edgeStart.x + edgeEnd.x) / 2,
			y: (edgeStart.y + edgeEnd.y) / 2,
		};
		target = {
			x: edgeCenter.x + (tangent.x * args.placement.targetSideOffset),
			y: edgeCenter.y + (tangent.y * args.placement.targetSideOffset),
		};
		const towardOpposite = {
			x: edgeCenter.x - target.x,
			y: Math.max(edgeStart.y, edgeEnd.y) + args.options.claimHeight - target.y,
		};
		const normalA = { x: -tangent.y, y: tangent.x };
		const normalB = { x: tangent.y, y: -tangent.x };
		targetNormal = dotProduct(normalA, towardOpposite) >= dotProduct(normalB, towardOpposite)
			? normalA
			: normalB;
	}

	addRouteContour({
		contour: args.contour,
		source,
		sourceNormal: { x: -1, y: 0 },
		straightShare: args.options.connectorStraightShare,
		target,
		targetNormal,
		width,
	});
}

function addRouteContour(args: {
	contour: ClaimContour
	source: Point
	sourceNormal: Point
	straightShare: number
	target: Point
	targetNormal: Point
	width: number
}): void {
	const distance = Math.hypot(
		args.source.x - args.target.x,
		args.source.y - args.target.y,
	);
	if (distance <= CONTOUR_GEOMETRY_EPSILON) {
		return;
	}

	const corridor = calculateConnectorCorridor({
		bendRun: (Math.abs(args.target.x - args.source.x) * (1 - args.straightShare)) / 2,
		straightShare: args.straightShare,
	});
	const points: Point[] = [
		args.source,
		addRouteWaypoint(args.source, args.sourceNormal, corridor.bendRun),
		addRouteWaypoint(args.target, args.targetNormal, corridor.bendRun),
		args.target,
	];
	const halfWidth = Math.max(0, args.width) / 2;
	addContourRectangle(
		args.contour,
		args.source.x - halfWidth,
		args.source.x + halfWidth,
		args.source.y - halfWidth,
		args.source.y + halfWidth,
	);
	addContourRectangle(
		args.contour,
		args.target.x - halfWidth,
		args.target.x + halfWidth,
		args.target.y - halfWidth,
		args.target.y + halfWidth,
	);
	// Reserves the rendered centerline: straight runs between fillet tangent points and
	// the fillet arcs, using the renderer's corner fit.
	const fittedPoints = fitPathGeometryCorners({
		offsetEnvelope: { maxOffset: halfWidth, minOffset: -halfWidth },
		points,
	}).points;
	let runStart = points[0]!;
	for (let index = 1; index < points.length - 1; index += 1) {
		const corner = points[index]!;
		const fillet = resolveContourFillet(
			points[index - 1]!,
			corner,
			points[index + 1]!,
			fittedPoints[index]!.radius ?? 0,
		);
		if (!fillet) {
			addContourLineBand(args.contour, runStart, corner, halfWidth);
			addContourRectangle(
				args.contour,
				corner.x - halfWidth,
				corner.x + halfWidth,
				corner.y - halfWidth,
				corner.y + halfWidth,
			);
			runStart = corner;
			continue;
		}

		addContourLineBand(args.contour, runStart, fillet.tangentStart, halfWidth);
		const sampleCount = Math.max(
			1,
			Math.ceil((fillet.radius * Math.abs(fillet.deltaAngle)) / CONTOUR_ARC_SAMPLE_LENGTH_PX),
		);
		const sampleAngle = fillet.deltaAngle / sampleCount;
		// Widens each chord by the arc's sagitta so the chord bands contain the arc band.
		const sampleHalfWidth = halfWidth + (fillet.radius * (1 - Math.cos(sampleAngle / 2)));
		let previousPoint = fillet.tangentStart;
		for (let sampleIndex = 1; sampleIndex <= sampleCount; sampleIndex += 1) {
			const angle = fillet.startAngle + (sampleAngle * sampleIndex);
			const currentPoint = {
				x: fillet.center.x + (Math.cos(angle) * fillet.radius),
				y: fillet.center.y + (Math.sin(angle) * fillet.radius),
			};
			addContourLineBand(args.contour, previousPoint, currentPoint, sampleHalfWidth);
			previousPoint = currentPoint;
		}
		runStart = fillet.tangentEnd;
	}
	addContourLineBand(args.contour, runStart, points.at(-1)!, halfWidth);
}

function resolveContourFillet(
	previous: Point,
	corner: Point,
	next: Point,
	radius: number,
): {
	center: Point
	deltaAngle: number
	radius: number
	startAngle: number
	tangentEnd: Point
	tangentStart: Point
} | undefined {
	const incoming = normalizePoint({ x: corner.x - previous.x, y: corner.y - previous.y }, CONTOUR_GEOMETRY_EPSILON);
	const outgoing = normalizePoint({ x: next.x - corner.x, y: next.y - corner.y }, CONTOUR_GEOMETRY_EPSILON);
	if (!incoming || !outgoing || radius <= CONTOUR_GEOMETRY_EPSILON) {
		return undefined;
	}

	const turnCross = crossProduct(incoming, outgoing);
	const turnAngle = Math.acos(Math.max(-1, Math.min(1, dotProduct(incoming, outgoing))));
	if (Math.abs(turnCross) <= CONTOUR_GEOMETRY_EPSILON || turnAngle <= CONTOUR_GEOMETRY_EPSILON) {
		return undefined;
	}

	const tangentDistance = radius * Math.tan(turnAngle / 2);
	const tangentStart = {
		x: corner.x - (incoming.x * tangentDistance),
		y: corner.y - (incoming.y * tangentDistance),
	};
	const inward = turnCross > 0 ? leftNormal(incoming) : rightNormal(incoming);
	const center = {
		x: tangentStart.x + (inward.x * radius),
		y: tangentStart.y + (inward.y * radius),
	};
	return {
		center,
		deltaAngle: (turnCross > 0 ? 1 : -1) * turnAngle,
		radius,
		startAngle: Math.atan2(tangentStart.y - center.y, tangentStart.x - center.x),
		tangentEnd: {
			x: corner.x + (outgoing.x * tangentDistance),
			y: corner.y + (outgoing.y * tangentDistance),
		},
		tangentStart,
	};
}

function addRouteWaypoint(
	point: Point,
	vector: Point,
	distance: number,
): Point {
	return {
		x: point.x + (vector.x * distance),
		y: point.y + (vector.y * distance),
	};
}

function addContourLineBand(
	contour: ClaimContour,
	start: Point,
	end: Point,
	halfWidth: number,
): void {
	const length = Math.hypot(end.x - start.x, end.y - start.y);
	if (length <= CONTOUR_GEOMETRY_EPSILON) {
		addContourRectangle(
			contour,
			start.x - halfWidth,
			start.x + halfWidth,
			start.y - halfWidth,
			start.y + halfWidth,
		);
		return;
	}

	// Slices the exact band rectangle; a single slice sheared by the slope overshoots
	// steep segments vertically by roughly halfWidth times the slope.
	const normal = {
		x: (-(end.y - start.y) / length) * halfWidth,
		y: ((end.x - start.x) / length) * halfWidth,
	};
	addContourConvexPolygon(contour, [
		{ x: start.x + normal.x, y: start.y + normal.y },
		{ x: end.x + normal.x, y: end.y + normal.y },
		{ x: end.x - normal.x, y: end.y - normal.y },
		{ x: start.x - normal.x, y: start.y - normal.y },
	]);
}

function addContourConvexPolygon(contour: ClaimContour, vertices: Point[]): void {
	const xCoordinates = [...new Set(vertices.map((point) => point.x))].sort((a, b) => a - b);
	if ((xCoordinates.at(-1)! - xCoordinates[0]!) <= CONTOUR_GEOMETRY_EPSILON) {
		const ys = vertices.map((point) => point.y);
		addContourRectangle(contour, xCoordinates[0]!, xCoordinates.at(-1)!, Math.min(...ys), Math.max(...ys));
		return;
	}

	for (let index = 0; index < xCoordinates.length - 1; index += 1) {
		const left = xCoordinates[index]!;
		const right = xCoordinates[index + 1]!;
		if (right - left <= CONTOUR_GEOMETRY_EPSILON) {
			continue;
		}

		const leftYs = resolvePolygonYsAt(vertices, left);
		const rightYs = resolvePolygonYsAt(vertices, right);
		addContourSlice(contour, {
			bottomAtLeft: Math.max(...leftYs),
			bottomAtRight: Math.max(...rightYs),
			left,
			right,
			topAtLeft: Math.min(...leftYs),
			topAtRight: Math.min(...rightYs),
		});
	}
}

function resolvePolygonYsAt(vertices: Point[], x: number): number[] {
	const ys: number[] = [];
	for (let index = 0; index < vertices.length; index += 1) {
		const start = vertices[index]!;
		const end = vertices[(index + 1) % vertices.length]!;
		const minX = Math.min(start.x, end.x);
		const maxX = Math.max(start.x, end.x);
		if (x < minX - CONTOUR_GEOMETRY_EPSILON || x > maxX + CONTOUR_GEOMETRY_EPSILON) {
			continue;
		}
		if (maxX - minX <= CONTOUR_GEOMETRY_EPSILON) {
			ys.push(start.y, end.y);
			continue;
		}
		ys.push(start.y + ((end.y - start.y) * ((x - start.x) / (end.x - start.x))));
	}
	return ys;
}

function addContourRectangle(
	contour: ClaimContour,
	left: number,
	right: number,
	top: number,
	bottom: number,
): void {
	addContourSlice(contour, {
		bottomAtLeft: bottom,
		bottomAtRight: bottom,
		left,
		right,
		topAtLeft: top,
		topAtRight: top,
	});
}

function addContourSlice(contour: ClaimContour, slice: ClaimContourSlice): void {
	if (
		!Number.isFinite(slice.left)
		|| !Number.isFinite(slice.right)
		|| !Number.isFinite(slice.topAtLeft)
		|| !Number.isFinite(slice.topAtRight)
		|| !Number.isFinite(slice.bottomAtLeft)
		|| !Number.isFinite(slice.bottomAtRight)
	) {
		throw new Error("Cannot add a non-finite claim contour slice");
	}
	contour.push(slice);
}

function addTranslatedContour(
	contour: ClaimContour,
	source: ClaimContour,
	xOffset: number,
	yOffset: number,
): void {
	for (const slice of source) {
		addContourSlice(contour, {
			bottomAtLeft: slice.bottomAtLeft + yOffset,
			bottomAtRight: slice.bottomAtRight + yOffset,
			left: slice.left + xOffset,
			right: slice.right + xOffset,
			source: slice.source,
			topAtLeft: slice.topAtLeft + yOffset,
			topAtRight: slice.topAtRight + yOffset,
		});
	}
}

function tagContourSlices(
	contour: ClaimContour,
	startIndex: number,
	source: PackingTraceSliceSource,
): void {
	for (let index = startIndex; index < contour.length; index += 1) {
		contour[index]!.source = source;
	}
}

function toTraceSlice(
	slice: OffsetContourSlice,
	columnLeftX: number,
	parentCenterY: number,
): PackingTraceSlice {
	const yOffset = parentCenterY + slice.yOffset;
	if (!slice.source) {
		throw new Error("Packing trace slice is missing its source");
	}
	return {
		bottomAtLeft: slice.bottomAtLeft + yOffset,
		bottomAtRight: slice.bottomAtRight + yOffset,
		left: slice.left + columnLeftX,
		right: slice.right + columnLeftX,
		source: slice.source,
		topAtLeft: slice.topAtLeft + yOffset,
		topAtRight: slice.topAtRight + yOffset,
	};
}

/**
 * Resolves the smallest center-to-center distance that keeps the lower contour at
 * least `gap` below the upper contour, and the slice pair that sets it.
 */
function resolveContourSeparation(
	upperContour: ClaimContour,
	lowerContour: ClaimContour,
	gap: number,
): {
	binding?: { lower: ClaimContourSlice; upper: ClaimContourSlice; x: number }
	distance: number
} {
	let result: ReturnType<typeof resolveContourSeparation> = { distance: 0 };
	for (const upper of upperContour) {
		for (const lower of lowerContour) {
			const left = Math.max(upper.left, lower.left);
			const right = Math.min(upper.right, lower.right);
			if (left > right) {
				continue;
			}
			for (const x of [left, right]) {
				const distance = contourBottomAt(upper, x) - contourTopAt(lower, x) + gap;
				if (distance > result.distance) {
					result = { binding: { lower, upper, x }, distance };
				}
			}
		}
	}
	return result;
}

function contourTopAt(slice: ClaimContourSlice, x: number): number {
	const proportion = slice.right === slice.left ? 0 : (x - slice.left) / (slice.right - slice.left);
	return slice.topAtLeft + ((slice.topAtRight - slice.topAtLeft) * proportion);
}

function contourBottomAt(slice: ClaimContourSlice, x: number): number {
	const proportion = slice.right === slice.left ? 0 : (x - slice.left) / (slice.right - slice.left);
	return slice.bottomAtLeft + ((slice.bottomAtRight - slice.bottomAtLeft) * proportion);
}

function normalizeVector(vector: Point): Point {
	const normalized = normalizePoint(vector, CONTOUR_GEOMETRY_EPSILON);
	if (!normalized) {
		throw new Error("Cannot normalize a zero-length contour edge");
	}
	return normalized;
}

/**
 * Packs ordered column items as close to their preferred centers as possible while
 * keeping each item at least its minimum distance below the previous item.
 */
function resolvePackedCenters(
	items: Array<{ minimumDistanceFromPrevious: number; preferredCenter: number }>,
): number[] {
	const centerOffsets: number[] = [];
	for (const [index, item] of items.entries()) {
		centerOffsets.push(index === 0
			? 0
			: (centerOffsets[index - 1] ?? 0) + item.minimumDistanceFromPrevious);
	}
	const blocks: Array<{ count: number; endIndex: number; sum: number; startIndex: number }> = [];

	for (const [index, item] of items.entries()) {
		blocks.push({
			count: 1,
			endIndex: index,
			sum: item.preferredCenter - (centerOffsets[index] ?? 0),
			startIndex: index,
		});
		while (
			blocks.length > 1
			&& (blocks.at(-2)!.sum / blocks.at(-2)!.count)
			> (blocks.at(-1)!.sum / blocks.at(-1)!.count)
		) {
			const right = blocks.pop()!;
			const left = blocks.pop()!;
			blocks.push({
				count: left.count + right.count,
				endIndex: right.endIndex,
				sum: left.sum + right.sum,
				startIndex: left.startIndex,
			});
		}
	}

	const transformedCenters = new Array<number>(items.length);
	for (const block of blocks) {
		const center = block.sum / block.count;
		for (let index = block.startIndex; index <= block.endIndex; index += 1) {
			transformedCenters[index] = center;
		}
	}

	return items.map((item, index) => (
		(transformedCenters[index] ?? item.preferredCenter) + (centerOffsets[index] ?? 0)
	));
}

function getRequiredDisplaySide(
	resolvedMath: ResolvedPresentationMath,
	claimOccurrenceId: PresentationClaimOccurrenceId,
): "proMain" | "conMain" {
	const side = resolvedMath.displaySides[claimOccurrenceId];
	if (!side) {
		throw new Error(`Missing side for ${claimOccurrenceId}`);
	}

	return side;
}
