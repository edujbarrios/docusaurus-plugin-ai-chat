/**
 * OpenAI-compatible LLM provider
 */

import OpenAI from 'openai';
import type { PluginOptions } from '../../options';

export interface GenerateOptions {
  prompt: string;
  systemPrompt: string;
  maxTokens?: number;
  temperature?: number;
  stream?: boolean;
}

export class OpenAICompatibleProvider {
  private client: OpenAI;
  
  constructor(private options: PluginOptions) {
    this.client = new OpenAI({
      apiKey: options.apiKey,
      baseURL: options.baseUrl,
    });
  }
  
  /**
   * Generate embeddings for text
   */
  async generateEmbedding(text: string): Promise<number[]> {
    const response = await this.client.embeddings.create({
      model: this.options.embeddingsModel,
      input: text,
    });
    
    return response.data[0].embedding;
  }
  
  /**
   * Generate chat completion
   */
  async generateCompletion(options: GenerateOptions): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.options.model,
      messages: [
        { role: 'system', content: options.systemPrompt },
        { role: 'user', content: options.prompt },
      ],
      max_tokens: options.maxTokens || 1000,
      temperature: options.temperature || 0.7,
      stream: false,
    });
    
    return response.choices[0]?.message?.content || '';
  }
  
  /**
   * Generate streaming chat completion
   */
  async *generateStreamingCompletion(
    options: GenerateOptions
  ): AsyncGenerator<string, void, unknown> {
    const stream = await this.client.chat.completions.create({
      model: this.options.model,
      messages: [
        { role: 'system', content: options.systemPrompt },
        { role: 'user', content: options.prompt },
      ],
      max_tokens: options.maxTokens || 1000,
      temperature: options.temperature || 0.7,
      stream: true,
    });
    
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        yield content;
      }
    }
  }
}
