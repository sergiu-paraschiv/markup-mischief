import { isPhone } from '@gui';

/** Held upright, a phone has little width: what is narrower is shown bigger */
export const isUprightPhone = () =>
  isPhone() && window.innerHeight > window.innerWidth;

/** Breaks a text between words into lines that fit, if words allow it */
export function wrapWords(
  text: string,
  maxWidth: number,
  measure: (line: string) => number
): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const longer = [lines[lines.length - 1], word].join(' ');
    if (lines.length > 0 && measure(longer) <= maxWidth) {
      lines[lines.length - 1] = longer;
    } else {
      lines.push(word);
    }
  }
  return lines;
}
