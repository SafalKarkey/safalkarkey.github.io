import "../base.css";
import "./blog.css";

document.getElementById("theme").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
        localStorage.setItem("portfolio-mode", next);
    } catch {
        // Storage can be blocked; the choice then lasts for this visit.
    }
});
