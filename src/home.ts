import { renderReadme } from './markdown' with { type: 'macro' };

const readmeHtml = await renderReadme();

export function home(): Response {
  return new Response(readmeHtml, {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}
