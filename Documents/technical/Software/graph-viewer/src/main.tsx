import { createRoot } from "react-dom/client";
import "@reasontracker/components/brand.css";
import { App } from "./App";
import "./style.css";

const root = document.getElementById("root");
if (!root) throw new Error("Viewer root element is missing.");
createRoot(root).render(<App />);
