/**
 * Type definitions and validation for plugin options
 */

import { Joi } from '@docusaurus/utils-validation';

export type IndexType = 'json' | 'sqlite';

export type ProviderType = 'openai-compatible' | 'ollama';

export interface PluginOptions {
  /** LLM provider type */
  provider: ProviderType;
  
  /** API key for the provider */
  apiKey?: string;
  
  /** Base URL for OpenAI-compatible APIs */
  baseUrl?: string;
  
  /** Model name for chat completion */
  model: string;
  
  /** Model name for embeddings */
  embeddingsModel: string;
  
  /** Token size for chunks */
  chunkSizeTokens?: number;
  
  /** Token overlap between chunks */
  chunkOverlapTokens?: number;
  
  /** Number of top similar chunks to retrieve */
  topK?: number;
  
  /** Prefer chunks from current page */
  preferCurrentPage?: boolean;
  
  /** Enable streaming responses (SSE) */
  enableStreaming?: boolean;
  
  /** Index configuration */
  index?: {
    type: IndexType;
    path?: string;
  };
  
  /** External endpoint URL (alternative to local server) */
  endpointUrl?: string | null;
  
  /** Maximum tokens in context */
  maxTokensContext?: number;
  
  /** Enable rate limiting */
  enableRateLimit?: boolean;
  
  /** Requests per minute per IP */
  rateLimitPerMinute?: number;
  
  /** Content directories to index (fallback if can't access plugin-content-docs) */
  contentDirs?: string[];
}

export const DEFAULT_OPTIONS: Required<Omit<PluginOptions, 'apiKey' | 'baseUrl' | 'endpointUrl'>> & {
  apiKey: string | undefined;
  baseUrl: string | undefined;
  endpointUrl: string | null;
} = {
  provider: 'openai-compatible',
  apiKey: undefined,
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  embeddingsModel: 'text-embedding-3-small',
  chunkSizeTokens: 800,
  chunkOverlapTokens: 80,
  topK: 6,
  preferCurrentPage: true,
  enableStreaming: true,
  index: {
    type: 'json',
    path: '.docusaurus/ai-index.json',
  },
  endpointUrl: null,
  maxTokensContext: 4000,
  enableRateLimit: true,
  rateLimitPerMinute: 20,
  contentDirs: ['docs'],
};

const OptionsSchema = Joi.object<PluginOptions>({
  provider: Joi.string().valid('openai-compatible', 'ollama').default(DEFAULT_OPTIONS.provider),
  apiKey: Joi.string().optional(),
  baseUrl: Joi.string().uri().optional().default(DEFAULT_OPTIONS.baseUrl),
  model: Joi.string().required(),
  embeddingsModel: Joi.string().required(),
  chunkSizeTokens: Joi.number().min(100).max(2000).default(DEFAULT_OPTIONS.chunkSizeTokens),
  chunkOverlapTokens: Joi.number().min(0).max(500).default(DEFAULT_OPTIONS.chunkOverlapTokens),
  topK: Joi.number().min(1).max(20).default(DEFAULT_OPTIONS.topK),
  preferCurrentPage: Joi.boolean().default(DEFAULT_OPTIONS.preferCurrentPage),
  enableStreaming: Joi.boolean().default(DEFAULT_OPTIONS.enableStreaming),
  index: Joi.object({
    type: Joi.string().valid('json', 'sqlite').default('json'),
    path: Joi.string().optional(),
  }).default(DEFAULT_OPTIONS.index),
  endpointUrl: Joi.string().uri().allow(null).optional().default(null),
  maxTokensContext: Joi.number().min(1000).max(16000).default(DEFAULT_OPTIONS.maxTokensContext),
  enableRateLimit: Joi.boolean().default(DEFAULT_OPTIONS.enableRateLimit),
  rateLimitPerMinute: Joi.number().min(1).max(1000).default(DEFAULT_OPTIONS.rateLimitPerMinute),
  contentDirs: Joi.array().items(Joi.string()).default(DEFAULT_OPTIONS.contentDirs),
});

export function validateOptions({
  options,
  validate,
}: {
  options: Partial<PluginOptions>;
  validate: (schema: Joi.ObjectSchema, opts: unknown) => PluginOptions;
}): PluginOptions {
  const validatedOptions = validate(OptionsSchema, options);
  
  // Additional validation logic
  if (!validatedOptions.endpointUrl && !validatedOptions.apiKey) {
    console.warn(
      '[docusaurus-plugin-ai-chat] Warning: No apiKey or endpointUrl provided. ' +
      'The plugin will not function properly without one of these.'
    );
  }
  
  return validatedOptions;
}
