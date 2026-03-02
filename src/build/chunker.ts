/**
 * Content chunking - split documents into semantic chunks with overlap
 */

import type { DocMetadata, Chunk } from '../types';
import crypto from 'crypto';

/**
 * Simple token estimation (rough approximation)
 * More accurate would use tiktoken, but this avoids the dependency
 */
function estimateTokens(text: string): number {
  // Rough estimation: ~4 chars per token on average
  return Math.ceil(text.length / 4);
}

/**
 * Split text by sentences (basic sentence boundary detection)
 */
function splitIntoSentences(text: string): string[] {
  return text
    .split(/([.!?]+\s+|\n\n+)/)
    .reduce((acc: string[], part, i, arr) => {
      if (i % 2 === 0 && part.trim()) {
        const sentence = part + (arr[i + 1] || '');
        acc.push(sentence.trim());
      }
      return acc;
    }, []);
}

/**
 * Create hash for chunk deduplication
 */
function createHash(text: string): string {
  return crypto.createHash('md5').update(text).digest('hex');
}

/**
 * Create chunks from a section of text
 */
function createChunks(
  text: string,
  docId: string,
  permalink: string,
  heading: string | undefined,
  headingId: string | undefined,
  chunkSizeTokens: number,
  overlapTokens: number
): Chunk[] {
  const chunks: Chunk[] = [];
  const sentences = splitIntoSentences(text);
  
  if (sentences.length === 0) {
    return chunks;
  }
  
  let currentChunk = '';
  let currentTokens = 0;
  
  for (let i = 0; i < sentences.length; i++) {
    const sentence = sentences[i];
    const sentenceTokens = estimateTokens(sentence);
    
    // If single sentence exceeds chunk size, add it anyway (truncation handled later)
    if (sentenceTokens > chunkSizeTokens && currentChunk === '') {
      chunks.push({
        id: `${docId}:${chunks.length}`,
        docId,
        permalink,
        heading,
        headingId,
        text: sentence,
        tokens: sentenceTokens,
        hash: createHash(sentence),
      });
      continue;
    }
    
    // If adding this sentence exceeds chunk size, finalize current chunk
    if (currentTokens + sentenceTokens > chunkSizeTokens && currentChunk !== '') {
      chunks.push({
        id: `${docId}:${chunks.length}`,
        docId,
        permalink,
        heading,
        headingId,
        text: currentChunk.trim(),
        tokens: currentTokens,
        hash: createHash(currentChunk.trim()),
      });
      
      // Start new chunk with overlap
      // Take last N tokens as overlap
      const overlapText = getLastTokens(currentChunk, overlapTokens);
      currentChunk = overlapText + ' ' + sentence;
      currentTokens = estimateTokens(currentChunk);
    } else {
      // Add sentence to current chunk
      currentChunk += (currentChunk ? ' ' : '') + sentence;
      currentTokens += sentenceTokens;
    }
  }
  
  // Add final chunk if any
  if (currentChunk.trim()) {
    chunks.push({
      id: `${docId}:${chunks.length}`,
      docId,
      permalink,
      heading,
      headingId,
      text: currentChunk.trim(),
      tokens: currentTokens,
      hash: createHash(currentChunk.trim()),
    });
  }
  
  return chunks;
}

/**
 * Get last N tokens from text (approximate)
 */
function getLastTokens(text: string, tokens: number): string {
  const approxChars = tokens * 4;
  return text.slice(-approxChars);
}

/**
 * Chunk a document by sections (headings)
 */
export function chunkDocument(
  doc: DocMetadata,
  chunkSizeTokens: number,
  overlapTokens: number
): Chunk[] {
  const allChunks: Chunk[] = [];
  
  // If no headings, chunk the whole document
  if (doc.headings.length === 0) {
    const chunks = createChunks(
      doc.source,
      doc.id,
      doc.permalink,
      doc.title,
      undefined,
      chunkSizeTokens,
      overlapTokens
    );
    allChunks.push(...chunks);
    return allChunks;
  }
  
  // Split content by headings and chunk each section
  let lastPos = 0;
  const lines = doc.source.split('\n');
  
  for (let i = 0; i < doc.headings.length; i++) {
    const heading = doc.headings[i];
    const nextHeading = doc.headings[i + 1];
    
    // Find heading position in text
    const headingPattern = new RegExp(`^#{${heading.level}}\\s+${heading.text}`, 'i');
    let headingLineIndex = lines.findIndex((line, idx) => 
      idx >= lastPos && headingPattern.test(line)
    );
    
    if (headingLineIndex === -1) {
      headingLineIndex = lastPos;
    }
    
    // Extract text between this heading and next
    const endLineIndex = nextHeading 
      ? lines.findIndex((line, idx) => 
          idx > headingLineIndex && 
          new RegExp(`^#{${nextHeading.level}}\\s+${nextHeading.text}`, 'i').test(line)
        )
      : lines.length;
    
    const sectionText = lines
      .slice(headingLineIndex + 1, endLineIndex === -1 ? lines.length : endLineIndex)
      .join('\n')
      .trim();
    
    if (sectionText) {
      const chunks = createChunks(
        sectionText,
        doc.id,
        doc.permalink,
        heading.text,
        heading.id,
        chunkSizeTokens,
        overlapTokens
      );
      allChunks.push(...chunks);
    }
    
    lastPos = endLineIndex === -1 ? lines.length : endLineIndex;
  }
  
  return allChunks;
}
