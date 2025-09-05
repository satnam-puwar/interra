import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Handlebars from 'handlebars';

const templatesCache = new Map<string, Handlebars.TemplateDelegate>();

function findTemplatePath(templateName: string): { filePath: string; usedFallback: boolean } {
  // Derive ESM-safe directory equivalent each call (cheap) to avoid relying on CommonJS globals
  // eslint-disable-next-line @typescript-eslint/naming-convention
  const __filename = fileURLToPath(import.meta.url);
  // eslint-disable-next-line @typescript-eslint/naming-convention
  const __dirname = path.dirname(__filename);

  // Guard against path traversal and enforce simple names like "confirm-email"
  if (!/^[\w-]+$/.test(templateName)) {
    throw new Error(`Invalid template name: ${templateName}`);
  }

  const templatePath = path.join(__dirname, `${templateName}.hbs`);
  if (fs.existsSync(templatePath)) return { filePath: templatePath, usedFallback: false };

  throw new Error(`Template not found: ${templateName} (looked in ${templatePath})`);
}

export function renderTemplate(templateName: string, context: Record<string, unknown>): string {
  const cached = templatesCache.get(templateName);
  if (cached != null) {
    return cached(context);
  }

  const { filePath } = findTemplatePath(templateName);

  const raw = fs.readFileSync(filePath, 'utf8');
  const tpl = Handlebars.compile(raw);
  templatesCache.set(templateName, tpl);
  return tpl(context);
}

// Small helper to get a plain-text version of a rendered template by stripping tags.
export function renderTemplateText(templateName: string, context: Record<string, unknown>): string {
  const html = renderTemplate(templateName, context);
  // Basic HTML tag stripper for simple email text fallback
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim();
}
