const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Metro needs to see sibling workspace packages (@zenzoo/ui-native etc.),
// which live outside apps/pos under pnpm's workspace layout.
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];
// pnpm's content-addressed store means a package can be resolved through a
// symlink Metro's default hierarchical lookup won't always follow correctly
// across the workspace boundary; disabling it and relying on the explicit
// nodeModulesPaths above is pnpm + Metro's documented monorepo setup.
config.resolver.disableHierarchicalLookup = false;
config.resolver.unstable_enablePackageExports = true;

// Watching the whole workspace also means watching the other apps' build output, which they
// rewrite constantly (the admin's .next folder, turbo's cache). Metro never needs those, and
// reading them mid-rebuild only produces "ENOENT ... skipping" noise and slows startup.
const ignoredFolders = [
  path.join(workspaceRoot, "apps", "admin", ".next"),
  path.join(workspaceRoot, ".turbo"),
  path.join(workspaceRoot, "server", "api", "dist"),
];
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
config.resolver.blockList = [
  ...[config.resolver.blockList ?? []].flat(),
  ...ignoredFolders.map((folder) => new RegExp(`^${escape(folder)}([\\\\/].*)?$`)),
];

// Workspace packages (e.g. design-tokens) carry their own React 19 copy for the
// admin app. The POS app runs React 18.3.1, and two React copies in one bundle
// break rendering, so react/react-dom always resolve from apps/pos itself.
// react-native too: a second copy (from ui-native) takes over touch and typing
// events the first time it is used, and the app crashes.
const pinnedFromApp = new Set(["react", "react-dom", "react-native"]);
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const root = moduleName.split("/")[0];
  if (pinnedFromApp.has(root)) {
    return context.resolveRequest(
      { ...context, originModulePath: path.join(projectRoot, "package.json") },
      moduleName,
      platform,
    );
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
