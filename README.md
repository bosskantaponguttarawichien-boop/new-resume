# Resume

Personal resume editor, in Thai and English, behind a PIN.

```bash
pnpm set-pin    # once: choose the PIN for this computer
pnpm dev        # http://localhost:3000
pnpm test       # pagination, editing and saving rules
pnpm test:e2e   # builds the app, checks the PIN, the editor and the PDF (needs Google Chrome)
```

## Where the resume is stored

`resume-th.json` and `resume-en.json` hold the text, including contact details. They are in
`content/` on this computer and in a private Vercel Blob store when deployed. `content/` is
ignored by Git and Vercel, so keep your own backup of it. A missing language opens the new-draft screen. The examples in `samples/` are used by the tests.

## Editing and saving

- Use the section form on any device. A mouse and a window at least 900 px wide also enable direct editing on the page.
- Changes are kept in the browser at once, and sent to the server 30 seconds after typing stops, with the save button or Ctrl/Cmd+S, or when the page closes. The free Blob plan allows about 2,000 writes a month, so do not save more often.
- Each save names the version it started from. When another device saved in between, the app asks which one to keep.

The lower-right controls zoom the on-screen pages relative to their fitted size. Click the percentage to fit them again. PDF export always uses A4.

## Themes

Choose the theme in the document sidebar, or in the toolbar menu on a touch device or narrow window. The choice is shared by both languages and all devices
(`settings.json`, next to the resumes). Text is edited on the plain page. In the other themes, click a
text to go to it there; on wide screens both show side by side.

The photo is cropped on the device, and only the cropped part is stored (`photo.json`, as private as
the resumes). Without one, its place is left empty in the PDF.

Document typography and photo placement are saved with each language. Use รูปแบบเอกสาร to adjust them while viewing the A4 pages.

## Backup

สำรอง in the toolbar menu saves both resumes, the theme and the photo to one file, and brings them
back from it. The file is not encrypted.

## Installed app and offline use

`public/sw.js` keeps the pages on each device after the PIN, so the app opens without internet. The
kept pages go away when the device is locked, when its session has ended, or after 30 days. The app
icon is `src/app/icon.svg`; the PNG files in `public/icons/` and `src/app/` are made from it.

## Deploying

Pushing to `main` deploys to production. This repository is public: never commit resume content.

- The Blob store is connected to production only, so preview deployments cannot show the resume.
- `pnpm set-pin --vercel` changes the PIN of the deployed app, from the next deployment on.
- Set up once in the Vercel Firewall: rate limit the path `/api/session` to 5 requests per 10 minutes per IP address.

## Notes

- `font-feature-settings: "ccmp" 0` in `globals.css` keeps Thai tone marks in text copied from the PDF.
- Changing the PIN signs every device out.
