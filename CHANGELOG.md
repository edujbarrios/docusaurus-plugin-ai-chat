# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-03-02

### Added
- Initial release of docusaurus-plugin-ai-chat
- AI-powered contextual chat with RAG (Retrieval Augmented Generation)
- Build-time indexing of MDX documentation
- OpenAI-compatible API integration
- Semantic search with embeddings
- Smart citations linking back to source documents
- Real-time SSE streaming responses
- React UI components with dark/light theme support
- Express server handler with rate limiting
- Prompt injection security guards
- JSON and SQLite index storage options
- Incremental indexing with hash-based caching
- Configurable chunking and retrieval parameters
- Complete example Docusaurus site
- Comprehensive documentation

### Security
- Prompt injection detection and prevention
- Input sanitization
- Context size limits
- Rate limiting (20 req/min default)
- Defensive system prompts

[0.1.0]: https://github.com/edujbarrios/docusaurus-plugin-ai-chat/releases/tag/v0.1.0
