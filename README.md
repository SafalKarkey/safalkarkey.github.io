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
