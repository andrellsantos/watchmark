import { readFileSync } from 'node:fs';

type Entry = { message: string; placeholders?: Record<string, { content: string }> };
const messages: Record<string, Entry> = JSON.parse(readFileSync('public/_locales/en/messages.json', 'utf8'));

/** `chrome.i18n.getMessage` over the real messages.json, with its $NAME$ placeholders filled. Unknown keys throw, so a missing key fails a test. */
export function getMessage(key: string, subs: string[] = []): string {
  const e = messages[key];
  if (!e) throw new Error(`missing message key: ${key}`);
  return e.message.replace(/\$(\w+)\$/g, (_, name: string) => {
    const content = e.placeholders?.[name.toLowerCase()]?.content ?? '';
    return content.replace(/\$(\d)/g, (_m, n: string) => subs[Number(n) - 1] ?? '');
  });
}
