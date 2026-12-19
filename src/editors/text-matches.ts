import type { EditorFindSession } from '../model';

export function textMatches<T>(
  matches: T[], reveal: (match: T) => unknown, replace: (match: T, value: string) => boolean, replaceAll: (value: string) => number,
): EditorFindSession {
  let selected = -1;
  return {
    total: matches.length,
    step(direction) {
      if (!matches.length) return 0;
      selected = selected < 0 ? (direction === 1 ? 0 : matches.length - 1) : (selected + direction + matches.length) % matches.length;
      reveal(matches[selected]);
      return selected + 1;
    },
    replace: value => Boolean(matches.length && replace(matches[Math.max(0, selected)], value)),
    replaceAll,
  };
}

export function nativeTextMatches<T>(
  handle: {
    find(query: string, options: { caseSensitive: boolean }): T[];
    reveal(match: T): boolean;
    replace(match: T, value: string): boolean;
    replaceAll(query: string, value: string, options: { caseSensitive: boolean }): number;
  },
  query: string,
  caseSensitive: boolean,
): EditorFindSession {
  const options = { caseSensitive };
  return textMatches(handle.find(query, options), match => handle.reveal(match),
    (match, value) => handle.replace(match, value), value => handle.replaceAll(query, value, options));
}
