import { createRoot } from "react-dom/client";
import ResumeApp from "./ResumeApp.jsx";
import "../base.css";
import "./editor.css";
import "./paper.css";

createRoot(document.getElementById("root")).render(<ResumeApp />);
