/**
 * Express server handler for local API mode
 */

import express, { Request, Response } from 'express';
import type { PluginOptions } from '../options';
import type { ChatRequest } from '../types';
import { RAGEngine } from '../runtime/ragEngine';
import path from 'path';

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

/**
 * Simple in-memory rate limiter
 */
class RateLimiter {
  private limits = new Map<string, RateLimitEntry>();
  
  constructor(
    private requestsPerMinute: number
  ) {}
  
  check(ip: string): boolean {
    const now = Date.now();
    const entry = this.limits.get(ip);
    
    if (!entry || now > entry.resetTime) {
      this.limits.set(ip, {
        count: 1,
        resetTime: now + 60000, // 1 minute
      });
      return true;
    }
    
    if (entry.count >= this.requestsPerMinute) {
      return false;
    }
    
    entry.count++;
    return true;
  }
  
  cleanup() {
    const now = Date.now();
    for (const [ip, entry] of this.limits.entries()) {
      if (now > entry.resetTime) {
        this.limits.delete(ip);
      }
    }
  }
}

/**
 * Create Express handler for AI chat API
 */
export function createHandler(
  options: PluginOptions,
  indexPath: string
): express.Express {
  const app = express();
  const ragEngine = new RAGEngine(options, indexPath);
  const rateLimiter = options.enableRateLimit
    ? new RateLimiter(options.rateLimitPerMinute!)
    : null;
  
  // Cleanup rate limiter periodically
  if (rateLimiter) {
    setInterval(() => rateLimiter.cleanup(), 60000);
  }
  
  app.use(express.json());
  
  // CORS middleware
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    
    if (req.method === 'OPTIONS') {
      res.sendStatus(200);
      return;
    }
    
    next();
  });
  
  // Rate limiting middleware
  if (rateLimiter) {
    app.use((req, res, next) => {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      
      if (!rateLimiter.check(ip)) {
        res.status(429).json({
          error: 'Rate limit exceeded. Please try again later.',
        });
        return;
      }
      
      next();
    });
  }
  
  /**
   * POST /api/ai-chat - Non-streaming chat
   */
  app.post('/api/ai-chat', async (req: Request, res: Response) => {
    try {
      const chatRequest: ChatRequest = req.body;
      
      if (!chatRequest.message) {
        res.status(400).json({ error: 'Message is required' });
        return;
      }
      
      const response = await ragEngine.generateAnswer(chatRequest);
      res.json(response);
    } catch (error) {
      console.error('[AI Chat API] Error:', error);
      res.status(500).json({
        error: 'Failed to generate response',
        details: error instanceof Error ? error.message : String(error),
      });
    }
  });
  
  /**
   * POST /api/ai-chat/stream - Streaming chat with SSE
   */
  app.post('/api/ai-chat/stream', async (req: Request, res: Response) => {
    try {
      const chatRequest: ChatRequest = req.body;
      
      if (!chatRequest.message) {
        res.status(400).json({ error: 'Message is required' });
        return;
      }
      
      // Set up SSE
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      
      // Stream response
      for await (const chunk of ragEngine.generateStreamingAnswer(chatRequest)) {
        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
      }
      
      res.write('data: [DONE]\n\n');
      res.end();
    } catch (error) {
      console.error('[AI Chat API] Stream error:', error);
      res.write(`data: ${JSON.stringify({ 
        type: 'error', 
        data: 'Stream failed' 
      })}\n\n`);
      res.end();
    }
  });
  
  /**
   * GET /api/ai-chat/health - Health check
   */
  app.get('/api/ai-chat/health', (req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });
  
  return app;
}

/**
 * Start standalone server (for testing or separate deployment)
 */
export function startServer(
  options: PluginOptions,
  indexPath: string,
  port: number = 3001
): void {
  const app = createHandler(options, indexPath);
  
  app.listen(port, () => {
    console.log(`[AI Chat API] Server running on http://localhost:${port}`);
  });
}
