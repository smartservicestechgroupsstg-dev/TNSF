import { query, closeDatabase } from '../db.js';

const future = (days) => new Date(Date.now() + days * 86400000);
try {
  const issue = await query(`
    INSERT INTO issues (title,magazine,volume,issue_number,year,status,published_at,description)
    VALUES ('Sample TNSF Science & Education Issue (Replace With Verified Issue)','Thulir',1,1,2026,'published',NOW(),
      'Sample issue entry for local verification. Replace with verified TNSF issue records before production launch.')
    ON CONFLICT (volume,issue_number,year) DO UPDATE SET title=EXCLUDED.title,magazine=EXCLUDED.magazine,
      status=EXCLUDED.status,published_at=EXCLUDED.published_at,description=EXCLUDED.description
    RETURNING id`);
  const issueId=issue.rows[0].id;
  const article=await query(`
    INSERT INTO articles (title,slug,category,abstract,issue_id,published_at,license,full_text,status)
    VALUES ('Sample Note: Grassroots Science Communication & Inquiry','sample-science-communication-in-tamil-nadu','Science Communication',
      'Sample entry demonstrating article reading, keyword indexing, and open-access metadata presentation. Replace with verified TNSF articles before public release.',
      $1,NOW(),'Educational Reference','Sample full text for local screening and article detail view testing.','published')
    ON CONFLICT (slug) DO UPDATE SET title=EXCLUDED.title,category=EXCLUDED.category,abstract=EXCLUDED.abstract,
      issue_id=EXCLUDED.issue_id,published_at=EXCLUDED.published_at,license=EXCLUDED.license,full_text=EXCLUDED.full_text
    RETURNING id`,[issueId]);
  const articleId=article.rows[0].id;
  await query('DELETE FROM article_authors WHERE article_id=$1',[articleId]);
  await query('INSERT INTO article_authors(article_id,name,affiliation,position) VALUES($1,$2,$3,0)',[articleId,'Sample Contributor','TNSF Community Archive']);
  await query('DELETE FROM article_keywords WHERE article_id=$1',[articleId]);
  await query('DELETE FROM article_keywords WHERE article_id=$1',[articleId]);
  for(const [position,keyword] of ['science communication','education','sample'].entries()) await query('INSERT INTO article_keywords(article_id,keyword,position) VALUES($1,$2,$3)',[articleId,keyword,position]);

  const feeds=[
    ['ISRO Recent Mission Updates & Press Releases','Official Indian Space Research Organisation mission updates, launch press releases, and space science announcements.','Space & Astronomy','ISRO (Official)','https://www.isro.gov.in/Press.html','2026-09-28T00:00:00Z',true],
    ['NASA Science News & Mission Discoveries','Official NASA science updates covering astrophysics, Earth observation, planetary science, and space telescopes.','Space & Astronomy','NASA Science (Official)','https://science.nasa.gov/science-news/','2026-11-19T00:00:00Z',true],
    ['Current Science & Open-Access Indian Research Portal','Peer-reviewed multidisciplinary research and science communication published in collaboration with the Indian Academy of Sciences.','Research','Indian Academy of Sciences','https://www.ias.ac.in/Journals/Overview/','2026-10-01T00:00:00Z',false]
  ];
  for(const x of feeds) await query(`INSERT INTO science_items(title,summary,category,publisher,source_url,published_at,trending,is_sample_data)
    VALUES($1,$2,$3,$4,$5,$6,$7,TRUE) ON CONFLICT DO NOTHING`,x);

  const journals=[
    ['Current Science','Current Science Association & Indian Academy of Sciences','Indian','Multidisciplinary Science','0011-3891','Open Access','https://ojs.currentscience.ac.in/','Multidisciplinary scientific journal covering research articles, reviews, and science policy discussions.'],
    ['Indian Academy of Sciences Journals','Indian Academy of Sciences','Open-Access','Physics, Chemistry, Biosciences, Earth & Math','','Online / Open Access','https://www.ias.ac.in/Journals/Overview/','Directory of Indian Academy of Sciences journals including Resonance, Pramana, and Current Science.']
  ];
  for(const j of journals) await query(`INSERT INTO journal_entries(name,publisher,scope,discipline,issn,access_type,url,description)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,j);

  await query(`INSERT INTO opportunities(title,organization,type,eligibility,deadline,location,apply_url,summary,is_sample_data)
    VALUES('Sample Fellowship / Exam Listing — Replace Before Launch','Sample Research Directory','Fellowship',
    'Sample placeholder for testing search, filters, and deadline display.',$1,'India','https://www.ias.ac.in/',
    'Sample placeholder entry. Replace with verified official notifications before production use.',TRUE)
    ON CONFLICT DO NOTHING`,[future(30)]);
  const session=await query(`INSERT INTO live_sessions(title,speaker,session_type,scheduled_at,stream_url,recording_url,description)
    VALUES('Sample Science Seminar: Inquiry-Based Classroom Experiments','Sample Educator Panel','Science Seminar',$1,
    'https://tnsf.co.in/','https://tnsf.co.in/thulir-talent-test/','Sample interactive session demonstrating registration and schedule flow.')
    RETURNING id`,[future(7)]);
  const contest=await query(`INSERT INTO contests(title,category,rules,deadline,status)
    VALUES('Sample Short Science Video Challenge (Demo)','Everyday Physics & Nature',
    'Short educational video explaining a real-world scientific concept clearly; community voting enabled once per browser/network.',$1,'open')
    RETURNING id`,[future(21)]);
  await query(`INSERT INTO videos(title,description,category,creator_name,creator_role,video_url,storage_mode,moderation_status,contest_id)
    VALUES('Sample Pendulum & Simple Harmonic Motion Demo',
    'Sample educational video record demonstrating short-video feed, likes, comments, and contest voting.',
    'Physics','Sample Science Educator','teacher','https://science.nasa.gov/science-news/','external_url','approved',$1)
    ON CONFLICT DO NOTHING`,[contest.rows[0].id]);
  await query(`INSERT INTO community_posts(title,body,topic,author_name,author_role,author_verified,moderation_status)
    VALUES('Sample Discussion: Hands-On Water Quality Testing for Students',
    'Sample community post illustrating topic filtering, likes, comments, reporting, and admin verification badges.',
    'Environment','Sample Teacher','teacher',TRUE,'approved') ON CONFLICT DO NOTHING`);
  await query(`INSERT INTO notifications(title,message,audience_role,category,link_url)
    VALUES('Platform Starter Seeded','Sample records are loaded for local testing. Replace sample entries with verified TNSF data before public launch.',
    'all','system','https://tnsf.co.in/') ON CONFLICT DO NOTHING`);

  const seeded = async (table) => (await query(`SELECT COUNT(*)::int AS n FROM ${table}`)).rows[0].n > 0;
  if (!(await seeded('programs'))) {
    await query(`INSERT INTO programs (title,category,summary,description,location,start_date,end_date,external_url,status)
      VALUES
      ('Thulir Talent Test — Sample Program','Talent Test',
       'Sample program entry demonstrating public program cards, dates, brochures and registration links. Replace with verified TNSF program details before launch.',
       'This is a sample program record created by seed:demo for local verification. Administrators can create, edit, publish and upload brochures for real programs from the Admin Dashboard.',
       'Coimbatore',$1::date,$2::date,'https://tnsf.co.in/thulir-talent-test/','published'),
      ('Science Teacher Workshop — Sample Program','Teacher Training',
       'Sample workshop entry for the Programs page. Replace with verified event details.',
       'Sample workshop description used to test the Programs page filters, search and document downloads.',
       'Coimbatore',$3::date,$4::date,'https://tnsf.co.in/','published')`,
      [future(20), future(21), future(45), future(46)]);
  }
  if (!(await seeded('student_projects'))) {
    await query(`INSERT INTO student_projects (title,students,school,district,class_level,category,mentor,project_year,summary,description,status)
      VALUES
      ('Solar Water Purifier Model — Sample Student Project','Sample Student A, Sample Student B','Sample Higher Secondary School','Coimbatore','Class 9','Environment','Sample Teacher',2026,
       'Sample student project entry demonstrating the Projects showcase page. Replace with real student project details before launch.',
       'Sample project description: a working model that uses solar energy to demonstrate basic water purification principles.','published'),
      ('Simple Rainwater Sensor — Sample Student Project','Sample Student C','Sample Government School','Coimbatore','Class 8','Physics','Sample Teacher',2026,
       'Sample student project entry used for testing the Projects page filters and attachments.',
       'Sample project description: an affordable rain sensor model for school science exhibitions.','published')`);
  }
  await query(`INSERT INTO press_releases (title,slug,summary,body,category,location,status)
    VALUES
    ('Sample Press Release: TNSF Coimbatore Science Activity','sample-press-release-science-activity',
     'Sample press release entry demonstrating the Press Releases page and scrolling ticker. Replace with verified press releases before launch.',
     'This is a sample press release for local testing of the Press Releases page, detail view and news ticker. Replace this placeholder with verified TNSF Coimbatore press release content before public launch.',
     'Science Forum Activity','Coimbatore','published')
    ON CONFLICT (slug) DO NOTHING`);
  if (!(await seeded('history_timeline'))) {
    await query(`INSERT INTO history_timeline (year,title,description,sort_order,status)
      VALUES
      ('Sample','Sample Milestone — Add Verified History','Sample timeline entry for testing the homepage history timeline. Administrators should replace this with verified TNSF milestone details.',0,'published')`);
  }
  if (!(await seeded('forum_members'))) {
    await query(`INSERT INTO forum_members (name,designation,district,bio,sort_order,status)
      VALUES
      ('Sample Member — Replace With Verified Profile','Sample Designation','Coimbatore','Sample member profile for testing the homepage members directory. Replace with verified member information.',0,'published')`);
  }
  if (!(await seeded('ticker_headlines'))) {
    await query(`INSERT INTO ticker_headlines (text,link_url,category,active,sort_order)
      VALUES
      ('Sample headline: Administrators can add custom scrolling ticker headlines from the Admin Dashboard.','','Ticker',TRUE,0)`);
  }
  await query(`INSERT INTO academy_profiles (name,tagline,description,exams,highlights,location,status)
    VALUES ('Dr. Anu Keerthana Academy','Government Exam Guidance & Preparation Support',
      'Dr. Anu Keerthana Academy is featured on the TNSF Coimbatore Government Exams and Jobs page as a guidance and coaching resource for government exam aspirants. Verified course lists, batch schedules, contact details and official links are maintained by TNSF Coimbatore administrators.',
      'Government competitive examinations','Guidance for government exam aspirants','','published')
    ON CONFLICT (name) DO NOTHING`);

  console.log('Seeded sample PostgreSQL records. These entries are placeholders; replace them with verified TNSF content before launch.');
} finally { await closeDatabase(); }
