/* Which graphics chip the browser gave us. A page can ask for the fast one but not insist: Windows decides, and does
   not say whether there is another. So all we can do is notice the slow one and explain how to change it. */
const SOFTWARE = /Basic Render|SwiftShader|llvmpipe/i;
const BUILT_IN = /Intel|UHD|Iris|Vega|Radeon(\(TM\))? (\d{3}M|Graphics)/i;
const CARD = /Arc(\(TM\))? [AB]\d{3}|RX Vega (56|64)/i; // sold as cards, though their names look built in
const KEY = "lake-graphics-hint";

export function graphics(gl) {
    const info = gl.getExtension("WEBGL_debug_renderer_info"), name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    return SOFTWARE.test(name) ? "software" : BUILT_IN.test(name) && !CARD.test(name) ? "built-in" : "card";
}

export function hint(kind) {
    const agent = navigator.userAgent, windows = /Windows/.test(agent), linux = /Linux/.test(agent) && !/Android/.test(agent);
    // phones have one chip, and a Mac changes over by itself
    if (kind === "card" || !(windows || linux)) return;
    try { if (localStorage.getItem(KEY) === kind) return; } catch { /* storage is off: show it */ }
    const browser = /Edg\//.test(agent) ? "Microsoft Edge" : /Firefox\//.test(agent) ? "Firefox" : /OPR\//.test(agent) ? "Opera" : /Chrome\//.test(agent) ? "your browser (such as Chrome)" : "your browser";
    const [title, text] = kind === "software"
        ? ["Graphics acceleration is off", "The valley is being drawn without a graphics chip, so it will be slow. Turn on graphics acceleration in the browser's settings, then restart the browser."]
        : ["Using built-in graphics", windows
            ? `If this computer also has a graphics card, the valley will run better on it. In Windows, open Settings > System > Display > Graphics, add ${browser} and choose High performance. Then restart the browser.`
            : "If this computer also has a graphics card, the valley will run better on it. Start the browser on that card, then open this page again."];
    const el = document.getElementById("graphics");
    el.querySelector("b").textContent = title;
    el.querySelector("p").textContent = text;
    el.querySelector("button").addEventListener("click", () => {
        el.hidden = true;
        document.getElementById("view").focus({ preventScroll: true });
        try { localStorage.setItem(KEY, kind); } catch { /* it will show again next time */ }
    });
    el.hidden = false;
}
