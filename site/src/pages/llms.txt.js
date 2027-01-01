import { getCollection } from 'astro:content';
import { guideNavigation } from '../../navigation.js';
import { settings } from '../../scripts/settings.js';

export async function GET({ site }) {
  let { version, base } = settings();
  let pages = await getCollection('docs');
  let titles = new Map(pages.map(page => [page.id, page.data.title]));
  let listing = [
    `# Dyno (${version})`,
    '> Dyno runs acceptance tests in the browser. Start with “How to write a good test” and “A complete test” before choosing an API.',
  ];
  function section(label, ids) {
    let links = ids.map(id => {
      let path = base + (id ? id + '/' : '') + 'index.md';
      return `- [${titles.get(id || 'index')}](${new URL(path, site)})`;
    });
    listing.push(`## ${label}`, links.join('\n'));
  }
  for (let group of guideNavigation) section(group.label, group.items.map(item => item.slug));
  titles.set('api/modules', 'API modules');
  section('Reference', ['cli', 'api/readme', 'api/modules']);
  for (let module of ['dyno', 'config', 'fixtures', 'coverage']) {
    let ids = [...titles.keys()].filter(id => id.startsWith(`api/${module}/`)).sort();
    let path = module === 'dyno' ? '' : '/' + module;
    section('@dyno-test/dyno' + path, ids);
  }
  return new Response(listing.join('\n\n') + '\n');
}
