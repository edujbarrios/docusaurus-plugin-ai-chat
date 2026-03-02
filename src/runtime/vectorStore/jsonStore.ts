/**
 * Vector store - JSON-based implementation
 */

import type { Chunk, SearchResult } from '../../types';
import fs from 'fs/promises';

/**
 * Calculate cosine similarity between two vectors
 */
function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error('Vectors must have the same length');
  }
  
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export class JSONVectorStore {
  private chunks: Chunk[] = [];
  private loaded = false;
  
  constructor(private indexPath: string) {}
  
  /**
   * Load index from disk
   */
  async load(): Promise<void> {
    if (this.loaded) return;
    
    try {
      const content = await fs.readFile(this.indexPath, 'utf-8');
      const data = JSON.parse(content);
      this.chunks = data.chunks || [];
      this.loaded = true;
    } catch (error) {
      throw new Error(`Failed to load index from ${this.indexPath}: ${error}`);
    }
  }
  
  /**
   * Search for similar chunks
   */
  async search(
    queryEmbedding: number[],
    topK: number,
    filterByRoute?: string
  ): Promise<SearchResult[]> {
    await this.load();
    
    const results: SearchResult[] = [];
    
    for (const chunk of this.chunks) {
      if (!chunk.embedding) continue;
      
      // Optional route filter
      if (filterByRoute && chunk.permalink !== filterByRoute) {
        continue;
      }
      
      const similarity = cosineSimilarity(queryEmbedding, chunk.embedding);
      results.push({ chunk, similarity });
    }
    
    // Sort by similarity descending
    results.sort((a, b) => b.similarity - a.similarity);
    
    // Return top K
    return results.slice(0, topK);
  }
  
  /**
   * Get chunks by document ID
   */
  async getByDocId(docId: string): Promise<Chunk[]> {
    await this.load();
    return this.chunks.filter(c => c.docId === docId);
  }
  
  /**
   * Get chunks by permalink
   */
  async getByPermalink(permalink: string): Promise<Chunk[]> {
    await this.load();
    return this.chunks.filter(c => c.permalink === permalink);
  }
}
