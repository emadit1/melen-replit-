import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const root = document.getElementById("root");
if (root) {
  root.className = "min-h-dvh w-full";
}
createRoot(document.getElementById("root")!).render(<App />);
