import { type CSSProperties } from "react";
import type { ClaimId } from "@reasontracker/engine/debate-core/Claim.ts";
import type {
	DebateAnimationPlan,
	DebateFrame,
} from "@reasontracker/engine/animation/DebateAnimationPlan.ts";
import type {
	ClaimFrameState,
	PlannerOptions,
	PresentationClaimOccurrenceId,
} from "@reasontracker/engine/animationContracts.ts";
import type { DebateSceneGeometry } from "@reasontracker/engine/scene-geometry/resolveDebateSceneGeometry.ts";
import { DeliveryAggregator } from "./DeliveryAggregator";
import { Pipe } from "./Pipe";
import {
	DEBATE_GRAPH_COLORS,
	debateGraphSideColor,
} from "./visualConstants";
import { ClaimMarkdown, type ClaimTextReveal } from "./ClaimMarkdown";
import {
	resolveClaimTextAlternatives,
	resolveClaimTextLevel,
	type ClaimTextAlternative,
} from "./resolveClaimTextAlternatives";

const COLORS = DEBATE_GRAPH_COLORS;
const CLAIM_TEXT_FONT_SIZE = 18;
const CLAIM_TEXT_LINE_HEIGHT = 1.08;
const SCORELESS_CLAIM_TEXT_SCALE = 1.3;
const CLAIM_CARD_PADDING_TOP = 16;
const CLAIM_CARD_PADDING_X = 20;
const CLAIM_CARD_PADDING_BOTTOM = 14;
/** Rendered height of the score group, including its top margin, reserved below claim text. */
const SCORE_GROUP_HEIGHT = 51;
export type { ClaimTextReveal } from "./ClaimMarkdown";

export type DebateGraphProps = {
	bounds: DebateAnimationPlan["bounds"]
	/**
	 * Per claim occurrence, the opacity of each text alternative in shortest-first order.
	 * Claims without an entry show the alternative chosen from `viewScale` at full opacity.
	 */
	claimTextOpacities?: Readonly<Record<PresentationClaimOccurrenceId, readonly number[]>>
	claimTextReveals?: Readonly<Record<string, ClaimTextReveal>>
	diagnostics?: boolean
	foregroundClaimIds?: ReadonlySet<ClaimId>
	frame: DebateFrame
	geometry: DebateSceneGeometry
	options: PlannerOptions
	scoreless?: boolean
	showClaimScore?: (claimId: ClaimId) => boolean
	/** Screen pixels per graph unit; claim text alternatives are chosen from the resulting on-screen claim size. */
	viewScale: number
};

export function DebateGraph({
	bounds,
	claimTextOpacities,
	claimTextReveals,
	diagnostics = false,
	foregroundClaimIds,
	frame,
	geometry,
	options,
	scoreless = false,
	showClaimScore,
	viewScale,
}: DebateGraphProps) {
	const claims = Object.values(frame.claims).sort((left, right) =>
		Number(foregroundClaimIds?.has(left.claimId) ?? false)
		- Number(foregroundClaimIds?.has(right.claimId) ?? false)
	);

	return (
		<div style={rootStyle}>
			<svg
				aria-label="Reason Tracker debate graph"
				preserveAspectRatio="xMidYMid meet"
				style={svgStyle}
				viewBox={`${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`}
			>
				<g data-layer="pipe-shells">
					{geometry.bands.map((band) => (
						<Pipe band={band} key={band.id} layer="shell" />
					))}
					{geometry.deliveryAggregators.map((aggregator) => (
						<DeliveryAggregator aggregator={aggregator} key={aggregator.id} layer="shell" />
					))}
				</g>
				<g data-layer="pipe-fluids">
					{geometry.bands.map((band) => (
						<Pipe band={band} fluidBorder key={band.id} layer="fluid" />
					))}
					{geometry.deliveryAggregators.map((aggregator) => (
						<DeliveryAggregator aggregator={aggregator} key={aggregator.id} layer="fluid" />
					))}
				</g>
				<g data-layer="aggregator-borders">
					{geometry.deliveryAggregators.map((aggregator) => (
						<DeliveryAggregator aggregator={aggregator} key={aggregator.id} layer="border" />
					))}
				</g>
				<g data-layer="claims">
					{claims.map((claim) => {
						const claimGeometry = geometry.claims[claim.id];
						if (!claimGeometry || claimGeometry.width <= 0 || claimGeometry.height <= 0) {
							return null;
						}

						const color = debateGraphSideColor(claim.displaySide);
						const outlineWidth = claimGeometry.outlineWidth;
						const showScore = showClaimScore?.(claim.claimId) ?? true;
						const textAlternatives = resolveClaimCardTextAlternatives(claim, options, scoreless, showScore);
						const textOpacities = claimTextOpacities?.[claim.id]
							?? resolveSingleLevelOpacities(resolveClaimTextLevel(textAlternatives, viewScale * claim.scale));
						const textLayers = textAlternatives
							.map((alternative, level) => ({
								...alternative,
								level,
								// Levels past the last alternative belong to the longest one.
								opacity: level === textAlternatives.length - 1
									? textOpacities.slice(level).reduce((sum, opacity) => sum + opacity, 0)
									: textOpacities[level] ?? 0,
							}))
							.filter((layer) => layer.opacity > 0);
						return (
							<g
								data-claim-id={String(claim.claimId)}
								data-occurrence-id={String(claim.id)}
								key={claim.id}
								opacity={claim.opacity}
							>
								<rect
									fill={color === COLORS.pro
										? "rgb(54 38 83)"
										: "rgb(74 47 23)"}
									height={Math.max(0, claimGeometry.height - outlineWidth)}
									stroke={color}
									strokeWidth={outlineWidth}
									width={Math.max(0, claimGeometry.width - outlineWidth)}
									x={claimGeometry.x + (outlineWidth / 2)}
									y={claimGeometry.y + (outlineWidth / 2)}
								/>
								<foreignObject
									height={claimGeometry.height}
									style={{ overflow: "visible" }}
									width={claimGeometry.width}
									x={claimGeometry.x}
									y={claimGeometry.y}
								>
									<div
										style={{
											...claimCardStyle,
											height: options.claimHeight,
											transform: `scale(${claim.scale})`,
											width: options.claimWidth,
										}}
									>
										<div style={claimContentStyle}>
											{textLayers.map((layer, index) => (
												<div
													key={layer.level}
													style={{
														...claimTextLayerStyle,
														...(index > 0 ? overlayClaimTextLayerStyle : {}),
														fontSize: layer.fontSize,
														opacity: layer.opacity,
													}}
												>
													<ClaimMarkdown content={layer.text} reveal={claimTextReveals?.[claim.claimId]} />
												</div>
											))}
										</div>
										{showScore
											? (
												<div style={scoreGroupStyle}>
													<div style={scoreStyle}>{Math.round(claim.value * 100)}%</div>
													<div style={scoreCaptionStyle}></div>
												</div>
											)
											: null}
									</div>
								</foreignObject>
							</g>
						);
					})}
				</g>
				{diagnostics
					? (
						<g data-layer="diagnostics">
							{geometry.bands.flatMap((band) => [
								<circle fill="#00e5ff" key={`${band.id}:source`} r={4} {...band.sourcePort.center} />,
								<circle fill="#ff2d95" key={`${band.id}:target`} r={4} {...band.targetPort.center} />,
							])}
						</g>
					)
					: null}
			</svg>
		</div>
	);
}

/** A claim card's text alternatives, shortest first, sized for the card text area `DebateGraph` renders. */
export function resolveClaimCardTextAlternatives(
	claim: ClaimFrameState,
	options: PlannerOptions,
	scoreless: boolean,
	showScore: boolean,
): ClaimTextAlternative[] {
	return resolveClaimTextAlternatives({
		baseFontSize: scoreless
			? CLAIM_TEXT_FONT_SIZE * SCORELESS_CLAIM_TEXT_SCALE
			: CLAIM_TEXT_FONT_SIZE,
		content: claim.displayContent,
		lineHeight: CLAIM_TEXT_LINE_HEIGHT,
		textAreaHeight: options.claimHeight
			- CLAIM_CARD_PADDING_TOP
			- CLAIM_CARD_PADDING_BOTTOM
			- (showScore ? SCORE_GROUP_HEIGHT : 0),
		textAreaWidth: options.claimWidth - (CLAIM_CARD_PADDING_X * 2),
	});
}

function resolveSingleLevelOpacities(level: number): number[] {
	return Array.from({ length: level + 1 }, (_, index) => index === level ? 1 : 0);
}

const rootStyle: CSSProperties = {
	height: "100%",
	overflow: "hidden",
	width: "100%",
};

const svgStyle: CSSProperties = {
	display: "block",
	height: "100%",
	width: "100%",
};

const claimCardStyle: CSSProperties = {
	boxSizing: "border-box",
	color: COLORS.text,
	display: "flex",
	flexDirection: "column",
	fontFamily: '"Space Grotesk", "Bahnschrift", sans-serif',
	fontWeight: 650,
	justifyContent: "space-between",
	lineHeight: CLAIM_TEXT_LINE_HEIGHT,
	overflow: "hidden",
	padding: `${CLAIM_CARD_PADDING_TOP}px ${CLAIM_CARD_PADDING_X}px ${CLAIM_CARD_PADDING_BOTTOM}px`,
	transformOrigin: "top left",
};

const claimContentStyle: CSSProperties = {
	fontWeight: 600,
	position: "relative",
};

const claimTextLayerStyle: CSSProperties = {
	display: "-webkit-box",
	overflow: "hidden",
	WebkitBoxOrient: "vertical",
	WebkitLineClamp: 5,
};

const overlayClaimTextLayerStyle: CSSProperties = {
	left: 0,
	position: "absolute",
	top: 0,
	width: "100%",
};

const scoreGroupStyle: CSSProperties = {
	alignItems: "flex-start",
	display: "flex",
	flexDirection: "column",
	marginTop: 8,
};

const scoreStyle: CSSProperties = {
	fontSize: 32,
	fontVariantNumeric: "tabular-nums",
	fontWeight: 750,
	lineHeight: 0.92,
};

const scoreCaptionStyle: CSSProperties = {
	color: "#d1d5db",
	fontSize: 11,
	fontWeight: 600,
	lineHeight: 1,
	marginTop: 2,
};
