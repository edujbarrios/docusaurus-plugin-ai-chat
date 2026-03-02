/**
 * Client module - injects the AI chat panel into Docusaurus
 */

import React from 'react';
import { AiChatPanel } from './AiChatPanel';
import ExecutionEnvironment from '@docusaurus/ExecutionEnvironment';

// Only run on client side
if (ExecutionEnvironment.canUseDOM) {
  // Get plugin config from global data
  const getPluginConfig = () => {
    try {
      // @ts-ignore - Docusaurus global data
      const globalData = window.docusaurus?.globalData?.['docusaurus-plugin-ai-chat'];
      return globalData?.config || {};
    } catch {
      return {};
    }
  };
  
  // Wait for DOM to be ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectPanel);
  } else {
    injectPanel();
  }
  
  function injectPanel() {
    // Create container for AI chat panel
    const container = document.createElement('div');
    container.id = 'ai-chat-root';
    document.body.appendChild(container);
    
    // Render panel
    import('react-dom/client').then(({ createRoot }) => {
      const root = createRoot(container);
      const config = getPluginConfig();
      root.render(React.createElement(AiChatPanel, { config }));
    });
  }
}

export default {};
