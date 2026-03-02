/**
 * Indexer - generates embeddings and persists index
 */

import type { Chunk, IndexManifest } from '../types';
import type { PluginOptions } from '../options';
import OpenAI from 'openai';
import fs from 'fs/promises';
import path from 'path';
import chalk from 'chalk';

/**
 * Load existing index to check for unchanged chunks
 */
async function loadExistingIndex(
  indexPath: string
): Promise<Map<string, Chunk>> {
  const existingChunks = new Map<string, Chunk>();
  
  try {
    const content = await fs.readFile(indexPath, 'utf-8');
    const data = JSON.parse(content);
    
    if (data.chunks && Array.isArray(data.chunks)) {
      for (const chunk of data.chunks) {
        existingChunks.set(chunk.hash, chunk);
      }
    }
  } catch {
    // Index doesn't exist or is invalid, start fresh
  }
  
  return existingChunks;
}

/**
 * Generate embeddings for chunks using OpenAI API
 */
async function generateEmbeddings(
  chunks: Chunk[],
  options: PluginOptions,
  existingIndex: Map<string, Chunk>
): Promise<Chunk[]> {
  const client = new OpenAI({
    apiKey: options.apiKey,
    baseURL: options.baseUrl,
  });
  
  const chunksWithEmbeddings: Chunk[] = [];
  const chunksNeedingEmbeddings: Chunk[] = [];
  
  // Separate chunks that need embeddings vs those we can reuse
  for (const chunk of chunks) {
    const existing = existingIndex.get(chunk.hash);
    if (existing && existing.embedding) {
      // Reuse existing embedding
      chunksWithEmbeddings.push({
        ...chunk,
        embedding: existing.embedding,
      });
    } else {
      chunksNeedingEmbeddings.push(chunk);
    }
  }
  
  console.log(
    chalk.blue(
      `[AI Chat] Generating embeddings for ${chunksNeedingEmbeddings.length} chunks ` +
      `(${chunksWithEmbeddings.length} cached)`
    )
  );
  
  if (chunksNeedingEmbeddings.length === 0) {
    return chunksWithEmbeddings;
  }
  
  // Batch embeddings requests (OpenAI supports up to 2048 inputs per request)
  const batchSize = 100;
  
  for (let i = 0; i < chunksNeedingEmbeddings.length; i += batchSize) {
    const batch = chunksNeedingEmbeddings.slice(i, i + batchSize);
    const inputs = batch.map(c => c.text);
    
    try {
      const response = await client.embeddings.create({
        model: options.embeddingsModel,
        input: inputs,
      });
      
      // Match embeddings to chunks
      for (let j = 0; j < batch.length; j++) {
        const embedding = response.data[j].embedding;
        chunksWithEmbeddings.push({
          ...batch[j],
          embedding,
        });
      }
      
      console.log(
        chalk.green(
          `[AI Chat] Generated embeddings ${i + batch.length}/${chunksNeedingEmbeddings.length}`
        )
      );
    } catch (error) {
      console.error(
        chalk.red(`[AI Chat] Error generating embeddings for batch ${i}:`),
        error
      );
      throw error;
    }
  }
  
  return chunksWithEmbeddings;
}

/**
 * Save index to JSON file
 */
async function saveJSONIndex(
  chunks: Chunk[],
  manifest: IndexManifest,
  indexPath: string
): Promise<void> {
  const data = {
    manifest,
    chunks,
  };
  
  // Ensure directory exists
  await fs.mkdir(path.dirname(indexPath), { recursive: true });
  
  // Write index file
  await fs.writeFile(indexPath, JSON.stringify(data, null, 2), 'utf-8');
  
  console.log(chalk.green(`[AI Chat] Index saved to ${indexPath}`));
}

/**
 * Save index to SQLite file (optional)
 */
async function saveSQLiteIndex(
  chunks: Chunk[],
  manifest: IndexManifest,
  indexPath: string
): Promise<void> {
  try {
    const Database = require('better-sqlite3');
    const db = new Database(indexPath);
    
    // Create tables
    db.exec(`
      CREATE TABLE IF NOT EXISTS manifest (
        key TEXT PRIMARY KEY,
        value TEXT
      );
      
      CREATE TABLE IF NOT EXISTS chunks (
        id TEXT PRIMARY KEY,
        docId TEXT,
        permalink TEXT,
        heading TEXT,
        headingId TEXT,
        text TEXT,
        tokens INTEGER,
        hash TEXT,
        embedding BLOB
      );
      
      CREATE INDEX IF NOT EXISTS idx_docId ON chunks(docId);
      CREATE INDEX IF NOT EXISTS idx_permalink ON chunks(permalink);
      CREATE INDEX IF NOT EXISTS idx_hash ON chunks(hash);
    `);
    
    // Insert manifest
    const insertManifest = db.prepare(
      'INSERT OR REPLACE INTO manifest (key, value) VALUES (?, ?)'
    );
    for (const [key, value] of Object.entries(manifest)) {
      insertManifest.run(key, JSON.stringify(value));
    }
    
    // Insert chunks
    const insertChunk = db.prepare(`
      INSERT OR REPLACE INTO chunks 
      (id, docId, permalink, heading, headingId, text, tokens, hash, embedding)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    const insert = db.transaction((chunks: Chunk[]) => {
      for (const chunk of chunks) {
        const embeddingBlob = chunk.embedding 
          ? Buffer.from(new Float32Array(chunk.embedding).buffer)
          : null;
          
        insertChunk.run(
          chunk.id,
          chunk.docId,
          chunk.permalink,
          chunk.heading || null,
          chunk.headingId || null,
          chunk.text,
          chunk.tokens,
          chunk.hash,
          embeddingBlob
        );
      }
    });
    
    insert(chunks);
    db.close();
    
    console.log(chalk.green(`[AI Chat] SQLite index saved to ${indexPath}`));
  } catch (error) {
    console.error(chalk.red('[AI Chat] SQLite not available, using JSON fallback'));
    throw error;
  }
}

/**
 * Build and persist the search index
 */
export async function buildIndex(
  chunks: Chunk[],
  options: PluginOptions,
  outDir: string
): Promise<void> {
  const indexType = options.index!.type;
  const indexPath = options.index!.path || `.docusaurus/ai-index.${indexType}`;
  const fullIndexPath = path.isAbsolute(indexPath) 
    ? indexPath 
    : path.join(outDir, '..', indexPath);
  
  // Load existing index for incremental updates
  const existingIndex = await loadExistingIndex(fullIndexPath);
  
  // Generate embeddings
  const chunksWithEmbeddings = await generateEmbeddings(
    chunks,
    options,
    existingIndex
  );
  
  // Create manifest
  const manifest: IndexManifest = {
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    documentsCount: new Set(chunks.map(c => c.docId)).size,
    chunksCount: chunks.length,
    embeddingsModel: options.embeddingsModel,
  };
  
  // Save based on type
  if (indexType === 'sqlite') {
    try {
      await saveSQLiteIndex(chunksWithEmbeddings, manifest, fullIndexPath);
    } catch {
      // Fallback to JSON
      await saveJSONIndex(
        chunksWithEmbeddings,
        manifest,
        fullIndexPath.replace('.sqlite', '.json')
      );
    }
  } else {
    await saveJSONIndex(chunksWithEmbeddings, manifest, fullIndexPath);
  }
  
  // Also save manifest separately for client
  const manifestPath = path.join(path.dirname(fullIndexPath), 'ai-manifest.json');
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');
}
