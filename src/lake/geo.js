/* Metres from a point near Patan: x to the east, y up, z to the south. */
export const LON0 = 85.33;
export const LAT0 = 27.69;
export const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180);
export const KY = 110850;
export const xz = (lon, lat) => [(lon - LON0) * KX, -(lat - LAT0) * KY];

const level = (file, W, S, E, N, w, h, quant) => {
    const [x, z] = xz(W, N);
    return { file, x, z, sx: (E - W) * KX, sz: (N - S) * KY, w, h, quant };
};
// Three nested maps: the valley at 19 m, the hills and nearest peaks at 100 m, the wider Himalaya at 330 m.
export const LEVELS = [
    level("inner", 85.16, 27.54, 85.56, 27.84, 2048, 1728, 0.25),
    level("mid", 84.7, 27.25, 86.3, 28.6, 1536, 1456, 4),
    level("outer", 84.05, 27.05, 87.55, 28.95, 1024, 632, 8),
];

// Where the detailed aerial map has photographs: west, north, east, south. Its files hold black or smeared pixels beyond.
export const PHOTO = [-3940, -10560, 15500, 10550];

/* The one gap in the rim below 1,400 m: the gorge by which the Bagmati leaves the valley. */
export const DAM = { at: xz(85.2706, 27.578), along: [0.66, 0.751] };
export const LAKE_TOP = 1400;
export const LAKE_LOW = 1240;

export const PLACES = [
    { id: "swayambhu", name: "Swayambhunath", deva: "स्वयम्भू", at: [85.29041, 27.71494], up: 24, view: [210, 335, 0.2] },
    { id: "boudha", name: "Boudhanath", deva: "बौद्धनाथ", at: [85.36198, 27.72147], up: 36, view: [215, 215, 0.24] },
    { id: "pashupati", name: "Pashupatinath", deva: "पशुपतिनाथ", at: [85.34866, 27.71048], up: 24, view: [260, 300, 0.3] },
    { id: "dharahara", name: "Dharahara", deva: "धरहरा", at: [85.31193, 27.70058], up: 72, view: [420, 20, 0.2] },
    { id: "kathmandu", name: "Kathmandu Durbar Square", deva: "हनुमान ढोका", at: [85.30716, 27.70432], up: 36, view: [230, 318, 0.36] },
    { id: "patan", name: "Patan Durbar Square", deva: "पाटन", at: [85.32528, 27.67342], up: 30, view: [165, 292, 0.34] },
    { id: "bhaktapur", name: "Bhaktapur", deva: "भक्तपुर", at: [85.42913, 27.67137], up: 30, view: [190, 305, 0.3] },
    { id: "chobhar", name: "Chobhar gorge", deva: "चोभार", at: [85.2953, 27.6662], up: 20, view: [1500, 25, 0.35] },
];

export const PEAKS = [
    ["Ganesh Himal", 85.1297, 28.3917, 7422], ["Langtang Lirung", 85.5171, 28.2561, 7234], ["Shishapangma", 85.7793, 28.3525, 8027],
    ["Dorje Lakpa", 85.779, 28.1739, 6966], ["Gauri Shankar", 86.3361, 27.9544, 7134], ["Cho Oyu", 86.6608, 28.0942, 8188],
    ["Sagarmatha", 86.925, 27.9881, 8849], ["Manaslu", 84.5597, 28.5494, 8163], ["Shivapuri", 85.3869, 27.8117, 2732], ["Phulchowki", 85.4052, 27.5712, 2782],
].map(([name, lon, lat, height]) => ({ name, height, at: xz(lon, lat) }));
