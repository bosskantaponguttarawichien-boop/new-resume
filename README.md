# Resume

Personal resume editor, in Thai and English, behind a PIN.

```bash
pnpm set-pin    # once: choose the PIN for this computer
pnpm dev        # http://localhost:3000
pnpm test       # pagination rules
pnpm test:e2e   # builds the app, checks the PIN and the PDF (needs Google Chrome)
```

## Where the resume is stored

`resume-th.json` and `resume-en.json` hold the text, including contact details. They are in
`content/` on this computer and in a private Vercel Blob store when deployed. `content/` is
ignored by Git and Vercel, so keep your own backup of it.

## Deploying

Pushing to `main` deploys to production. This repository is public: never commit resume content.

- The Blob store is connected to production only, so preview deployments cannot show the resume.
- `pnpm set-pin --vercel` changes the PIN of the deployed app, from the next deployment on.
- Set up once in the Vercel Firewall: rate limit the path `/api/session` to 5 requests per 10 minutes per IP address.

## Notes

- `font-feature-settings: "ccmp" 0` in `globals.css` keeps Thai tone marks in text copied from the PDF.
- Changing the PIN signs every device out.
