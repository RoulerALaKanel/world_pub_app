const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Stub native-only Stripe codegen specs when bundling for web.
// The @stripe/stripe-react-native native specs use RN-internal APIs that
// only exist on iOS/Android. The web build uses @stripe/stripe-js instead.
const STUB_PATH = path.resolve(__dirname, 'src/utils/emptyNativeModule.js');

const STRIPE_WEB_SHIM = path.resolve(__dirname, 'src/utils/stripeWebShim.tsx');

const originalResolver = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web') {
    // Replace the whole native Stripe SDK with a web shim
    if (moduleName === '@stripe/stripe-react-native') {
      return { filePath: STRIPE_WEB_SHIM, type: 'sourceFile' };
    }
    // Stub native codegen helpers
    if (
      moduleName.includes('codegenNativeComponent') ||
      moduleName.includes('codegenNativeCommands') ||
      moduleName.includes('ReactNativePrivateInitializeCore') ||
      moduleName.includes('ReactFabric')
    ) {
      return { filePath: STUB_PATH, type: 'sourceFile' };
    }
    // Stub all @stripe/stripe-react-native native specs
    if (
      moduleName.match(/@stripe\/stripe-react-native\/.*\/specs\/Native/)
    ) {
      return { filePath: STUB_PATH, type: 'sourceFile' };
    }
  }
  if (originalResolver) return originalResolver(context, moduleName, platform);
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
