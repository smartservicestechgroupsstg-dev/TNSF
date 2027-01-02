import { z } from 'zod';

const text = max => z.string().trim().min(1).max(max);
const question = z.object({
  prompt: text(350),
  options: z.array(text(180)).length(3).refine(values => new Set(values.map(v => v.toLowerCase())).size === 3),
  answerIndex: z.number().int().min(0).max(2),
  explanation: text(500),
});
export const quizSchema = z.object({
  topic: text(60),
  title: text(100),
  questions: z.array(question).min(1).max(10),
});

const createTable = `CREATE TABLE IF NOT EXISTS science_quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
)`;

export function registerQuizzes(app, query, limiter, auth, staff) {
  // Existing installations can initialise this additive table on first use.
  async function run(sql, values = []) {
    try { return await query(sql, values); }
    catch (err) {
      if (err.code !== '42P01') throw err;
      await query(createTable);
      return query(sql, values);
    }
  }
  app.get('/api/quizzes', async (_req, res, next) => {
    try {
      const {rows} = await run("SELECT id, quiz FROM science_quizzes WHERE status='approved' ORDER BY reviewed_at DESC LIMIT 100");
      res.json({ items: rows });
    } catch (err) { next(err); }
  });
  app.post('/api/quizzes', limiter, async (req, res, next) => {
    try {
      const parsed = quizSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({error:'Invalid quiz'});
      await run('INSERT INTO science_quizzes (quiz) VALUES ($1::jsonb)', [JSON.stringify(parsed.data)]);
      res.status(201).json({status:'pending'});
    } catch (err) { next(err); }
  });
  app.get('/api/admin/quizzes', auth, staff, async (req, res, next) => {
    try {
      const status = req.query.status === 'approved' ? 'approved' : 'pending';
      const {rows} = await run('SELECT id, quiz, status FROM science_quizzes WHERE status=$1 ORDER BY created_at ASC LIMIT 100', [status]);
      res.json({items:rows});
    } catch (err) { next(err); }
  });
  app.patch('/api/admin/quizzes/:id', auth, staff, async (req, res, next) => {
    try {
      const result = z.object({status:z.enum(['approved','rejected'])}).safeParse(req.body);
      if (!result.success || !z.string().uuid().safeParse(req.params.id).success)
        return res.status(400).json({error:'Invalid review'});
      const {rowCount} = await run(`UPDATE science_quizzes SET status=$2, reviewed_at=now()
        WHERE id=$1 AND (status='pending' OR (status='approved' AND $2='rejected'))`, [req.params.id,result.data.status]);
      if (!rowCount) return res.status(409).json({error:'Quiz already reviewed. Refresh the list.'});
      res.json({status:result.data.status});
    } catch (err) { next(err); }
  });
}
