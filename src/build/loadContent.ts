/**
 * loadContent implementation - scans and collects MDX files
 */

import type { LoadContext } from '@docusaurus/types';
import type { PluginOptions } from '../options';
import type { DocMetadata } from '../types';
import { extractFromMDX } from './mdxExtract';
import fs from 'fs/promises';
import path from 'path';
import chalk from 'chalk';

export interface LoadedContent {
  docs: DocMetadata[];
}

/**
 * Recursively find all MDX files in a directory
 */
async function findMDXFiles(dir: string, baseDir: string): Promise<string[]> {
  const files: string[] = [];
  
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory()) {
        const subFiles = await findMDXFiles(fullPath, baseDir);
        files.push(...subFiles);
      } else if (entry.isFile() && /\.mdx?$/i.test(entry.name)) {
        files.push(fullPath);
      }
    }
  } catch (error) {
    console.warn(chalk.yellow(`[AI Chat] Could not read directory ${dir}:`, error));
  }
  
  return files;
}

/**
 * Generate permalink from file path
 */
function generatePermalink(filePath: string, contentDir: string): string {
  const relativePath = path.relative(contentDir, filePath);
  const withoutExt = relativePath.replace(/\.mdx?$/i, '');
  const normalized = withoutExt.replace(/\\/g, '/');
  
  // Handle index files
  if (normalized.endsWith('/index') || normalized === 'index') {
    return '/' + normalized.replace(/\/index$/, '') || '/';
  }
  
  return '/' + normalized;
}

/**
 * Load and process all MDX content files
 */
export async function loadContent(
  context: LoadContext,
  options: PluginOptions
): Promise<LoadedContent> {
  console.log(chalk.blue('[AI Chat] Loading content...'));
  
  const docs: DocMetadata[] = [];
  const { siteDir } = context;
  
  // Try to access official plugin-content-docs if available
  // Fallback to filesystem scan
  for (const contentDir of options.contentDirs!) {
    const fullContentDir = path.join(siteDir, contentDir);
    
    try {
      await fs.access(fullContentDir);
    } catch {
      console.warn(
        chalk.yellow(`[AI Chat] Content directory not found: ${contentDir}`)
      );
      continue;
    }
    
    const mdxFiles = await findMDXFiles(fullContentDir, fullContentDir);
    console.log(
      chalk.green(`[AI Chat] Found ${mdxFiles.length} MDX files in ${contentDir}`)
    );
    
    for (const filePath of mdxFiles) {
      try {
        const content = await fs.readFile(filePath, 'utf-8');
        const extracted = await extractFromMDX(content, filePath);
        
        const docId = path.relative(fullContentDir, filePath)
          .replace(/\\/g, '/')
          .replace(/\.mdx?$/i, '');
        
        const permalink = generatePermalink(filePath, fullContentDir);
        
        docs.push({
          id: docId,
          title: extracted.title,
          permalink,
          filePath,
          source: extracted.content,
          headings: extracted.headings,
          codeBlocks: extracted.codeBlocks,
        });
      } catch (error) {
        console.error(
          chalk.red(`[AI Chat] Error processing ${filePath}:`),
          error
        );
      }
    }
  }
  
  console.log(chalk.green(`[AI Chat] Loaded ${docs.length} documents`));
  
  return { docs };
}
