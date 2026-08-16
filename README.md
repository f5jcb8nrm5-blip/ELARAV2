# Elara — employee scheduling

Elara is a Vite + React + Supabase scheduling app built around this workflow:

1. Owner signs up / signs in.
2. Owner creates a company.
3. Elara generates a company join code.
4. Employees create accounts and join with that code.
5. Employees submit recurring weekly availability.
6. Owners see availability while creating shifts.
7. Owners publish the weekly schedule.
8. Employees see their published shifts.

## Deploy / upgrade (no Terminal required)

### 1. Supabase
Open your Supabase project → SQL Editor → New query. Paste the full contents of `supabase.sql` and click Run.

**Important:** this V2 SQL replaces the original prototype scheduling tables.

In Authentication → Sign In / Providers → Email, make sure Email is enabled. If email confirmation is enabled, new users must confirm their email before signing in.

### 2. Vercel environment variables
Elara supports either naming style for the frontend key:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY` (recommended) OR `VITE_SUPABASE_ANON_KEY`

Never put the Supabase secret/service-role key in Vercel frontend variables.

### 3. GitHub
Replace the existing files in the GitHub repository with this version, preserving:

- `index.html`
- `package.json`
- `src/main.jsx`
- `src/styles.css`
- `supabase.sql`

Vercel automatically redeploys when the GitHub `main` branch changes.

## Roles

### Owner
- Create company
- Copy employee join code
- View team roster
- View all employee availability
- Add/edit/delete shifts
- Publish/unpublish weekly schedule
- Export weekly schedule CSV
- Change company name/timezone

### Employee
- Join company by code
- Submit/update weekly availability
- View published shifts for themselves

## Security
Supabase Row Level Security (RLS) keeps data scoped to company membership. Owners can mutate schedules. Employees can update only their own availability.
