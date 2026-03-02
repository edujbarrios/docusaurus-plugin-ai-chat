/**
 * Client-side React hook for AI chat functionality
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import type { ChatResponse, Citation } from '../types';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  timestamp: number;
}

interface UseAiChatOptions {
  endpointUrl?: string | null;
  enableStreaming?: boolean;
  currentRoute?: string;
}

const DEFAULT_ENDPOINT = '/api/ai-chat';

export function useAiChat(options: UseAiChatOptions = {}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  
  // Load history from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem('ai-chat-history');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        setMessages(parsed);
      } catch {
        // Ignore invalid stored data
      }
    }
  }, []);
  
  // Save history to localStorage
  useEffect(() => {
    if (messages.length > 0) {
      localStorage.setItem('ai-chat-history', JSON.stringify(messages));
    }
  }, [messages]);
  
  const sendMessage = useCallback(
    async (content: string) => {
      if (!content.trim()) return;
      
      // Add user message
      const userMessage: Message = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: content.trim(),
        timestamp: Date.now(),
      };
      
      setMessages(prev => [...prev, userMessage]);
      setIsLoading(true);
      setError(null);
      
      // Create abort controller
      abortControllerRef.current = new AbortController();
      
      try {
        const endpoint = options.endpointUrl || DEFAULT_ENDPOINT;
        
        if (options.enableStreaming) {
          await handleStreamingResponse(endpoint, content, userMessage);
        } else {
          await handleNonStreamingResponse(endpoint, content, userMessage);
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          // Request was cancelled
          return;
        }
        
        const errorMessage = err instanceof Error ? err.message : 'Failed to get response';
        setError(errorMessage);
        
        // Add error message
        const errorMsg: Message = {
          id: `error-${Date.now()}`,
          role: 'assistant',
          content: `Error: ${errorMessage}`,
          timestamp: Date.now(),
        };
        setMessages(prev => [...prev, errorMsg]);
      } finally {
        setIsLoading(false);
        abortControllerRef.current = null;
      }
    },
    [options.endpointUrl, options.enableStreaming, options.currentRoute]
  );
  
  const handleNonStreamingResponse = async (
    endpoint: string,
    content: string,
    userMessage: Message
  ) => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: content,
        currentRoute: options.currentRoute,
      }),
      signal: abortControllerRef.current?.signal,
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    
    const data: ChatResponse = await response.json();
    
    const assistantMessage: Message = {
      id: `assistant-${Date.now()}`,
      role: 'assistant',
      content: data.answer,
      citations: data.citations,
      timestamp: Date.now(),
    };
    
    setMessages(prev => [...prev, assistantMessage]);
  };
  
  const handleStreamingResponse = async (
    endpoint: string,
    content: string,
    userMessage: Message
  ) => {
    const streamEndpoint = endpoint.endsWith('/stream') 
      ? endpoint 
      : endpoint + '/stream';
    
    const response = await fetch(streamEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: content,
        currentRoute: options.currentRoute,
      }),
      signal: abortControllerRef.current?.signal,
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    
    if (!reader) {
      throw new Error('Response body is not readable');
    }
    
    let buffer = '';
    let assistantContent = '';
    let citations: Citation[] = [];
    
    // Create assistant message placeholder
    const assistantId = `assistant-${Date.now()}`;
    
    try {
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            
            if (data === '[DONE]') {
              break;
            }
            
            try {
              const parsed = JSON.parse(data);
              
              if (parsed.type === 'token') {
                assistantContent += parsed.data;
                
                // Update message in real-time
                setMessages(prev => {
                  const existing = prev.find(m => m.id === assistantId);
                  if (existing) {
                    return prev.map(m =>
                      m.id === assistantId
                        ? { ...m, content: assistantContent }
                        : m
                    );
                  } else {
                    return [
                      ...prev,
                      {
                        id: assistantId,
                        role: 'assistant' as const,
                        content: assistantContent,
                        timestamp: Date.now(),
                      },
                    ];
                  }
                });
              } else if (parsed.type === 'citations') {
                citations = parsed.data;
              }
            } catch {
              // Ignore parse errors
            }
          }
        }
      }
      
      // Final update with citations
      setMessages(prev =>
        prev.map(m =>
          m.id === assistantId
            ? { ...m, citations }
            : m
        )
      );
    } finally {
      reader.releaseLock();
    }
  };
  
  const clearHistory = useCallback(() => {
    setMessages([]);
    localStorage.removeItem('ai-chat-history');
  }, []);
  
  const cancelRequest = useCallback(() => {
    abortControllerRef.current?.abort();
    setIsLoading(false);
  }, []);
  
  return {
    messages,
    isLoading,
    error,
    sendMessage,
    clearHistory,
    cancelRequest,
  };
}
