// Only public, read-only article resources are served here. All shopping
// links go straight to the state store.
const api = 'https://tnsf-api.tnsfcoimbatore.workers.dev/api/articles';

export async function handleStore(request) {
  const { pathname, searchParams } = new URL(request.url);
  const list = pathname === '/api/store/articles';
  if (!list && pathname !== '/api/store/article') return new Response(null, { status: 404 });
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });

  const slug = searchParams.get('slug');
  if (!list && (!slug || !/^[\p{L}\p{M}\p{N}_-]{1,250}$/u.test(slug))) {
    return Response.json({ error: 'Invalid article.' }, { status: 400 });
  }
  try {
    const path = list ? '?limit=50' : '/' + encodeURIComponent(slug);
    const upstream = await fetch(api + path, { redirect: 'error' });
    if (!upstream.ok) return new Response(null, { status: upstream.status });
    const data = await upstream.json();
    if (list) {
      const items = data.items.map(({ title, category, slug, abstract, memberPublication, pdfUrl }) =>
        ({ title, category, slug, abstract, memberPublication, pdfUrl }));
      return Response.json({ items });
    }
    const { title, category, publishedAt, authors, abstract, memberPublication, pdfUrl,
      fullText, manuscriptUrl, keywords, doi, license } = data.article;
    return Response.json({ article: { title, category, publishedAt, authors: (authors || []).map(({ name }) => ({ name })),
      abstract, memberPublication, pdfUrl, fullText, manuscriptUrl, keywords, doi, license } });
  } catch {
    return Response.json({ error: 'Could not load articles.' }, { status: 502 });
  }
}
