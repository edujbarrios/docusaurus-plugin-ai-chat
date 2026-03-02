/**
 * MDX extraction - parse MDX and extract text, headings, code blocks
 */

import type { Heading, CodeBlock } from '../types';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { mdxFromMarkdown } from 'mdast-util-mdx';
import { mdx } from 'micromark-extension-mdx';
import { toString } from 'mdast-util-to-string';
import matter from 'gray-matter';
import type { Root, Heading as MdastHeading, Code, Content } from 'mdast';

interface ExtractedContent {
  title: string;
  content: string;
  headings: Heading[];
  codeBlocks: CodeBlock[];
}

/**
 * Generate heading ID (similar to Docusaurus)
 */
function generateHeadingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Extract clean text from AST node
 */
function extractText(node: Content): string {
  return toString(node);
}

/**
 * Process AST and extract structured data
 */
function processAST(tree: Root): {
  headings: Heading[];
  codeBlocks: CodeBlock[];
  textContent: string;
} {
  const headings: Heading[] = [];
  const codeBlocks: CodeBlock[] = [];
  const textParts: string[] = [];
  
  function visit(node: Content) {
    // Extract headings
    if (node.type === 'heading') {
      const headingNode = node as MdastHeading;
      const text = extractText(headingNode);
      headings.push({
        level: headingNode.depth,
        text,
        id: generateHeadingId(text),
      });
      textParts.push(`\n${'#'.repeat(headingNode.depth)} ${text}\n`);
    }
    
    // Extract code blocks
    else if (node.type === 'code') {
      const codeNode = node as Code;
      codeBlocks.push({
        language: codeNode.lang || 'text',
        code: codeNode.value,
      });
      // Include code in text for context
      textParts.push(`\n[Code: ${codeNode.lang || 'code'}]\n${codeNode.value}\n`);
    }
    
    // Extract regular text
    else if (node.type === 'paragraph' || node.type === 'text') {
      const text = extractText(node);
      if (text.trim()) {
        textParts.push(text);
      }
    }
    
    // Recurse into children
    if ('children' in node && Array.isArray(node.children)) {
      for (const child of node.children) {
        visit(child as Content);
      }
    }
  }
  
  for (const node of tree.children) {
    visit(node as Content);
  }
  
  return {
    headings,
    codeBlocks,
    textContent: textParts.join('\n').trim(),
  };
}

/**
 * Extract structured content from MDX string
 */
export async function extractFromMDX(
  mdxContent: string,
  filePath: string
): Promise<ExtractedContent> {
  // Parse frontmatter
  const { data: frontmatter, content } = matter(mdxContent);
  
  // Parse MDX to AST
  const tree = fromMarkdown(content, {
    extensions: [mdx()],
    mdastExtensions: [mdxFromMarkdown()],
  });
  
  // Extract data from AST
  const { headings, codeBlocks, textContent } = processAST(tree);
  
  // Determine title from frontmatter or first heading
  const title = 
    frontmatter.title ||
    frontmatter.sidebar_label ||
    headings.find(h => h.level === 1)?.text ||
    'Untitled';
  
  return {
    title,
    content: textContent,
    headings: headings.filter(h => h.level >= 2), // Only h2+ for navigation
    codeBlocks,
  };
}
