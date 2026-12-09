# Layout

This folder owns presentation-graph expansion, scoring projection, and debate-frame layout.

## Main Entrypoints

- `buildPresentationGraphFromDebateCore.ts`
- `resolvePresentationMath.ts`
- `buildDebateFrame.ts`

Layout consumes debate state and scoring results and returns occurrence-keyed scalar frames for the animation planner. It uses low-level [Geometry](../geometry/📌README.md) primitives; renderer-independent scene shapes are resolved by [Scene Geometry](../scene-geometry/📌README.md).

The scale, lane, and delivery-aggregator rules are defined in the [Debate Animation Data Model](../../../design/debate-animation-data-model.md).

## Packing Trace

`buildDebateFrame` appends a `PackingTrace` (see `PackingTrace.ts`) to its optional `packingTrace` argument; it collects nothing when the argument is absent. Each packed column lists, per child claim, its preferred and packed centers, the required distance from the previous child, and the binding slice pair that set that distance, with the owning claim and part (`claim`, `aggregator`, or `connector`). Coordinates are absolute scene coordinates, so the trace lines up with the returned frame.

To debug a packing gap, rebuild the frame with a collector and inspect the binding slices for the child below the gap:

```ts
const packingTrace: PackingTrace = { columns: [] };
buildDebateFrame({ debateCore, options: resolvePlannerOptions(), origin, packingTrace, resolvedMath: resolvePresentationMath(debateCore) });
```

<!-- autonav:start -->
<!-- autonav:end -->
