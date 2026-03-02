/**
 * contentLoaded hook implementation
 */

import type { LoadContext } from '@docusaurus/types';
import type { PluginOptions } from '../options';
import type { LoadedContent } from './loadContent';
import { chunkDocument } from './chunker';
import { buildIndex } from './indexer';
import chalk from 'chalk';

interface ContentLoadedArgs {
  content: LoadedContent;
  actions: {
    setGlobalData: (data: any) => void;
    addRoute: (config: any) => void;
    createData: (name: string, data: string) => Promise<string>;
  };
}

/**
 * Process loaded content and build search index
 */
export async function contentLoaded(
  { content, actions }: ContentLoadedArgs,
  context: LoadContext,
  options: PluginOptions
): Promise<void> {
  const { setGlobalData } = actions;
  const { docs } = content;
  
  console.log(chalk.blue('[AI Chat] Processing content...'));
  
  // Chunk all documents
  const allChunks = [];
  for (const doc of docs) {
    const chunks = chunkDocument(
      doc,
      options.chunkSizeTokens!,
      options.chunkOverlapTokens!
    );
    allChunks.push(...chunks);
  }
  
  console.log(chalk.green(`[AI Chat] Created ${allChunks.length} chunks`));
  
  // Build and persist index with embeddings
  await buildIndex(allChunks, options, context.outDir);
  
  // Set global data for client
  setGlobalData({
    config: {
      provider: options.provider,
      model: options.model,
      enableStreaming: options.enableStreaming,
      endpointUrl: options.endpointUrl,
      topK: options.topK,
      preferCurrentPage: options.preferCurrentPage,
    },
    indexPath: options.index!.path,
  });
  
  console.log(chalk.green('[AI Chat] Content processing complete'));
}
