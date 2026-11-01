import type { DebateGraphProps } from "@reasontracker/components";
import { DebateAnimationSurface } from "./DebateAnimationSurface";
import type {
	CameraBounds,
	CompiledEpisodeScript,
	GraphPlayback,
} from "../episode-script/compileEpisodeScript";
import { resolveScreenFillFrame } from "../episode-script/resolveGraphPlayback";

const SCREEN_FILL_STYLE = {
	inset: 0,
	pointerEvents: "none",
	position: "absolute",
	zIndex: 2,
} as const;

export function ScreenFillClaim({
	cameraBounds,
	claimTextOpacities,
	episode,
	playback,
}: {
	cameraBounds: CameraBounds
	claimTextOpacities: DebateGraphProps["claimTextOpacities"]
	episode: CompiledEpisodeScript
	playback: GraphPlayback
}) {
	const isolatedFrame = resolveScreenFillFrame({ cameraBounds, episode, playback });
	if (!isolatedFrame) {
		return null;
	}
	const renderBounds = {
		height: episode.composition.height,
		minX: 0,
		minY: 0,
		width: episode.composition.width,
	};

	return (
		<div style={SCREEN_FILL_STYLE}>
			<DebateAnimationSurface
				claimScoreVisibility={playback.animation.claimScoreVisibility}
				claimTextOpacities={claimTextOpacities}
				claimTextReveals={episode.claimTextReveals}
				frameOverride={isolatedFrame}
				hideScores={playback.animation.hideScores}
				plan={playback.animation.plan}
				renderBounds={renderBounds}
				stepProgress={0}
				viewScale={1}
			/>
		</div>
	);
}
