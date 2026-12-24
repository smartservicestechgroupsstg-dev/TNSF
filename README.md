# TNSF Coimbatore — science education project
Independent district project adapted from the supplied ZIP, inspired by https://tnsf.co.in/. Not an official district website without authorization. State contact information is retained as state contact; replace with verified district details before publishing. No official store checkout or district registration integration is implemented.

## Windows / VS Code setup
1. Install Node.js 22 LTS, npm, Docker Desktop, and PostgreSQL 16 support through Docker. Extract this archive and open the folder containing this README in VS Code.
2. In PowerShell run `Copy-Item backend/.env.example backend/.env`. Set `DATABASE_URL` in `backend/.env` to your local PostgreSQL connection (URL-encode special characters in the password), and set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (14+ characters), and `JWT_SECRET` (32+ characters). Generate a secret using `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Never publish `.env`.
3. Set `$env:POSTGRES_PASSWORD` in PowerShell and start PostgreSQL with `docker compose -f database/postgres/docker-compose.yml up -d`. Run `npm run setup`, then `npm run seed:admin`. Optionally run `npm run seed:demo` for sample content only.
4. Open two terminals in the project root: run `npm run api` in one and `npm run frontend` in the other. API health: http://localhost:8000/api/health (`dbConnected` should be true). Public: http://localhost:5173. Admin: http://localhost:5173/admin. Login with your configured admin credentials.
For a containerized API instead of `npm run api`, set `$env:DATABASE_URL = "postgresql://tnsf:$([uri]::EscapeDataString($env:POSTGRES_PASSWORD))@postgres:5432/tnsf"` in the Docker terminal and run `docker compose up -d --build`. Do not run both API modes at once.
5. Run `npm test` and `npm run build`. Production frontend output: `frontend/dist`. Set `VITE_API_BASE` to the deployed API URL ending in `/api` before building the frontend, set backend CORS URLs to the same deployed frontend origin (no `/admin` path), use HTTPS, secure PostgreSQL and persistent uploads.

## Online originality check for student journals

Add `QUETEXT_API_KEY=your_key` to backend/.env and restart the backend. Create the key in Quetext under Account → API Keys. The subscription's word quota applies. The new release uses Quetext as the sole external plagiarism service.

Student submission sends the title plus the full abstract and manuscript to Quetext after local checks pass. Only a completed report with an empty match list and a zero or null score allows the submission to be saved for admin approval. Any match or positive similarity score blocks submission. A provider failure or pending report keeps the article unsubmitted. For a pending scan, wait ten seconds and click Check and submit for approval again with the same text. The backend stores the report ID for seven days so retries can resume it. Quetext's score indicates textual similarity. It does not establish authorship.

## Student submission — check and submit for admin approval

1. Sign in as a student. Open **Journals → Submit a journal article for approval**. Enter the title and abstract, then paste the manuscript or import a UTF-8 `.txt` file. Click **Check and submit for approval**. Manuscripts need at least 40 words and can contain up to 100,000 characters.
2. The backend checks the supplied dictionary and compares the writing with published journal articles, approved posts, video metadata and visible comments in this installation. Five consecutive matching words, or a complete repeated short field with fewer than five words, trigger a rejection. This is a local text-overlap rule. Quotations and common phrases can match, and paraphrases and sources outside the archive can be missed.
3. A blocking result shows the field or matching source. Edit the draft and resubmit. A clean article is saved as **pending_approval** with the signed-in member as author and is not yet visible on the public site. An administrator, super admin or editor approves or rejects it from **Admin Dashboard → Journal Approvals**. Approved articles are published with the member as author; rejected articles stay hidden and record the review note. Student journal publication requires the Quetext service described above before the approval step.
4. Community posts, comments and video titles/descriptions use the same word and overlap checks. Video files and links auto-publish when their text passes. The checker does not analyze footage, spoken audio or external pages. Unreadable sources or a database failure prevent publication until a retry succeeds.
5. To update an existing installation, keep your existing backend/.env, PostgreSQL data volume and upload storage. Extract this release into a new folder, copy your existing environment settings, install the dependencies and restart both services. Existing posts that already await approval are not bulk-published.

## Admin-managed public content

Administrators, super admins and editors can manage the following from the Admin Dashboard. Public pages only show records with status `published`.

- **Programs & Projects** tab: create science programs (title, category, summary, description, location, start/end dates, registration URL, cover image and PDF/DOC/DOCX/TXT brochure upload up to 15 MB) and student projects (students, school, district, class/grade, category, mentor, year, summary, description, cover image and project file up to 15 MB). Public: **Programs** and **Projects** pages, plus highlights on the homepage.
- **Press Releases** tab: create press releases with a unique lowercase slug, publication date/time, category, location, summary, body, cover image and PDF attachment. Public: **Press Releases** page with full-release detail view; published releases also feed the scrolling ticker.
- **Homepage & Academy** tab: manage the homepage **history timeline** entries, **members** directory, **Dr. Anu Keerthana Academy** government-exam profile (also shown on **Jobs & Exams**), and custom **scrolling ticker headlines**. Ticker headlines are combined with published press releases, science feed items and notifications.
- **Journal Approvals** tab: review pending member journal submissions, view the manuscript, then approve and publish or reject with a note. Overview shows pending counts.
- Public **Home** includes the history timeline, members, activity highlights, and **Latest Scientific Happenings Around the World** with global science source links. Uploaded files are stored under `backend/uploads` and served from `/uploads`.

Run `npm run seed:demo` to optionally load clearly labelled sample programs, projects, press releases, timeline/members and ticker headlines for local verification; replace all sample content with verified TNSF records before launch.

## Journal plagiarism check — Tanglish guide

1. Admin dashboard-la **Articles & Issues** open pannu. Article title, abstract, full manuscript text fill pannu.
2. **Check manuscript overlap** click pannu. Manuscript text screening form-ku varum. **Run screening** click pannu. Minimum 40 words venum. **Return to article form** click pannina previous form values irukkum.
3. Already saved article-na **Originality Screening → Manuscript source** dropdown-la article select pannu. Full text irundha adhaiyum, illaina abstract-aiyum compare pannum. Article thannaiye compare pannaadhu. Recent articles-ku Overview-la **Check overlap** shortcut irukku.
4. Report-la manuscript coverage, matched word count, checked source count, source links, matching passages paakalaam. **100 words-la 20 words match** aana **20% coverage**. Orey words rendu source-la match aanaalum overall count-la once dhaan serum. Source link pudhu tab-la open aagum.
5. Archive-la published articles irukkanum. Most recent 5,000 published articles varaikkum check pannum. Minimum five consecutive matching words thevai. Top ten sources, ovvoru source-kum maximum three passage examples kaattum. Quotation, citation, common phrase ellam match aagalaam. Editor evidence paarthu publication decision edukkanum. Internet-wide search, external journal-directory links, PDF/DOCX extraction indha check-la cover aagaadhu.

Local archive screening runs without a key. Editors can select Include a Quetext plagiarism report to send the manuscript for external checking. Run screening again to resume a pending report.

## Architecture
Single React/Vite frontend (5173), public at / and admin at /admin -> Express API (8000) -> PostgreSQL 16. Admin screening -> local comparison -> optional Quetext scan -> report. Existing roles, journal articles, posts, videos, contests, opportunities, live sessions retained. Public and admin modules live in frontend/src/public and frontend/src/admin with separate styles loaded only for their respective routes. Both share a single package, Vite server and production build. Configure SPA fallback to index.html for /admin and /article/* on your hosting service. Netlify and Vercel fallback files are included.

## Docker alternative
After setting backend/.env, `$env:POSTGRES_PASSWORD`, and the escaped Docker `$env:DATABASE_URL`, run `docker compose -f database/postgres/docker-compose.yml up -d` to start PostgreSQL, then `docker compose up -d --build` to start the API; `docker compose exec api node src/scripts/seedAdmin.js` seeds admin. Run the frontend dev server locally after npm setup. Docker uses persistent volumes. Do not expose PostgreSQL publicly.

## Member uploads and access

Visitors can read published content. Sign in to submit a video file (MP4, WebM or Ogg, up to 25 MB), share a video link, post, comment, report, react, vote or register for a session. The API checks the active account before processing a video file and takes contributor details from that account. Member journal articles wait for admin approval before publishing; posts, comments and video submissions publish immediately after the server checks them. Previously queued items keep their review status. Staff can still act on reports. Successful logout revokes the current session on the server.

## Local verification and deployment

Run `npm test` after installing dependencies. The suite covers guest access, profanity filtering and originality screening. The upload and login flow should be verified locally against PostgreSQL and Chromium before production cutover. Frontend dependencies retain their lockfile; backend dependencies are installed from package.json and npm recreates the backend lockfile during setup. For a separate production API, set VITE_API_BASE in frontend/.env before building and configure persistent storage for backend uploads. Password reset and verification emails still need a mail provider for production delivery.

## Automatic profanity removal

The server rejects member submissions containing a blocked word before publication. Profile bios and separate staff editorial forms retain their existing cleanup behavior. Your uploaded dictionary is included at `backend/src/data/badwords.json`. It has 386 English, 317 Tamil and 374 Tanglish entries. The backend loads all three lists alongside the built-in words at startup. To edit the list, keep the JSON format and restart the API. Entries apply as complete words or phrases, ignoring case. The supplied list includes standalone letters such as L and W, which can also occur as scientific units. Review the list for your journal before using it on manuscripts. On staff forms using automatic cleanup, users receive a removal notice when words are removed. Configure `MODERATION_EXTRA_WORDS` in `backend/.env` with comma-separated additional words and restart the backend. No LLM key is needed. Authentication credentials, URLs and identifiers are untouched. Existing database records, uploaded media/PDF contents, unlisted variants and contextual harassment are not automatically cleaned. Whole-word matching reduces but does not eliminate false positives; editors should review scientific quotations. Run `npm test` for offline tests.
