# Graph Viewer

The graph viewer loads a debate in the browser, recalculates its scores, and displays the engine's graph layout with the video scoreboard. Zoom controls and scrolling or dragging navigate the graph.

From `Documents/technical/Software`, run:

```powershell
vp run -F @reasontracker/graph-viewer dev
```

Open the URL printed by Vite. Upload a JSON file or paste JSON into the editor and select **Display graph**. The input may be a CLI `graph.json` object containing `debateCore`, or a `debateCore` object directly. Saved scores are ignored. Invalid input leaves the previous graph in place and reports the error.

To open a local file automatically, set an absolute path before starting the development server:

```powershell
$env:REASONTRACKER_DEBATE = 'C:\path\to\graph.json'
vp run -F @reasontracker/graph-viewer dev
```

The local Vite server reads the configured file when the page loads. Remove the environment variable to start without it. Uploaded and pasted content is processed in the browser and is not sent to a server. Remote images in claim content are blocked; links may navigate away if selected.

Build static files with `vp run -F @reasontracker/graph-viewer build`. The generated `dist` can be served as a static site; the local-file environment variable is only available to the development server.
