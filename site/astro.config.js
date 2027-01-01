import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import starlight from '@astrojs/starlight';
import starlightTypeDoc, { typeDocSidebarGroup } from 'starlight-typedoc';
import { guideNavigation } from './navigation.js';
import { tableLabels } from './scripts/table-labels.js';
import { settings } from './scripts/settings.js';

let { base } = settings();
export default defineConfig({
  site: 'https://robdel12.github.io',
  base,
  markdown: { processor: satteri({ hastPlugins: [tableLabels] }) },
  outDir: './dist',
  // In dev, the browser loads the reporter's shared font and brand.css from the package's src/browser.
  vite: { server: { fs: { allow: ['.', '../src/browser'] } } },
  integrations: [starlight({
    title: 'Dyno',
    description: 'Write acceptance tests in the browser with Dyno and Interactor.js.',
    social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/Robdel12/dyno' }],
    customCss: ['./src/styles/docs.css'],
    expressiveCode: { styleOverrides: { borderRadius: '8px', frames: { frameBoxShadowCssValue: 'none' } } },
    components: {
      Hero: './src/components/Hero.astro',
      Header: './src/components/Header.astro',
      SiteTitle: './src/components/SiteTitle.astro',
      MarkdownContent: './src/components/MarkdownContent.astro',
      PageTitle: './src/components/PageTitle.astro',
    },
    plugins: [starlightTypeDoc({
      entryPoints: ['./.generated/types/dyno.d.ts', './.generated/types/config.d.ts', './.generated/types/fixtures.d.ts', './.generated/types/coverage.d.ts'],
      tsconfig: './tsconfig.json',
      typeDoc: {
        name: 'API reference',
        readme: './.generated/overview.md',
        excludeInternal: true,
        excludeExternals: true,
        disableSources: true,
        expandObjects: true,
        expandParameters: true,
        parametersFormat: 'table',
        interfacePropertiesFormat: 'table',
        classPropertiesFormat: 'table',
        alwaysCreateEntryPointModule: true,
      },
    })],
    sidebar: [
      ...guideNavigation,
      { slug: 'cli' },
      typeDocSidebarGroup,
    ],
  })],
});
