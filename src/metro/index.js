const PACKAGE_NAME = '@pj21/debug-menu';

function isDebugMenuImport(moduleName) {
  return (
    moduleName === PACKAGE_NAME || moduleName.startsWith(PACKAGE_NAME + '/')
  );
}

function withExports(context) {
  return Object.assign({}, context, { unstable_enablePackageExports: true });
}

/**
 * When `enabled` is false, every `@pj21/debug-menu` / `@pj21/debug-menu/*`
 * import resolves to the noop entry so production bundles stay inert.
 * Preserves any existing `resolver.resolveRequest`.
 *
 * When enabled, turns on `transformer.allowOptionalDependencies` (Expo already
 * does) so optional peers (`react-native-screens`,
 * `react-native-safe-area-context`, `react-native-gesture-handler`) may be
 * missing in bare RN apps.
 *
 * Before React Native 0.79 Metro ignores package `exports` by default, which
 * the subpaths rely on, so they are turned on for this package's imports only.
 */
function withDebugMenu(metroConfig, options) {
  const previous = metroConfig.resolver && metroConfig.resolver.resolveRequest;

  if (!options || options.enabled) {
    const config = Object.assign({}, metroConfig, {
      transformer: Object.assign(
        { allowOptionalDependencies: true },
        metroConfig.transformer,
      ),
    });

    if (
      metroConfig.resolver &&
      metroConfig.resolver.unstable_enablePackageExports === false
    ) {
      config.resolver = Object.assign({}, metroConfig.resolver, {
        resolveRequest: (context, moduleName, platform) =>
          (previous || context.resolveRequest)(
            isDebugMenuImport(moduleName) ? withExports(context) : context,
            moduleName,
            platform,
          ),
      });
    }

    return config;
  }

  const resolveRequest = (context, moduleName, platform) => {
    if (isDebugMenuImport(moduleName)) {
      return context.resolveRequest(
        withExports(context),
        PACKAGE_NAME + '/noop',
        platform,
      );
    }

    if (previous) {
      return previous(context, moduleName, platform);
    }

    return context.resolveRequest(context, moduleName, platform);
  };

  return Object.assign({}, metroConfig, {
    resolver: Object.assign({}, metroConfig.resolver, { resolveRequest }),
  });
}

module.exports = {
  withDebugMenu,
};
