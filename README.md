# Elara V4

Elara is a multi-company, multi-location employee scheduling app built with React/Vite and Supabase.

## What V4 adds

- One Elara account can belong to multiple companies.
- An account can be an owner in one company and an employee in another.
- Each company has one owner, a company join key, and multiple locations.
- Employees join a company with the join key and can join additional companies later.
- Employee availability is company-specific.
- Owners can add/archive locations and assign employees to locations.
- Owners build weekly schedules with employee availability visible.
- Shifts are assigned to a specific location.
- Weekly schedules can be published/unpublished.
- Employees only see their own shifts after a week is published.
- Owners have a read-only Final Schedule view with Week, Biweekly, and Month options plus location filtering.

## Existing Elara V2 deployment (recommended path)

1. In Supabase open SQL Editor -> New query.
2. Copy all of `upgrade-from-v2.sql`, paste it, and Run it once.
3. In GitHub replace these files with the V4 copies:
   - `src/main.jsx`
   - `src/styles.css`
   - `index.html`
   - `package.json`
   - `README.md`
4. Commit to `main`.
5. Vercel will redeploy automatically.
6. Do not change your existing Vercel environment variables.

The migration preserves existing companies, employees, availability, and shifts. Existing text-based shift locations are converted into location records. Existing employees are initially assigned to all active locations in their company so the owner can refine assignments afterward.

## Fresh install

For a brand-new Supabase project, run `supabase.sql` instead of the upgrade migration.

Required Vercel environment variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (or `VITE_SUPABASE_PUBLISHABLE_KEY`)

## Auth redirect

In Supabase -> Authentication -> URL Configuration, set the Site URL to the live Vercel URL and add the same live URL under Redirect URLs. Elara also passes `window.location.origin` as the email confirmation redirect.

## Build verification

The JSX source was syntax-checked with the TypeScript compiler in this environment. A full local npm/Vite build could not be completed because package installation timed out in the execution environment; Vercel will perform the normal install/build when the GitHub commit is deployed.
