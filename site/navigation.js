let guides = (label, slugs) => ({
  label,
  items: slugs.map(slug => ({ slug: `guides/${slug}` })),
});

export let guideNavigation = [
  { label: 'Start here', items: [
    { label: 'Why Dyno', slug: '' },
    { slug: 'guides/getting-started' },
    { slug: 'guides/philosophy' },
    { slug: 'guides/playwright' },
    { slug: 'guides/agents' },
    { slug: 'example' },
  ] },
  guides('Write tests', ['interactors', 'suites', 'participants', 'custom-interactors']),
  guides('Set up your app', ['configuration', 'app-server', 'browsers', 'fixtures']),
  guides('Run and debug', ['running', 'debugging', 'reports', 'timings', 'coverage', 'concurrency']),
  guides('Browser features', ['screenshots', 'viewport', 'native', 'limits']),
];

export let guideOrder = guideNavigation.flatMap(group => group.items)
  .map(item => item.slug)
  .filter(slug => slug.startsWith('guides/') && slug !== 'guides/browsers')
  .map(slug => slug.slice('guides/'.length));
