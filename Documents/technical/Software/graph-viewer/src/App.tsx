import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { GraphCanvas } from "./GraphCanvas";
import { loadGraph, type ViewerGraph } from "./graphData";

declare const __CONFIGURED_DEBATE__: boolean;

export function App() {
  const [text, setText] = useState("");
  const [graph, setGraph] = useState<ViewerGraph | null>(null);
  const [error, setError] = useState<{ message: string; input: boolean } | null>(null);
  const loadSequence = useRef(0);
  const editor = useRef<HTMLTextAreaElement>(null);

  function displayGraph(contents: string) {
    try {
      const next = loadGraph(contents);
      setGraph(next);
      setError(null);
      return true;
    } catch (failure) {
      setError({ message: failure instanceof Error ? failure.message : String(failure), input: true });
      return false;
    }
  }

  useEffect(() => {
    if (!__CONFIGURED_DEBATE__) return;
    const sequence = ++loadSequence.current;
    const controller = new AbortController();
    void fetch("./__configured-debate", { signal: controller.signal })
      .then(async (response) => {
        const contents = await response.text();
        if (!response.ok) throw new Error(`Could not read the configured file: ${contents}`);
        if (sequence !== loadSequence.current) return;
        setText(contents);
        displayGraph(contents);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted && sequence === loadSequence.current) {
          setError({ message: failure instanceof Error ? failure.message : String(failure), input: false });
        }
      });
    return () => controller.abort();
  }, []);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const sequence = ++loadSequence.current;
    try {
      const contents = await file.text();
      if (sequence !== loadSequence.current) return;
      setText(contents);
      displayGraph(contents);
    } catch (failure) {
      if (sequence === loadSequence.current) {
        setError({ message: `Could not read ${file.name}: ${failure instanceof Error ? failure.message : String(failure)}`, input: false });
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ++loadSequence.current;
    if (!displayGraph(text)) editor.current?.focus();
  }

  return (
    <main>
      <header className="page-header">
        <div>
          <h1>Graph viewer</h1>
        </div>
      </header>
      <section className="input-panel" aria-labelledby="input-heading">
        <h2 id="input-heading">Load a debate</h2>
        <p>Choose a JSON file or paste JSON below.</p>
        <label htmlFor="debate-file">JSON file</label>
        <input id="debate-file" type="file" accept=".json,application/json" onChange={handleFile} />
        <form onSubmit={handleSubmit}>
          <label htmlFor="debate-json">Debate JSON</label>
          <textarea
            ref={editor}
            id="debate-json"
            spellCheck={false}
            value={text}
            aria-invalid={Boolean(error?.input)}
            aria-describedby={error?.input ? "load-error" : undefined}
            onChange={(event) => {
              ++loadSequence.current;
              setText(event.target.value);
              setError(null);
            }}
          />
          <button type="submit">Display graph</button>
        </form>
        <p id="load-error" className="error" role="alert">{error && `Error: ${error.message}`}</p>
      </section>
      {graph && (
        <section className="explorer" aria-label="Debate graph">
          <GraphCanvas graph={graph} />
        </section>
      )}
    </main>
  );
}
