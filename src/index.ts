/**
 * Main plugin entry point
 * Implements Docusaurus plugin lifecycle APIs
 */

import type { LoadContext, Plugin } from '@docusaurus/types';
import type { PluginOptions } from './options';
import { validateOptions } from './options';
import { loadContent } from './build/loadContent';
import { contentLoaded } from './build/contentLoaded';
import path from 'path';

export default function pluginAiChat(
  context: LoadContext,
  options: Partial<PluginOptions>
): Plugin<any> {
  const pluginOptions = validateOptions({
    options,
    validate: context.validate!,
  });

  return {
    name: 'docusaurus-plugin-ai-chat',

    getPathsToWatch() {
      // Watch content directories for changes
      return pluginOptions.contentDirs!.map(dir =>
        path.join(context.siteDir, dir, '**/*.{md,mdx}')
      );
    },

    /**
     * Load content phase - collect MDX files and metadata
     */
    async loadContent() {
      return loadContent(context, pluginOptions);
    },

    /**
     * Content loaded phase - process, index, generate embeddings
     */
    async contentLoaded(args) {
      return contentLoaded(args, context, pluginOptions);
    },

    /**
     * Provide client modules for UI components
     */
    getClientModules() {
      return [path.resolve(__dirname, './client/clientModule')];
    },

    /**
     * Inject global data accessible to client
     */
    async getDefaultCodeTranslationMessages() {
      return {};
    },

    /**
     * Post-build hook if needed for final index optimizations
     */
    async postBuild({ outDir }) {
      // Optional: Could add index optimization or validation here
      console.log('[AI Chat Plugin] Index built successfully');
    },
  };
}

export { PluginOptions } from './options';

// Export types for consumers
export * from './types';
