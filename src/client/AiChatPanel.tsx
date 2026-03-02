/**
 * Main AI Chat Panel React component
 */

import React, { useState, useRef, useEffect } from 'react';
import { useAiChat, Message } from './useAiChat';
import styles from './styles.module.css';

interface AiChatPanelProps {
  config?: {
    endpointUrl?: string | null;
    enableStreaming?: boolean;
  };
}

export function AiChatPanel({ config }: AiChatPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Get current route
  const currentRoute = typeof window !== 'undefined' ? window.location.pathname : undefined;
  
  const { messages, isLoading, error, sendMessage, clearHistory, cancelRequest } = useAiChat({
    endpointUrl: config?.endpointUrl,
    enableStreaming: config?.enableStreaming,
    currentRoute,
  });
  
  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputValue.trim() && !isLoading) {
      sendMessage(inputValue);
      setInputValue('');
    }
  };
  
  const handleQuickAction = (action: string) => {
    const actionMessages: Record<string, string> = {
      summarize: 'Can you summarize this page for me?',
      explain: 'Can you explain the main concepts on this page?',
    };
    
    const message = actionMessages[action];
    if (message) {
      sendMessage(message);
    }
  };
  
  if (!isOpen) {
    return (
      <button
        className={styles.floatingButton}
        onClick={() => setIsOpen(true)}
        aria-label="Open AI Chat"
        title="Ask AI about the documentation"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
        </svg>
      </button>
    );
  }
  
  return (
    <div className={styles.panel}>
      {/* Header */}
      <div className={styles.header}>
        <h3 className={styles.title}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <circle cx="12" cy="12" r="10" strokeWidth={2} />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} 
                  d="M12 6v6l4 2" />
          </svg>
          AI Documentation Assistant
        </h3>
        <div className={styles.headerActions}>
          {messages.length > 0 && (
            <button
              className={styles.clearButton}
              onClick={clearHistory}
              title="Clear history"
            >
              Clear
            </button>
          )}
          <button
            className={styles.closeButton}
            onClick={() => setIsOpen(false)}
            aria-label="Close"
          >
            ×
          </button>
        </div>
      </div>
      
      {/* Quick actions */}
      {messages.length === 0 && (
        <div className={styles.quickActions}>
          <button
            className={styles.quickAction}
            onClick={() => handleQuickAction('summarize')}
          >
            📝 Summarize this page
          </button>
          <button
            className={styles.quickAction}
            onClick={() => handleQuickAction('explain')}
          >
            💡 Explain main concepts
          </button>
        </div>
      )}
      
      {/* Messages */}
      <div className={styles.messages}>
        {messages.map(message => (
          <MessageBubble key={message.id} message={message} />
        ))}
        
        {isLoading && (
          <div className={styles.messageBubbleAssistant}>
            <div className={styles.loadingDots}>
              <span></span>
              <span></span>
              <span></span>
            </div>
          </div>
        )}
        
        {error && (
          <div className={styles.error}>
            Error: {error}
          </div>
        )}
        
        <div ref={messagesEndRef} />
      </div>
      
      {/* Input */}
      <form className={styles.inputForm} onSubmit={handleSubmit}>
        <input
          type="text"
          className={styles.input}
          placeholder="Ask about the documentation..."
          value={inputValue}
          onChange={e => setInputValue(e.target.value)}
          disabled={isLoading}
        />
        {isLoading ? (
          <button
            type="button"
            className={styles.cancelButton}
            onClick={cancelRequest}
          >
            Cancel
          </button>
        ) : (
          <button
            type="submit"
            className={styles.sendButton}
            disabled={!inputValue.trim()}
          >
            Send
          </button>
        )}
      </form>
    </div>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user';
  
  return (
    <div className={isUser ? styles.messageBubbleUser : styles.messageBubbleAssistant}>
      <div className={styles.messageContent}>
        <MarkdownContent content={message.content} />
      </div>
      
      {message.citations && message.citations.length > 0 && (
        <div className={styles.citations}>
          <div className={styles.citationsTitle}>Sources:</div>
          {message.citations.map((citation, idx) => (
            <a
              key={idx}
              href={citation.route + (citation.anchor ? `#${citation.anchor}` : '')}
              className={styles.citation}
              title={citation.snippet}
            >
              📄 {citation.title}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function MarkdownContent({ content }: { content: string }) {
  // Simple markdown rendering (basic support)
  // In production, you might want to use a library like react-markdown
  const renderContent = () => {
    let html = content;
    
    // Code blocks
    html = html.replace(/```(\w+)?\n([\s\S]*?)```/g, (_, lang, code) => {
      return `<pre><code class="language-${lang || 'text'}">${escapeHtml(code.trim())}</code></pre>`;
    });
    
    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    
    // Bold
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    
    // Italic
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    
    // Links
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    
    // Line breaks
    html = html.replace(/\n/g, '<br />');
    
    return html;
  };
  
  return (
    <div
      className={styles.markdown}
      dangerouslySetInnerHTML={{ __html: renderContent() }}
    />
  );
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
