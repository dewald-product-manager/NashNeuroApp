// Lets plain Node load the app's own modules: they leave out ".ts", as the app bundler allows.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (/^\.{1,2}\//.test(specifier)) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});
