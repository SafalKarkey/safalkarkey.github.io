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
