/**
 * Shared types used across the plugin
 */

export interface DocMetadata {
  id: string;
  title: string;
  permalink: string;
  filePath: string;
  source: string;
  headings: Heading[];
  codeBlocks: CodeBlock[];
}

export interface Heading {
  level: number;
  text: string;
  id: string;
}

export interface CodeBlock {
  language: string;
  code: string;
  lineStart?: number;
}

export interface Chunk {
  id: string;
  docId: string;
  permalink: string;
  heading?: string;
  headingId?: string;
  text: string;
  tokens: number;
  hash: string;
  embedding?: number[];
}

export interface IndexManifest {
  version: string;
  generatedAt: string;
  documentsCount: number;
  chunksCount: number;
  embeddingsModel: string;
}

export interface SearchResult {
  chunk: Chunk;
  similarity: number;
}

export interface Citation {
  route: string;
  anchor?: string;
  title: string;
  snippet: string;
}

export interface ChatRequest {
  message: string;
  currentRoute?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface ChatResponse {
  answer: string;
  citations: Citation[];
  debug?: {
    topResults: SearchResult[];
    tokensUsed?: number;
  };
}
