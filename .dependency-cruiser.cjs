/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular-dependencies',
      severity: 'error',
      comment: 'Circular dependencies create tangled state and hinder safe refactoring.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'shared-must-stay-pure',
      severity: 'error',
      comment: 'shared/ is the framework-agnostic Tangut philology core and must never import client/ or server/.',
      from: { path: '^shared/' },
      to: { path: '^(client|server)/' },
    },
    {
      name: 'no-client-importing-server',
      severity: 'error',
      comment: 'client/src/ must communicate with server/src/ only over HTTP APIs or shared/ contracts.',
      from: { path: '^client/src/' },
      to: { path: '^server/src/' },
    },
    {
      name: 'no-server-importing-client',
      severity: 'error',
      comment: 'server/src/ must never import frontend UI modules from client/src/.',
      from: { path: '^server/src/' },
      to: { path: '^client/src/' },
    },
    {
      name: 'no-cross-feature-internals',
      severity: 'error',
      comment: 'Vertical feature slices under client/src/features/<name>/ may only be imported via their root index.ts.',
      from: { path: '^client/src/features/([^/]+)/' },
      to: {
        path: '^client/src/features/([^/]+)/.+',
        pathNot: ['^client/src/features/$1/', '^client/src/features/[^/]+/index\\.ts$'],
      },
    },
    {
      name: 'ui-primitives-stay-stateless',
      severity: 'error',
      comment: 'Reusable primitives under client/src/ui/ must not depend on api/ or business features/.',
      from: { path: '^client/src/ui/' },
      to: { path: '^client/src/(api|features)/' },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    exclude: {
      path: '(^|/)dist/|(^|/)dist-static/|(^|/)generated/',
    },
    tsPreCompilationDeps: true,
    combinedDependencies: false,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
  },
};
