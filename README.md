# Safal Karki | Portfolio

Personal portfolio, built with React and Vite. The illustrated range in the hero is generated in
`src/components/Scene.jsx`; page content lives in `src/data.js` and `src/App.jsx`.

## Live site

[safalkarki7.com.np](https://safalkarki7.com.np)

## Resume builder

[safalkarki7.com.np/resume](https://safalkarki7.com.np/resume) builds and prints resumes. It is a separate page
(`resume.html`, `src/resume/`) with no backend: resumes stay in the visitor's browser and move between devices as
exported JSON files. Existing PDF resumes can be imported too; PDF.js reads them in the browser (`pdfText.js`,
`pdfParse.js`). Styles shared with the portfolio live in `src/base.css`.

## The lake that became Kathmandu

[safalkarki7.com.np/lake](https://safalkarki7.com.np/lake) tells the legend of Manjushri on the real terrain of the valley
(`lake.html`, `src/lake/`). It is plain WebGL 2 with no library. The data in `public/lake/` is prepared from open sources:

- photographs of the city: Maxar Open Data Program, April 2023 and early 2024 (CC BY-NC 4.0, so not for commercial use)
- wider ground colours: Sentinel-2 scenes from October to December
- heights: Copernicus DEM (30 m and 90 m), with buildings and trees taken out
- buildings, roads and rivers: OpenStreetMap (© contributors, ODbL)
- building heights: Google Open Buildings 2.5D (CC BY 4.0), corrected against heights in OpenStreetMap
- trees: Meta and WRI canopy height (CC BY 4.0)
- stars: HYG database (CC BY-SA 4.0); brick and plaster: ambientCG (CC0)

`public/lake/near/` holds what is fetched only close up: the aerial map in tiles, building outlines, roads and trees, listed
in `index.json`. `render.js` draws each frame, `near.js` streams the close-up data, `shaders/` holds the GLSL and `main.js`
runs the story and the controls.

## Blog

[safalkarki7.com.np/blog](https://safalkarki7.com.np/blog) is served by one Cloudflare Pages Function,
`functions/blog/[[path]].ts`, which reads published posts from a D1 database and fills the page built from
`blog/shell.html` (styles in `src/blog/`). There is no sign-in and nothing is written here: posts and images are managed
in the admin panel, a separate repository that also owns the database tables.

Images are served from `media.safalkarki7.com.np`. The page's Content-Security-Policy blocks images from other sites.

`wrangler.jsonc` holds the settings of the Pages project, so they cannot be edited in the Cloudflare dashboard.

## Local development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```

`/blog` and `/ip` need Cloudflare's runtime. To run them with the admin panel's invented posts:

```bash
npm run build
npx wrangler pages dev dist --persist-to <admin panel folder>/.wrangler/seed
```
