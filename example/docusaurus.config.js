require('dotenv').config();

module.exports = {
  title: 'AI Chat Plugin Example',
  tagline: 'Example site demonstrating docusaurus-plugin-ai-chat',
  url: 'https://example.com',
  baseUrl: '/',
  onBrokenLinks: 'warn',
  onBrokenMarkdownLinks: 'warn',
  favicon: 'img/favicon.ico',
  organizationName: 'edujbarrios',
  projectName: 'docusaurus-plugin-ai-chat',

  presets: [
    [
      '@docusaurus/preset-classic',
      {
        docs: {
          sidebarPath: require.resolve('./sidebars.js'),
          editUrl: 'https://github.com/edujbarrios/docusaurus-plugin-ai-chat/edit/main/example/',
        },
        blog: false,
        theme: {
          customCss: require.resolve('./src/css/custom.css'),
        },
      },
    ],
  ],

  plugins: [
    [
      require.resolve('../lib/index.js'), // Use local plugin
      {
        provider: 'openai-compatible',
        apiKey: process.env.AI_API_KEY,
        baseUrl: process.env.AI_BASE_URL || 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        embeddingsModel: 'text-embedding-3-small',
        chunkSizeTokens: 800,
        chunkOverlapTokens: 80,
        topK: 6,
        preferCurrentPage: true,
        enableStreaming: true,
        index: {
          type: 'json',
          path: '.docusaurus/ai-index.json',
        },
        maxTokensContext: 4000,
        enableRateLimit: true,
        rateLimitPerMinute: 20,
        contentDirs: ['docs'],
      },
    ],
  ],

  themeConfig: {
    navbar: {
      title: 'AI Chat Example',
      items: [
        {
          type: 'doc',
          docId: 'intro',
          position: 'left',
          label: 'Docs',
        },
        {
          href: 'https://github.com/edujbarrios/docusaurus-plugin-ai-chat',
          label: 'GitHub',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Docs',
          items: [
            {
              label: 'Introduction',
              to: '/docs/intro',
            },
          ],
        },
        {
          title: 'More',
          items: [
            {
              label: 'GitHub',
              href: 'https://github.com/edujbarrios/docusaurus-plugin-ai-chat',
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} Eduardo J. Barrios. Built with Docusaurus.`,
    },
    prism: {
      theme: require('prism-react-renderer/themes/github'),
      darkTheme: require('prism-react-renderer/themes/dracula'),
    },
  },
};
