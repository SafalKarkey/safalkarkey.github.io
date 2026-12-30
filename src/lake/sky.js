/* Where the sun, the moon and the stars are above Kathmandu. Short forms of the formulas in Meeus, "Astronomical
   Algorithms": good to about a tenth of a degree for the sun and half a degree for the moon. */
import { LAT0, LON0 } from "./geo.js";

const R = Math.PI / 180;
const sin = (d) => Math.sin(d * R);
const cos = (d) => Math.cos(d * R);

const centuries = (ms) => (ms / 86400000 + 2440587.5 - 2451545) / 36525;

// Turns equatorial coordinates into [east, up, south], for the time `ms`
export function skyMatrix(ms) {
    const T = centuries(ms);
    const lst = (280.46061837 + 360.98564736629 * T * 36525 + LON0) % 360;
    const [sl, cl, sp, cp] = [sin(lst), cos(lst), sin(LAT0), cos(LAT0)];
    // rows: east, up, south; columns: x to the equinox, y, z to the pole
    return [-sl, cl, 0, cp * cl, cp * sl, sp, sp * cl, sp * sl, -cp];
}
const turn = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];

function equatorial(lon, lat, T) {
    const e = 23.4393 - 0.013 * T;
    const [x, y, z] = [cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)];
    return [x, y * cos(e) - z * sin(e), y * sin(e) + z * cos(e)];
}

export function sunMoon(ms) {
    const T = centuries(ms);
    const m = skyMatrix(ms);
    const M = 357.52911 + 35999.05029 * T;
    const sunLon = 280.46646 + 36000.76983 * T + (1.914602 - 0.004817 * T) * sin(M) + 0.019993 * sin(2 * M);
    const L = 218.3164477 + 481267.88123421 * T;
    const D = 297.8501921 + 445267.1114034 * T;
    const N = 134.9633964 + 477198.8675055 * T;
    const F = 93.272095 + 483202.0175233 * T;
    const lon = L + 6.289 * sin(N) + 1.274 * sin(2 * D - N) + 0.658 * sin(2 * D) + 0.214 * sin(2 * N) - 0.186 * sin(M) - 0.114 * sin(2 * F)
        + 0.059 * sin(2 * D - 2 * N) + 0.057 * sin(2 * D - M - N) + 0.053 * sin(2 * D + N) + 0.046 * sin(2 * D - M);
    const lat = 5.128 * sin(F) + 0.281 * sin(N + F) + 0.278 * sin(N - F) + 0.173 * sin(2 * D - F);
    const sun = turn(m, equatorial(sunLon, 0, T));
    const moon = turn(m, equatorial(lon, lat, T));
    moon[1] -= 0.0166 * Math.hypot(moon[0], moon[2]); // parallax: we stand on the surface, not at the centre
    const l = Math.hypot(...moon);
    const elongation = Math.acos(Math.max(-1, Math.min(1, cos(lat) * cos(lon - sunLon))));
    return { sun, moon: moon.map((v) => v / l), lit: (1 - Math.cos(elongation)) / 2, waxing: sin(lon - sunLon) > 0, matrix: m };
}

/* Time in Kathmandu, which is 5 hours and 45 minutes ahead of UTC all year. */
const NPT = 345 * 60000;
export const hourOf = (ms) => ((ms + NPT) % 86400000) / 3600000;
export const atHour = (ms, hour) => ms - ((ms + NPT) % 86400000) + hour * 3600000;
export const clockText = (hour) => {
    const m = Math.floor(hour * 60 + 1e-6) % 1440;
    return `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
};
