import fs from 'fs';
import path from 'path';
import Handlebars from 'handlebars';

const templatesCache = new Map<string, Handlebars.TemplateDelegate>();

function findTemplatePath(templateName: string): { filePath: string; usedFallback: boolean } {
  // Canonical location - templates are in the same directory as renderer
  const templatePath = path.join(__dirname, `${templateName}.hbs`);
  if (fs.existsSync(templatePath)) return { filePath: templatePath, usedFallback: false };

  throw new Error(`Template not found: ${templateName} (looked in ${templatePath})`);
}

export function renderTemplate(templateName: string, context: Record<string, any>): string {
  const cached = templatesCache.get(templateName);
  if (cached) return cached(context);

  const { filePath } = findTemplatePath(templateName);

  const raw = fs.readFileSync(filePath, 'utf8');
  const tpl = Handlebars.compile(raw);
  templatesCache.set(templateName, tpl);
  return tpl(context);
}

// Small helper to get a plain-text version of a rendered template by stripping tags.
export function renderTemplateText(templateName: string, context: Record<string, any>): string {
  const html = renderTemplate(templateName, context);
  // Basic HTML tag stripper for simple email text fallback
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim();
}
