import { getCollection } from 'astro:content';
import { settings } from '../../../scripts/settings.js';

export async function getStaticPaths() {
  let pages = await getCollection('docs', entry => entry.id !== '404');
  return pages.map(entry => ({ params: { slug: entry.id === 'index' ? undefined : entry.id }, props: { entry } }));
}

export function GET({ props: { entry } }) {
  let { base } = settings();
  let article = [entry.data.hero?.tagline, entry.body.trim()].filter(Boolean).join('\n\n');
  let body = article.replace(/\]\(([^)#]+\/)(#[^)]*)?\)/g, (link, path, hash = '') =>
    path.startsWith(base) ? `](${path}index.md${hash})` : link);
  return new Response(`# ${entry.data.title}\n\n${body}\n`, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
