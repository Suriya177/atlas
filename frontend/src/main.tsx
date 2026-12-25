import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadConfig } from "./config";
import "./styles.css";

const root = createRoot(document.getElementById("root")!);
loadConfig().then(
  () => root.render(<StrictMode><App /></StrictMode>),
  (error: Error) => root.render(<p>Could not start: {error.message}</p>),
);
