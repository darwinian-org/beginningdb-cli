import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  tutorialSidebar: [
    'intro',
    {
      type: 'category',
      label: 'Getting Started',
      collapsed: false,
      items: [
        'getting-started/installation',
        'getting-started/first-run',
        'getting-started/choose-your-path',
      ],
    },
    {
      type: 'category',
      label: 'Concepts',
      collapsed: false,
      items: [
        'concepts/three-surfaces',
        'concepts/workspace-state',
        'concepts/service-topology',
        'concepts/ide-profiles-and-auth',
      ],
    },
    {
      type: 'category',
      label: 'Guides',
      collapsed: true,
      items: [
        'guides/personal-knowledge-base',
        'guides/ide-control-plane',
        'guides/direct-beginningdb',
        'guides/s3-adapter-admin',
      ],
    },
    {
      type: 'category',
      label: 'Reference',
      collapsed: true,
      items: [
        {
          type: 'category',
          label: 'CLI',
          collapsed: true,
          items: [
            'reference/cli/index',
            'reference/cli/init',
            'reference/cli/url',
            'reference/cli/queue',
            'reference/cli/search-and-query',
            'reference/cli/status',
            'reference/cli/get',
            'reference/cli/import',
            'reference/cli/reindex',
            'reference/cli/collection',
            'reference/cli/context',
            'reference/cli/ide',
            'reference/cli/db',
            'reference/cli/s3',
          ],
        },
        {
          type: 'category',
          label: 'Configuration',
          collapsed: true,
          items: [
            'reference/config/workspace-config',
            'reference/config/ide-state',
          ],
        },
        'reference/env-vars',
        'reference/exit-codes',
      ],
    },
    {
      type: 'category',
      label: 'Troubleshooting',
      collapsed: true,
      items: [
        'troubleshooting/common-errors',
        'troubleshooting/ide-auth',
        'troubleshooting/network-and-rate-limits',
      ],
    },
    'faq',
  ],
};

export default sidebars;
