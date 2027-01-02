-- TNSF PostgreSQL schema foundation
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'student' CHECK (role IN ('student','teacher','researcher','educationalist','admin','super_admin','editor')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  email_verification_token_hash TEXT,
  profile_verified BOOLEAN NOT NULL DEFAULT FALSE,
  institution VARCHAR(200) NOT NULL DEFAULT '',
  district VARCHAR(120) NOT NULL DEFAULT '',
  bio VARCHAR(1000) NOT NULL DEFAULT '',
  qualifications VARCHAR(500) NOT NULL DEFAULT '',
  reset_password_token_hash TEXT,
  reset_password_expires_at TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS users_role_idx ON users(role);
CREATE INDEX IF NOT EXISTS users_active_idx ON users(active);
CREATE TABLE IF NOT EXISTS user_research_areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  research_area VARCHAR(80) NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(240) NOT NULL,
  magazine VARCHAR(120) NOT NULL DEFAULT 'TNSF E-Journal',
  volume INTEGER NOT NULL CHECK (volume > 0),
  issue_number INTEGER NOT NULL CHECK (issue_number > 0),
  year INTEGER NOT NULL CHECK (year BETWEEN 1900 AND 2200),
  published_at TIMESTAMPTZ,
  cover_image_url TEXT,
  pdf_url TEXT,
  description VARCHAR(3000),
  status VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(volume, issue_number, year)
);

CREATE TABLE IF NOT EXISTS articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_publication BOOLEAN NOT NULL DEFAULT FALSE,
  submission_key TEXT UNIQUE,
  title VARCHAR(300) NOT NULL,
  slug VARCHAR(300) NOT NULL UNIQUE,
  category VARCHAR(100) NOT NULL DEFAULT 'Science',
  abstract VARCHAR(10000) NOT NULL,
  issue_id UUID REFERENCES issues(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ,
  pdf_url TEXT,
  doi TEXT,
  license TEXT,
  full_text TEXT,
  manuscript_url TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending_approval','published','rejected','archived')),
  review_note VARCHAR(1000) NOT NULL DEFAULT '',
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS articles_status_published_idx ON articles(status, published_at DESC);
CREATE INDEX IF NOT EXISTS articles_category_idx ON articles(category);
CREATE INDEX IF NOT EXISTS articles_search_idx ON articles USING GIN (to_tsvector('english', coalesce(title,'') || ' ' || coalesce(abstract,'')));
CREATE TABLE IF NOT EXISTS article_authors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  affiliation TEXT,
  email TEXT,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS article_authors_article_idx ON article_authors(article_id, position);
CREATE TABLE IF NOT EXISTS article_keywords (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  keyword VARCHAR(80) NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS article_references (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id UUID NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  reference_text VARCHAR(1000) NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS community_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_key TEXT UNIQUE,
  title VARCHAR(240) NOT NULL,
  body VARCHAR(8000) NOT NULL,
  topic VARCHAR(80) NOT NULL DEFAULT 'General Science',
  author_id UUID REFERENCES users(id) ON DELETE SET NULL,
  author_name VARCHAR(120) NOT NULL,
  author_role VARCHAR(60) NOT NULL DEFAULT 'student',
  author_verified BOOLEAN NOT NULL DEFAULT FALSE,
  moderation_status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending','approved','rejected')),
  shares_count INTEGER NOT NULL DEFAULT 0 CHECK (shares_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS community_posts_moderation_idx ON community_posts(moderation_status, created_at DESC);
CREATE TABLE IF NOT EXISTS post_likes (
  post_id UUID NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  voter_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(post_id, voter_key)
);
CREATE TABLE IF NOT EXISTS post_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  author_name VARCHAR(120) NOT NULL,
  author_role VARCHAR(60) NOT NULL DEFAULT 'member',
  body VARCHAR(2000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS post_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  reported_by_name VARCHAR(120) NOT NULL DEFAULT 'Community Member',
  reason VARCHAR(500) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS science_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(300) NOT NULL,
  summary VARCHAR(3000) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT 'Research',
  publisher VARCHAR(180) NOT NULL,
  source_url VARCHAR(500) NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  trending BOOLEAN NOT NULL DEFAULT FALSE,
  is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS science_items_feed_idx ON science_items(category, published_at DESC);

CREATE TABLE IF NOT EXISTS opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(260) NOT NULL,
  organization VARCHAR(200) NOT NULL,
  type VARCHAR(40) NOT NULL DEFAULT 'Government Exam',
  eligibility VARCHAR(1000) NOT NULL,
  deadline TIMESTAMPTZ NOT NULL,
  location VARCHAR(160) NOT NULL DEFAULT 'India',
  apply_url VARCHAR(500) NOT NULL,
  summary VARCHAR(2000) NOT NULL DEFAULT '',
  is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS opportunities_deadline_idx ON opportunities(deadline);

CREATE TABLE IF NOT EXISTS journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(240) NOT NULL,
  publisher VARCHAR(200) NOT NULL,
  scope VARCHAR(32) NOT NULL DEFAULT 'Open-Access',
  discipline VARCHAR(120) NOT NULL DEFAULT 'Multidisciplinary Science',
  issn VARCHAR(50) NOT NULL DEFAULT '',
  access_type VARCHAR(100) NOT NULL DEFAULT 'Open Access',
  url VARCHAR(500) NOT NULL,
  description VARCHAR(1500) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS live_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(240) NOT NULL,
  speaker VARCHAR(160) NOT NULL,
  session_type VARCHAR(32) NOT NULL DEFAULT 'Live Webinar',
  scheduled_at TIMESTAMPTZ NOT NULL,
  stream_url VARCHAR(500) NOT NULL DEFAULT '',
  recording_url VARCHAR(500) NOT NULL DEFAULT '',
  description VARCHAR(2000) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS session_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
  member_id UUID REFERENCES users(id) ON DELETE CASCADE,
  name TEXT,
  email TEXT,
  role TEXT,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS session_registrations_session_idx ON session_registrations(session_id);

-- Add one-registration-per-member-per-session uniqueness.
ALTER TABLE session_registrations ADD COLUMN IF NOT EXISTS member_id UUID REFERENCES users(id) ON DELETE CASCADE;
UPDATE session_registrations r
   SET member_id = u.id
  FROM users u
 WHERE r.member_id IS NULL
   AND r.email IS NOT NULL
   AND lower(r.email) = lower(u.email);
-- Reconcile legacy duplicate registrations, keeping the earliest row per session/member.
DELETE FROM session_registrations
 WHERE id IN (
   SELECT id FROM (
     SELECT id,
            ROW_NUMBER() OVER (
              PARTITION BY session_id, member_id
              ORDER BY registered_at ASC, id ASC
            ) AS row_number
       FROM session_registrations
      WHERE member_id IS NOT NULL
   ) ranked
    WHERE row_number > 1
 );
CREATE UNIQUE INDEX IF NOT EXISTS session_registrations_session_member_key ON session_registrations(session_id, member_id);

CREATE TABLE IF NOT EXISTS contests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(220) NOT NULL,
  category VARCHAR(100) NOT NULL DEFAULT 'Science Experiments',
  rules VARCHAR(4000) NOT NULL,
  deadline TIMESTAMPTZ NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open','judging','completed')),
  winner_submission_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_key TEXT UNIQUE,
  title VARCHAR(200) NOT NULL,
  description VARCHAR(2000) NOT NULL DEFAULT '',
  category VARCHAR(100) NOT NULL DEFAULT 'Physics',
  creator_id UUID REFERENCES users(id) ON DELETE SET NULL,
  creator_name VARCHAR(120) NOT NULL,
  creator_role VARCHAR(60) NOT NULL DEFAULT 'educator',
  video_url VARCHAR(500) NOT NULL,
  storage_mode VARCHAR(16) NOT NULL DEFAULT 'external_url' CHECK (storage_mode IN ('external_url','uploaded_file')),
  moderation_status VARCHAR(16) NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('pending','approved','rejected')),
  likes_count INTEGER NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
  shares_count INTEGER NOT NULL DEFAULT 0 CHECK (shares_count >= 0),
  contest_id UUID REFERENCES contests(id) ON DELETE SET NULL,
  votes_count INTEGER NOT NULL DEFAULT 0 CHECK (votes_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE contests DROP CONSTRAINT IF EXISTS contests_winner_submission_fk;
ALTER TABLE contests ADD CONSTRAINT contests_winner_submission_fk
  FOREIGN KEY (winner_submission_id) REFERENCES videos(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS videos_moderation_idx ON videos(moderation_status, created_at DESC);
CREATE TABLE IF NOT EXISTS video_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id UUID NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  author_name VARCHAR(120) NOT NULL,
  author_role VARCHAR(60) NOT NULL DEFAULT 'member',
  body VARCHAR(2000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS video_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id UUID NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  reported_by_name VARCHAR(120) NOT NULL DEFAULT 'Community Member',
  reason VARCHAR(500) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS video_likes (
  video_id UUID NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  voter_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(video_id, voter_key)
);
CREATE TABLE IF NOT EXISTS contest_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contest_id UUID NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
  voter_fingerprint TEXT NOT NULL,
  video_id UUID REFERENCES videos(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(contest_id, voter_fingerprint)
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  message VARCHAR(1500) NOT NULL,
  audience_role VARCHAR(60) NOT NULL DEFAULT 'all',
  category VARCHAR(80) NOT NULL DEFAULT 'announcement',
  link_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS notifications_created_idx ON notifications(created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL DEFAULT 'system',
  actor_role VARCHAR(60) NOT NULL DEFAULT 'system',
  action VARCHAR(160) NOT NULL,
  target_type VARCHAR(80) NOT NULL,
  target_id TEXT NOT NULL DEFAULT '',
  details VARCHAR(1000) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS audit_logs_actor_created_idx ON audit_logs(actor_id, created_at DESC);

CREATE TABLE IF NOT EXISTS revoked_sessions (
  session_digest CHAR(64) PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS revoked_sessions_expiry_idx ON revoked_sessions(expires_at);

CREATE TABLE IF NOT EXISTS quetext_scans (
  content_hash CHAR(64) PRIMARY KEY,
  report_id TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS quetext_scans_expiry_idx ON quetext_scans(expires_at);

ALTER TABLE science_items DROP CONSTRAINT IF EXISTS science_items_category_check;
ALTER TABLE science_items ADD CONSTRAINT science_items_category_check
  CHECK (category IN ('Space & Astronomy','AI & Technology','Physics','Chemistry','Biology','Environment','Experiments','Research'));
ALTER TABLE opportunities DROP CONSTRAINT IF EXISTS opportunities_type_check;
ALTER TABLE opportunities ADD CONSTRAINT opportunities_type_check
  CHECK (type IN ('Government Job','Research Vacancy','Private Science Job','Internship','Fellowship','Scholarship','Government Exam'));
ALTER TABLE journal_entries DROP CONSTRAINT IF EXISTS journal_entries_scope_check;
ALTER TABLE journal_entries ADD CONSTRAINT journal_entries_scope_check
  CHECK (scope IN ('Indian','International','Open-Access','Research Report','Educational Resource'));
ALTER TABLE live_sessions DROP CONSTRAINT IF EXISTS live_sessions_session_type_check;
ALTER TABLE live_sessions ADD CONSTRAINT live_sessions_session_type_check
  CHECK (session_type IN ('Live Webinar','Science Seminar','Online Class','Recorded Session'));
ALTER TABLE articles DROP CONSTRAINT IF EXISTS articles_full_text_length_check;
ALTER TABLE articles ADD CONSTRAINT articles_full_text_length_check
  CHECK (full_text IS NULL OR char_length(full_text) <= 1000000);
ALTER TABLE article_authors DROP CONSTRAINT IF EXISTS article_authors_name_length_check;
ALTER TABLE article_authors ADD CONSTRAINT article_authors_name_length_check
  CHECK (char_length(name) BETWEEN 2 AND 120);
ALTER TABLE article_keywords DROP CONSTRAINT IF EXISTS article_keywords_length_check;
ALTER TABLE article_keywords ADD CONSTRAINT article_keywords_length_check
  CHECK (char_length(keyword) BETWEEN 1 AND 80);
ALTER TABLE article_references DROP CONSTRAINT IF EXISTS article_references_length_check;
ALTER TABLE article_references ADD CONSTRAINT article_references_length_check
  CHECK (char_length(reference_text) <= 1000);


ALTER TABLE notifications ALTER COLUMN audience_role TYPE TEXT;
ALTER TABLE notifications ALTER COLUMN category TYPE TEXT;
ALTER TABLE audit_logs ALTER COLUMN actor_role TYPE TEXT;
ALTER TABLE articles DROP CONSTRAINT IF EXISTS articles_slug_length_check;
ALTER TABLE articles ADD CONSTRAINT articles_slug_length_check CHECK (char_length(slug) <= 180);
ALTER TABLE articles DROP CONSTRAINT IF EXISTS articles_slug_lowercase_check;
ALTER TABLE articles ADD CONSTRAINT articles_slug_lowercase_check CHECK (slug = lower(slug));
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_email_lowercase_check;
ALTER TABLE users ADD CONSTRAINT users_email_lowercase_check CHECK (email = lower(email));
ALTER TABLE article_authors DROP CONSTRAINT IF EXISTS article_authors_affiliation_length_check;
ALTER TABLE article_authors ADD CONSTRAINT article_authors_affiliation_length_check
  CHECK (affiliation IS NULL OR char_length(affiliation) <= 250);

ALTER TABLE article_keywords ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0;
ALTER TABLE article_keywords DROP CONSTRAINT IF EXISTS article_keywords_pkey;
ALTER TABLE article_keywords ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE article_keywords ALTER COLUMN id SET NOT NULL;
ALTER TABLE article_keywords ADD CONSTRAINT article_keywords_pkey PRIMARY KEY (id);
CREATE INDEX IF NOT EXISTS article_keywords_order_idx ON article_keywords(article_id, position);
ALTER TABLE user_research_areas DROP CONSTRAINT IF EXISTS user_research_areas_pkey;
ALTER TABLE user_research_areas ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE user_research_areas ALTER COLUMN id SET NOT NULL;
ALTER TABLE user_research_areas ADD CONSTRAINT user_research_areas_pkey PRIMARY KEY (id);
CREATE INDEX IF NOT EXISTS user_research_areas_order_idx ON user_research_areas(user_id, position);

-- Member journal submissions wait for admin approval before publishing.
ALTER TABLE articles ADD COLUMN IF NOT EXISTS review_note VARCHAR(1000) NOT NULL DEFAULT '';
ALTER TABLE articles ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE articles ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
-- Member journal submissions provide a public Google Docs / Drive .txt link; text is extracted server-side.
ALTER TABLE articles ADD COLUMN IF NOT EXISTS manuscript_url TEXT;
ALTER TABLE articles DROP CONSTRAINT IF EXISTS articles_status_check;
ALTER TABLE articles ADD CONSTRAINT articles_status_check
  CHECK (status IN ('draft','pending_approval','published','rejected','archived'));
CREATE INDEX IF NOT EXISTS articles_pending_idx ON articles(status, created_at DESC);

-- Admin-managed science programs and activities.
CREATE TABLE IF NOT EXISTS programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(240) NOT NULL,
  category VARCHAR(100) NOT NULL DEFAULT 'Science Program',
  summary VARCHAR(3000) NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  location VARCHAR(160) NOT NULL DEFAULT '',
  start_date DATE,
  end_date DATE,
  cover_image_url VARCHAR(500) NOT NULL DEFAULT '',
  attachment_url VARCHAR(500) NOT NULL DEFAULT '',
  external_url VARCHAR(500) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS programs_status_idx ON programs(status, created_at DESC);

-- Student project showcase.
CREATE TABLE IF NOT EXISTS student_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(240) NOT NULL,
  students VARCHAR(300) NOT NULL DEFAULT '',
  school VARCHAR(240) NOT NULL DEFAULT '',
  district VARCHAR(120) NOT NULL DEFAULT 'Coimbatore',
  class_level VARCHAR(80) NOT NULL DEFAULT '',
  category VARCHAR(100) NOT NULL DEFAULT 'Science',
  mentor VARCHAR(160) NOT NULL DEFAULT '',
  summary VARCHAR(3000) NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  project_year INTEGER CHECK (project_year BETWEEN 1900 AND 2200),
  cover_image_url VARCHAR(500) NOT NULL DEFAULT '',
  attachment_url VARCHAR(500) NOT NULL DEFAULT '',
  external_url VARCHAR(500) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS student_projects_status_idx ON student_projects(status, created_at DESC);

-- Press releases for science forum activities.
CREATE TABLE IF NOT EXISTS press_releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(300) NOT NULL,
  slug VARCHAR(300) NOT NULL UNIQUE CHECK (slug = lower(slug)),
  summary VARCHAR(3000) NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  category VARCHAR(100) NOT NULL DEFAULT 'Science Forum Activity',
  location VARCHAR(160) NOT NULL DEFAULT 'Coimbatore',
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cover_image_url VARCHAR(500) NOT NULL DEFAULT '',
  attachment_url VARCHAR(500) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS press_releases_status_idx ON press_releases(status, published_at DESC);

-- Homepage history timeline.
CREATE TABLE IF NOT EXISTS history_timeline (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year VARCHAR(20) NOT NULL,
  title VARCHAR(240) NOT NULL,
  description VARCHAR(3000) NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS history_timeline_order_idx ON history_timeline(status, sort_order, year);

-- Public member directory shown on the homepage.
CREATE TABLE IF NOT EXISTS forum_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  designation VARCHAR(200) NOT NULL DEFAULT '',
  district VARCHAR(120) NOT NULL DEFAULT 'Coimbatore',
  phone VARCHAR(30) NOT NULL DEFAULT '',
  category VARCHAR(120) NOT NULL DEFAULT '',
  bio VARCHAR(2000) NOT NULL DEFAULT '',
  photo_url VARCHAR(500) NOT NULL DEFAULT '',
  email VARCHAR(254) NOT NULL DEFAULT '',
  profile_url VARCHAR(500) NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS forum_members_order_idx ON forum_members(status, sort_order, name);

-- Government exam academy profiles (e.g. Dr. Anu Keerthana Academy).
CREATE TABLE IF NOT EXISTS academy_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(200) NOT NULL,
  tagline VARCHAR(300) NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  exams TEXT NOT NULL DEFAULT '',
  highlights TEXT NOT NULL DEFAULT '',
  location VARCHAR(200) NOT NULL DEFAULT '',
  phone VARCHAR(80) NOT NULL DEFAULT '',
  email VARCHAR(254) NOT NULL DEFAULT '',
  website_url VARCHAR(500) NOT NULL DEFAULT '',
  image_url VARCHAR(500) NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(name)
);

-- Admin-managed scrolling news ticker headlines.
CREATE TABLE IF NOT EXISTS ticker_headlines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  text VARCHAR(240) NOT NULL,
  link_url VARCHAR(500) NOT NULL DEFAULT '',
  category VARCHAR(80) NOT NULL DEFAULT 'Headline',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ticker_headlines_order_idx ON ticker_headlines(active, sort_order, created_at DESC);

-- Live external feed metadata and dedupe keys. Additive and idempotent.
ALTER TABLE science_items ADD COLUMN IF NOT EXISTS is_feed_item BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE science_items ADD COLUMN IF NOT EXISTS feed_source VARCHAR(120) NOT NULL DEFAULT '';
ALTER TABLE science_items ALTER COLUMN is_sample_data SET DEFAULT FALSE;
ALTER TABLE opportunities ALTER COLUMN is_sample_data SET DEFAULT FALSE;
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS openalex_id VARCHAR(100);
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS is_feed_item BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS feed_source VARCHAR(120) NOT NULL DEFAULT '';

-- Remove legacy duplicate feed rows before enforcing one row per source URL.
DELETE FROM science_items
 WHERE id IN (
   SELECT id FROM (
     SELECT id,
            ROW_NUMBER() OVER (
              PARTITION BY source_url
              ORDER BY updated_at DESC, created_at DESC, id DESC
            ) AS row_number
       FROM science_items
   ) ranked
   WHERE row_number > 1
 );
CREATE UNIQUE INDEX IF NOT EXISTS science_items_source_url_key ON science_items(source_url);
CREATE UNIQUE INDEX IF NOT EXISTS journal_entries_openalex_id_key ON journal_entries(openalex_id);

-- No placeholder/sample rows are inserted by the schema. Existing sample rows are
-- removed with `npm run cleanup:demo` (repeatable cleanup script).

-- ============================================================
-- Approval workflow: per-module auto-approve vs manual approval
-- ============================================================
-- Each module has an independent toggle. ON = new items publish immediately (current
-- behavior). OFF = new items are stored as pending and stay hidden from public APIs
-- until an admin/editor approves them individually or with Approve All Pending.
-- Toggle changes are limited to Admin and Super Admin in the API.
CREATE TABLE IF NOT EXISTS approval_settings (
  module VARCHAR(64) PRIMARY KEY,
  auto_approve BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Member accounts: when the users module is set to manual approval, new self-registrations
-- wait as 'pending' (cannot sign in) until approved. Existing accounts default to 'approved'.
ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status VARCHAR(16) NOT NULL DEFAULT 'approved';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_approval_status_check;
ALTER TABLE users ADD CONSTRAINT users_approval_status_check
  CHECK (approval_status IN ('pending','approved','rejected'));

-- Draft/published/archived content tables gain explicit pending and rejected states.
ALTER TABLE issues DROP CONSTRAINT IF EXISTS issues_status_check;
ALTER TABLE issues ADD CONSTRAINT issues_status_check
  CHECK (status IN ('pending','draft','published','rejected','archived'));
ALTER TABLE programs DROP CONSTRAINT IF EXISTS programs_status_check;
ALTER TABLE programs ADD CONSTRAINT programs_status_check
  CHECK (status IN ('pending','draft','published','rejected','archived'));
ALTER TABLE student_projects DROP CONSTRAINT IF EXISTS student_projects_status_check;
ALTER TABLE student_projects ADD CONSTRAINT student_projects_status_check
  CHECK (status IN ('pending','draft','published','rejected','archived'));
ALTER TABLE press_releases DROP CONSTRAINT IF EXISTS press_releases_status_check;
ALTER TABLE press_releases ADD CONSTRAINT press_releases_status_check
  CHECK (status IN ('pending','draft','published','rejected','archived'));
ALTER TABLE history_timeline DROP CONSTRAINT IF EXISTS history_timeline_status_check;
ALTER TABLE history_timeline ADD CONSTRAINT history_timeline_status_check
  CHECK (status IN ('pending','draft','published','rejected','archived'));
ALTER TABLE forum_members DROP CONSTRAINT IF EXISTS forum_members_status_check;
ALTER TABLE forum_members ADD CONSTRAINT forum_members_status_check
  CHECK (status IN ('pending','draft','published','rejected','archived'));
ALTER TABLE academy_profiles DROP CONSTRAINT IF EXISTS academy_profiles_status_check;
ALTER TABLE academy_profiles ADD CONSTRAINT academy_profiles_status_check
  CHECK (status IN ('pending','draft','published','rejected','archived'));

-- Tables without a review status get an additive approval_status column. Existing rows and
-- live-feed upserts default to 'approved'; manual entries can be held as 'pending'.
ALTER TABLE ticker_headlines ADD COLUMN IF NOT EXISTS approval_status VARCHAR(16) NOT NULL DEFAULT 'approved';
ALTER TABLE ticker_headlines DROP CONSTRAINT IF EXISTS ticker_headlines_approval_status_check;
ALTER TABLE ticker_headlines ADD CONSTRAINT ticker_headlines_approval_status_check
  CHECK (approval_status IN ('pending','approved','rejected'));
ALTER TABLE science_items ADD COLUMN IF NOT EXISTS approval_status VARCHAR(16) NOT NULL DEFAULT 'approved';
ALTER TABLE science_items DROP CONSTRAINT IF EXISTS science_items_approval_status_check;
ALTER TABLE science_items ADD CONSTRAINT science_items_approval_status_check
  CHECK (approval_status IN ('pending','approved','rejected'));
ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS approval_status VARCHAR(16) NOT NULL DEFAULT 'approved';
ALTER TABLE opportunities DROP CONSTRAINT IF EXISTS opportunities_approval_status_check;
ALTER TABLE opportunities ADD CONSTRAINT opportunities_approval_status_check
  CHECK (approval_status IN ('pending','approved','rejected'));
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS approval_status VARCHAR(16) NOT NULL DEFAULT 'approved';
ALTER TABLE journal_entries DROP CONSTRAINT IF EXISTS journal_entries_approval_status_check;
ALTER TABLE journal_entries ADD CONSTRAINT journal_entries_approval_status_check
  CHECK (approval_status IN ('pending','approved','rejected'));
ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS approval_status VARCHAR(16) NOT NULL DEFAULT 'approved';
ALTER TABLE live_sessions DROP CONSTRAINT IF EXISTS live_sessions_approval_status_check;
ALTER TABLE live_sessions ADD CONSTRAINT live_sessions_approval_status_check
  CHECK (approval_status IN ('pending','approved','rejected'));
ALTER TABLE contests ADD COLUMN IF NOT EXISTS approval_status VARCHAR(16) NOT NULL DEFAULT 'approved';
ALTER TABLE contests DROP CONSTRAINT IF EXISTS contests_approval_status_check;
ALTER TABLE contests ADD CONSTRAINT contests_approval_status_check
  CHECK (approval_status IN ('pending','approved','rejected'));
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS approval_status VARCHAR(16) NOT NULL DEFAULT 'approved';
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_approval_status_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_approval_status_check
  CHECK (approval_status IN ('pending','approved','rejected'));
ALTER TABLE forum_members ADD COLUMN IF NOT EXISTS phone VARCHAR(30) NOT NULL DEFAULT '';
ALTER TABLE forum_members ADD COLUMN IF NOT EXISTS category VARCHAR(120) NOT NULL DEFAULT '';

-- Defaults preserve existing behavior: member journal articles already wait for approval
-- (OFF); every other module publishes immediately (ON). Existing rows are never overwritten.
INSERT INTO approval_settings (module, auto_approve) VALUES
  ('articles', FALSE),
  ('community_posts', TRUE),
  ('videos', TRUE),
  ('issues', TRUE),
  ('programs', TRUE),
  ('projects', TRUE),
  ('press_releases', TRUE),
  ('timeline', TRUE),
  ('members', TRUE),
  ('academy_profiles', TRUE),
  ('ticker_headlines', TRUE),
  ('science_items', TRUE),
  ('opportunities', TRUE),
  ('journal_entries', TRUE),
  ('live_sessions', TRUE),
  ('contests', TRUE),
  ('notifications', TRUE),
  ('users', TRUE)
ON CONFLICT (module) DO NOTHING;
