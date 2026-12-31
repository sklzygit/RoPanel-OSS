import { createRoot } from "react-dom/client";
import App from "./App";
import "./i18n";
import "./index.css";
import "./porcelain.css";
import "./surfaces.css";
import "./panels.css";

createRoot(document.getElementById("root")!).render(<App />);
