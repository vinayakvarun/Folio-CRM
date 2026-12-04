import { formatAuditStamp, sanitizeImageSrc } from './supabaseMappers';

export interface MarkdownExportInput {
  title: string;
  clientName: string;
  category: string;
  status: string;
  tags: string[];
  updatedByName?: string | null;
  updatedAt: string;
  contentHtml: string;
}

const VOID_TAGS = new Set(['br', 'hr', 'img', 'input']);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

interface HtmlElementNode {
  type: 'element';
  tag: string;
  attrs: Record<string, string>;
  children: HtmlNode[];
}

interface HtmlTextNode {
  type: 'text';
  value: string;
}

type HtmlNode = HtmlElementNode | HtmlTextNode;

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (_match, entity) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? `&${entity};`;
  });
}

function parseAttributes(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex =
    /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null = attrRegex.exec(raw);
  while (match !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = decodeHtmlEntities(val);
    match = attrRegex.exec(raw);
  }
  return attrs;
}

function parseHtmlTree(html: string): HtmlNode[] {
  const root: HtmlElementNode = {
    type: 'element',
    tag: 'root',
    attrs: {},
    children: [],
  };
  const stack: HtmlElementNode[] = [root];
  const tokenRegex = /<!--[\s\S]*?-->|<\/?[^>]+>|[^<]+/g;

  let match: RegExpExecArray | null = tokenRegex.exec(html);
  while (match !== null) {
    const token = match[0];
    const current = stack[stack.length - 1];

    if (token.startsWith('<!--')) {
      // Ignore HTML comments
    } else if (token.startsWith('</')) {
      const closeTag = token.slice(2, -1).trim().toLowerCase();
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tag === closeTag) {
          stack.length = i;
          break;
        }
      }
    } else if (token.startsWith('<')) {
      const selfClosing = token.endsWith('/>');
      const inner = token.slice(1, selfClosing ? -2 : -1).trim();
      const spaceIndex = inner.search(/\s/);
      const tag = (
        spaceIndex === -1 ? inner : inner.slice(0, spaceIndex)
      ).toLowerCase();
      const rawAttrs = spaceIndex === -1 ? '' : inner.slice(spaceIndex + 1);

      if (tag) {
        const node: HtmlElementNode = {
          type: 'element',
          tag,
          attrs: parseAttributes(rawAttrs),
          children: [],
        };
        current.children.push(node);
        if (!selfClosing && !VOID_TAGS.has(tag)) {
          stack.push(node);
        }
      }
    } else {
      current.children.push({
        type: 'text',
        value: decodeHtmlEntities(token),
      });
    }

    match = tokenRegex.exec(html);
  }

  return root.children;
}

function sanitizeLinkHref(rawHref: string): string | null {
  const trimmed = rawHref.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('mailto:')
  ) {
    return trimmed;
  }
  return null;
}

function getRawText(nodes: HtmlNode[]): string {
  return nodes
    .map((node) =>
      node.type === 'text' ? node.value : getRawText(node.children),
    )
    .join('');
}

function renderInline(nodes: HtmlNode[]): string {
  let out = '';

  for (const node of nodes) {
    if (node.type === 'text') {
      out += node.value.replace(/\s+/g, ' ');
      continue;
    }

    const { tag, attrs, children } = node;
    switch (tag) {
      case 'br':
        out += '  \n';
        break;
      case 'strong':
      case 'b': {
        const inner = renderInline(children).trim();
        if (inner) out += `**${inner}**`;
        break;
      }
      case 'em':
      case 'i': {
        const inner = renderInline(children).trim();
        if (inner) out += `*${inner}*`;
        break;
      }
      case 's':
      case 'del':
      case 'strike': {
        const inner = renderInline(children).trim();
        if (inner) out += `~~${inner}~~`;
        break;
      }
      case 'code': {
        const raw = getRawText(children).replace(/`/g, '\\`');
        if (raw) out += `\`${raw}\``;
        break;
      }
      case 'a': {
        const label = renderInline(children).trim();
        const safeHref = sanitizeLinkHref(attrs.href ?? '');
        if (safeHref && label) {
          out += `[${label}](${safeHref})`;
        } else {
          out += label;
        }
        break;
      }
      case 'img': {
        const safeSrc = sanitizeImageSrc(attrs.src ?? '');
        if (safeSrc) {
          const alt = (attrs.alt || attrs.title || 'Image').replace(
            /[\[\]]/g,
            '',
          );
          out += `![${alt}](${safeSrc})`;
        }
        break;
      }
      case 'label':
      case 'input':
        // Handled at taskItem level
        break;
      default:
        out += renderInline(children);
        break;
    }
  }

  return out;
}

function renderList(
  listNode: HtmlElementNode,
  depth: number,
): string {
  const isOrdered = listNode.tag === 'ol';
  const isTaskList =
    (listNode.attrs['data-type'] ?? '').toLowerCase() === 'tasklist';
  const indent = '  '.repeat(depth);
  const lines: string[] = [];
  let orderIndex = 1;

  for (const child of listNode.children) {
    if (child.type !== 'element' || child.tag !== 'li') continue;

    const checked = child.attrs['data-checked'] === 'true';
    const prefix = isTaskList
      ? `${indent}- [${checked ? 'x' : ' '}] `
      : isOrdered
        ? `${indent}${orderIndex}. `
        : `${indent}- `;

    if (isOrdered) orderIndex += 1;

    const inlineParts: string[] = [];
    const nestedBlocks: string[] = [];

    const collectItemContent = (nodes: HtmlNode[]) => {
      for (const itemChild of nodes) {
        if (itemChild.type === 'text') {
          const cleaned = itemChild.value.replace(/\s+/g, ' ').trim();
          if (cleaned) inlineParts.push(cleaned);
        } else if (itemChild.tag === 'label' || itemChild.tag === 'input') {
          // Skip TipTap checkbox wrapper
        } else if (itemChild.tag === 'ul' || itemChild.tag === 'ol') {
          nestedBlocks.push(renderList(itemChild, depth + 1));
        } else if (itemChild.tag === 'div') {
          collectItemContent(itemChild.children);
        } else if (itemChild.tag === 'p') {
          const text = renderInline(itemChild.children).trim();
          if (text) inlineParts.push(text);
        } else {
          const text = renderInline([itemChild]).trim();
          if (text) inlineParts.push(text);
        }
      }
    };

    collectItemContent(child.children);
    lines.push(`${prefix}${inlineParts.join(' ').trim()}`.trimEnd());
    for (const nested of nestedBlocks) {
      if (nested) lines.push(nested);
    }
  }

  return lines.join('\n');
}

function renderBlock(node: HtmlNode): string {
  if (node.type === 'text') {
    return node.value.replace(/\s+/g, ' ').trim();
  }

  const { tag, attrs, children } = node;

  switch (tag) {
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6': {
      const level = Number.parseInt(tag.slice(1), 10);
      const text = renderInline(children).trim();
      return text ? `${'#'.repeat(level)} ${text}` : '';
    }
    case 'p': {
      return renderInline(children).trim();
    }
    case 'hr':
      return '---';
    case 'pre': {
      const codeNode = children.find(
        (child): child is HtmlElementNode =>
          child.type === 'element' && child.tag === 'code',
      );
      const langClass = codeNode?.attrs.class ?? '';
      const langMatch = /language-([a-zA-Z0-9_-]+)/.exec(langClass);
      const lang = langMatch ? langMatch[1] : '';
      const rawCode = getRawText(codeNode ? codeNode.children : children)
        .replace(/\r\n/g, '\n')
        .replace(/\n$/, '');
      return `\`\`\`${lang}\n${rawCode}\n\`\`\``;
    }
    case 'blockquote': {
      const inner = renderBlocks(children);
      if (!inner) return '';
      return inner
        .split('\n')
        .map((line) => (line ? `> ${line}` : '>'))
        .join('\n');
    }
    case 'ul':
    case 'ol':
      return renderList(node, 0);
    case 'img': {
      const safeSrc = sanitizeImageSrc(attrs.src ?? '');
      if (!safeSrc) return '';
      const alt = (attrs.alt || attrs.title || 'Image').replace(/[\[\]]/g, '');
      return `![${alt}](${safeSrc})`;
    }
    case 'script':
    case 'style':
      return '';
    default:
      return renderBlocks(children);
  }
}

function renderBlocks(nodes: HtmlNode[]): string {
  const blocks: string[] = [];
  for (const node of nodes) {
    const rendered = renderBlock(node).trim();
    if (rendered) {
      blocks.push(rendered);
    }
  }
  return blocks.join('\n\n');
}

/**
 * Converts TipTap HTML document body into clean GitHub-flavored Markdown.
 */
export function htmlToMarkdown(html: string): string {
  if (!html || !html.trim()) return '';
  const nodes = parseHtmlTree(html);
  return renderBlocks(nodes).trim();
}

/**
 * Produces a safe, cross-platform (Windows/macOS/Linux) `.md` filename.
 */
export function sanitizeExportFilename(title: string): string {
  const cleaned = (title || '')
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  return `${cleaned || 'untitled-document'}.md`;
}

/**
 * Builds the complete Markdown export document including title, client metadata,
 * tags, audit timestamp, and rich body.
 */
export function buildDocumentMarkdown(input: MarkdownExportInput): string {
  const title = input.title.trim() || 'Untitled Document';
  const metaParts: string[] = [
    `**Client:** ${input.clientName.trim() || 'Workspace'}`,
    `**Category:** ${input.category}`,
    `**Status:** ${input.status}`,
  ];

  if (input.tags.length > 0) {
    metaParts.push(`**Tags:** ${input.tags.join(', ')}`);
  }

  const lines: string[] = [
    `# ${title}`,
    '',
    metaParts.join(' · '),
    `_${formatAuditStamp(input.updatedByName, input.updatedAt)}_`,
    '',
    '---',
  ];

  const bodyMarkdown = htmlToMarkdown(input.contentHtml);
  if (bodyMarkdown) {
    lines.push('', bodyMarkdown);
  }

  lines.push('');
  return lines.join('\n');
}

/**
 * Triggers a clean browser download for a Markdown file.
 */
export function downloadMarkdownFile(
  filename: string,
  markdownContent: string,
): void {
  const blob = new Blob([markdownContent], {
    type: 'text/markdown;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
