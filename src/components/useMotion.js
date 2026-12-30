import { useEffect } from "react";

const REVEAL = [
    ".band h2", ".about-text p", ".about figure", ".proton div > *", ".experience ol > li",
    ".skill-list article", ".synapse", ".project-grid article", ".contact-text > *",
].join(",");

/* Reveals content as it scrolls in, and rests every looping animation that is off screen.
   Nothing is hidden unless this has run, so the page still reads without it. */
export function useMotion() {
    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
        const root = document.documentElement;
        const items = [...document.querySelectorAll(REVEAL)];
        items.forEach((el) => {
            el.dataset.reveal = "";
        });
        root.classList.add("motion");

        const reveal = new IntersectionObserver((entries) => {
            entries.filter((e) => e.isIntersecting).forEach((e, i) => {
                e.target.style.setProperty("--wait", `${Math.min(i, 6) * 90}ms`);
                e.target.dataset.reveal = "in";
                reveal.unobserve(e.target);
            });
        }, { rootMargin: "0px 0px -8% 0px" });
        items.forEach((el) => reveal.observe(el));

        const rest = new IntersectionObserver((entries) => entries.forEach((e) => {
            e.target.toggleAttribute("data-rest", !e.isIntersecting);
        }));
        document.querySelectorAll(".hero, .band, .contact").forEach((el) => rest.observe(el));

        // Project pictures lean towards the cursor.
        const tilt = (e) => {
            if (e.pointerType !== "mouse") return;
            const shot = e.target.closest?.(".shot");
            if (!shot) return;
            const box = shot.getBoundingClientRect();
            shot.style.setProperty("--ry", `${((e.clientX - box.left) / box.width - 0.5) * 9}deg`);
            shot.style.setProperty("--rx", `${((e.clientY - box.top) / box.height - 0.5) * -9}deg`);
        };
        document.addEventListener("pointermove", tilt, { passive: true });

        return () => {
            reveal.disconnect();
            rest.disconnect();
            document.removeEventListener("pointermove", tilt);
            root.classList.remove("motion");
        };
    }, []);
}
