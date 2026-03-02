/**
 * RAG Engine - orchestrates retrieval and generation
 */

import type { ChatRequest, ChatResponse, Citation, SearchResult } from '../types';
import type { PluginOptions } from '../options';
import { JSONVectorStore } from './vectorStore/jsonStore';
import { OpenAICompatibleProvider } from './providers/openaiCompatible';
import {
  DEFENSIVE_SYSTEM_PROMPT,
  sanitizeInput,
  sanitizeContext,
  truncateContext,
  detectPromptInjection,
} from './security/promptGuards';

export class RAGEngine {
  private vectorStore: JSONVectorStore;
  private provider: OpenAICompatibleProvider;
  
  constructor(
    private options: PluginOptions,
    indexPath: string
  ) {
    this.vectorStore = new JSONVectorStore(indexPath);
    this.provider = new OpenAICompatibleProvider(options);
  }
  
  /**
   * Retrieve relevant chunks for a query
   */
  private async retrieve(
    query: string,
    currentRoute?: string
  ): Promise<SearchResult[]> {
    // Generate embedding for query
    const queryEmbedding = await this.provider.generateEmbedding(query);
    
    // Search vector store
    let results = await this.vectorStore.search(
      queryEmbedding,
      this.options.topK! * 2 // Get more initially for filtering
    );
    
    // If preferCurrentPage, boost scores for current page
    if (this.options.preferCurrentPage && currentRoute) {
      results = results.map(result => {
        if (result.chunk.permalink === currentRoute) {
          return {
            ...result,
            similarity: result.similarity * 1.3, // Boost current page
          };
        }
        return result;
      });
      
      // Re-sort after boosting
      results.sort((a, b) => b.similarity - a.similarity);
    }
    
    // Return top K
    return results.slice(0, this.options.topK!);
  }
  
  /**
   * Build context from search results
   */
  private buildContext(results: SearchResult[]): string {
    const contextParts = results.map((result, idx) => {
      const chunk = result.chunk;
      let context = `[Document ${idx + 1}]\n`;
      context += `Source: ${chunk.permalink}`;
      if (chunk.headingId) {
        context += `#${chunk.headingId}`;
      }
      context += '\n';
      if (chunk.heading) {
        context += `Section: ${chunk.heading}\n`;
      }
      context += `\n${chunk.text}\n`;
      return context;
    });
    
    return contextParts.join('\n---\n\n');
  }
  
  /**
   * Extract citations from search results
   */
  private extractCitations(results: SearchResult[]): Citation[] {
    return results.map(result => {
      const chunk = result.chunk;
      return {
        route: chunk.permalink,
        anchor: chunk.headingId,
        title: chunk.heading || chunk.docId,
        snippet: chunk.text.slice(0, 150) + (chunk.text.length > 150 ? '...' : ''),
      };
    });
  }
  
  /**
   * Generate answer for a chat request
   */
  async generateAnswer(request: ChatRequest): Promise<ChatResponse> {
    // Sanitize input
    const sanitizedMessage = sanitizeInput(request.message);
    
    // Check for prompt injection
    if (detectPromptInjection(sanitizedMessage)) {
      return {
        answer: 'I detected a potentially unsafe input. Please rephrase your question.',
        citations: [],
      };
    }
    
    // Retrieve relevant chunks
    const results = await this.retrieve(
      sanitizedMessage,
      request.currentRoute
    );
    
    if (results.length === 0) {
      return {
        answer: "I couldn't find relevant information in the documentation to answer your question.",
        citations: [],
      };
    }
    
    // Build context
    let context = this.buildContext(results);
    context = sanitizeContext(context);
    context = truncateContext(context, this.options.maxTokensContext!);
    
    // Build prompt
    const prompt = `Context from documentation:

${context}

---

Question: ${sanitizedMessage}

Please answer the question based on the provided documentation context. Include specific references to the sources when possible.`;
    
    // Generate answer
    const answer = await this.provider.generateCompletion({
      prompt,
      systemPrompt: DEFENSIVE_SYSTEM_PROMPT,
      maxTokens: 1000,
      temperature: 0.7,
    });
    
    // Extract citations
    const citations = this.extractCitations(results);
    
    return {
      answer,
      citations,
      debug: this.options.topK! > 0 ? {
        topResults: results.slice(0, 3).map(r => ({
          ...r,
          chunk: {
            ...r.chunk,
            embedding: undefined, // Don't send embeddings in debug
          },
        })),
      } : undefined,
    };
  }
  
  /**
   * Generate streaming answer
   */
  async *generateStreamingAnswer(
    request: ChatRequest
  ): AsyncGenerator<{ type: 'token' | 'citations'; data: any }, void, unknown> {
    // Sanitize input
    const sanitizedMessage = sanitizeInput(request.message);
    
    // Check for prompt injection
    if (detectPromptInjection(sanitizedMessage)) {
      yield {
        type: 'token',
        data: 'I detected a potentially unsafe input. Please rephrase your question.',
      };
      return;
    }
    
    // Retrieve relevant chunks
    const results = await this.retrieve(
      sanitizedMessage,
      request.currentRoute
    );
    
    if (results.length === 0) {
      yield {
        type: 'token',
        data: "I couldn't find relevant information in the documentation to answer your question.",
      };
      return;
    }
    
    // Build context
    let context = this.buildContext(results);
    context = sanitizeContext(context);
    context = truncateContext(context, this.options.maxTokensContext!);
    
    // Build prompt
    const prompt = `Context from documentation:

${context}

---

Question: ${sanitizedMessage}

Please answer the question based on the provided documentation context. Include specific references to the sources when possible.`;
    
    // Stream tokens
    for await (const token of this.provider.generateStreamingCompletion({
      prompt,
      systemPrompt: DEFENSIVE_SYSTEM_PROMPT,
      maxTokens: 1000,
      temperature: 0.7,
    })) {
      yield { type: 'token', data: token };
    }
    
    // Send citations at the end
    const citations = this.extractCitations(results);
    yield { type: 'citations', data: citations };
  }
}
