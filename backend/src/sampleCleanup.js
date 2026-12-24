// Deletes only the known placeholder rows created by older demo seeds.
// Every statement is safe to run repeatedly; real admin/member records are untouched.
export const SAMPLE_CLEANUP_QUERIES = [
  {
    key: 'articles',
    table: 'articles',
    sql: `DELETE FROM articles
           WHERE slug = 'sample-science-communication-in-tamil-nadu'
              OR title ILIKE 'Sample Note:%'
              OR title ILIKE 'Sample %'`,
  },
  {
    key: 'issues',
    table: 'issues',
    sql: `DELETE FROM issues
           WHERE title ILIKE 'Sample TNSF Science & Education Issue%'
              OR title ILIKE 'Sample %Issue%'
              OR title ILIKE 'Sample %'`,
  },
  {
    key: 'science_items',
    table: 'science_items',
    sql: `DELETE FROM science_items
           WHERE is_sample_data = TRUE
              OR title ILIKE 'Sample %'
              OR title IN (
                'ISRO Recent Mission Updates & Press Releases',
                'NASA Science News & Mission Discoveries',
                'Current Science & Open-Access Indian Research Portal'
              )`,
  },
  {
    key: 'opportunities',
    table: 'opportunities',
    sql: `DELETE FROM opportunities
           WHERE is_sample_data = TRUE
              OR title ILIKE 'Sample %'
              OR organization = 'Sample Research Directory'`,
  },
  {
    key: 'programs',
    table: 'programs',
    sql: `DELETE FROM programs
           WHERE title ILIKE '%Sample Program'
              OR title ILIKE 'Sample %'`,
  },
  {
    key: 'student_projects',
    table: 'student_projects',
    sql: `DELETE FROM student_projects
           WHERE title ILIKE '%Sample Student Project%'
              OR title ILIKE 'Sample %'`,
  },
  {
    key: 'press_releases',
    table: 'press_releases',
    sql: `DELETE FROM press_releases
           WHERE slug = 'sample-press-release-science-activity'
              OR title ILIKE 'Sample Press Release:%'
              OR title ILIKE 'Sample %'`,
  },
  {
    key: 'history_timeline',
    table: 'history_timeline',
    sql: `DELETE FROM history_timeline
           WHERE year = 'Sample'
              OR title ILIKE 'Sample Milestone%'
              OR title ILIKE 'Sample %'`,
  },
  {
    key: 'forum_members',
    table: 'forum_members',
    sql: `DELETE FROM forum_members
           WHERE name ILIKE 'Sample Member%'
              OR designation ILIKE 'Sample Designation%'
              OR name ILIKE 'Sample %'`,
  },
  {
    key: 'ticker_headlines',
    table: 'ticker_headlines',
    sql: `DELETE FROM ticker_headlines
           WHERE text ILIKE 'Sample headline:%'
              OR text ILIKE 'Sample %'`,
  },
  {
    key: 'academy_profiles',
    table: 'academy_profiles',
    sql: `DELETE FROM academy_profiles
           WHERE name = 'Dr. Anu Keerthana Academy'
             AND description LIKE 'Dr. Anu Keerthana Academy is featured on the TNSF Coimbatore Government Exams and Jobs page as a guidance and coaching resource%'`,
  },
  {
    key: 'journal_entries',
    table: 'journal_entries',
    sql: `DELETE FROM journal_entries
           WHERE is_feed_item = FALSE
             AND (
               (name = 'Current Science' AND publisher = 'Current Science Association & Indian Academy of Sciences')
               OR (name = 'Indian Academy of Sciences Journals' AND publisher = 'Indian Academy of Sciences')
             )`,
  },
  {
    key: 'live_sessions',
    table: 'live_sessions',
    sql: `DELETE FROM live_sessions
           WHERE title ILIKE 'Sample Science Seminar:%'
              OR title ILIKE 'Sample %'`,
  },
  {
    key: 'videos',
    table: 'videos',
    sql: `DELETE FROM videos
           WHERE title ILIKE 'Sample Pendulum%'
              OR title ILIKE 'Sample %'
              OR creator_name = 'Sample Science Educator'`,
  },
  {
    key: 'contests',
    table: 'contests',
    sql: `DELETE FROM contests
           WHERE title ILIKE 'Sample Short Science Video Challenge%'
              OR title ILIKE 'Sample %'`,
  },
  {
    key: 'community_posts',
    table: 'community_posts',
    sql: `DELETE FROM community_posts
           WHERE title ILIKE 'Sample Discussion:%'
              OR title ILIKE 'Sample %'
              OR author_name = 'Sample Teacher'`,
  },
  {
    key: 'notifications',
    table: 'notifications',
    sql: `DELETE FROM notifications
           WHERE title = 'Platform Starter Seeded'
              OR message LIKE 'Sample records are loaded for local testing.%'
              OR title ILIKE 'Sample %'`,
  },
];

export async function runSampleCleanup(client) {
  if (!client || typeof client.query !== 'function') {
    throw new Error('A PostgreSQL client is required for sample data cleanup.');
  }
  const counts = {};
  let total = 0;
  for (const step of SAMPLE_CLEANUP_QUERIES) {
    const result = await client.query(step.sql);
    const count = result?.rowCount || 0;
    counts[step.key] = count;
    total += count;
  }
  return { total, counts };
}
