# Architecture

A quick tour of how drawing works.

The map itself is just a JSON object (a `MetroMap`) in `packages/core`. The screen is a view over that object. If you change the screen logic, the file format does not change, and vice versa.

How a line gets on screen:

1. `core` holds stations, lines, labels, style.
2. The canvas is plain SVG. Pan/zoom is a transform on the group, so panning just moves the group.
3. Each line segment becomes a path. Corners are rounded by inserting a short quadratic curve at each vertex.
4. Stations are circles (normal), two circles (interchange), or squares (terminus).
5. Labels sit where `labelAnchor` says, using the same offset math as the export.
6. Export calls `renderer.toSVGString`, which uses the same geometry as the canvas. One place to fix a drawing bug, not two.

Tools are a small state set: select, add station, connect, pan. That lives in the store. There is also an empty state (nothing on the map yet) and error toasts for bad files. You can hit every state in the editor.

Every edit is a command with an `apply` and a `revert`. The stack keeps undo/redo honest. Deleting a station also removes the segments that touched it, and undo puts those back.

Zoom is exponential so it feels even, and anchored to the cursor. Hit testing gets more forgiving when zoomed out so small stations are still clickable.

Journey preview and map check are pure functions in `core`. `findJourney` searches stations and lines for the shortest ride, counting transfers and walking links. `analyzeNetwork` reports unconnected stations, unnamed stops, empty lines, broken segments, overlapping stations, and split networks. The canvas draws the selected journey over the normal lines using the same chains and rounded paths. `renderer.toSVGString(map, { animate: true })` adds CSS keyframes for line draw-in and station pop-in, with a reduced-motion override.

Multi-station editing also keeps its geometry in `core` (`selection.ts`): `alignStationMoves`, `distributeStationMoves`, `duplicateStationSelection`, and `snapPositionsToGuides`. The store keeps `selectedStationIds` and uses `selectedStationId` as the primary station. Canvas gestures commit through `moveStationsCommand` or one map replacement, so a group drag, nudge, align, duplicate, or delete is a single undo step. Alignment guides run only while grid snap is off and snap the whole moving group to a nearby stationary station on either axis.
