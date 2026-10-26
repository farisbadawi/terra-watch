import { describe, expect, it } from 'vitest';
import { reflow, tidyDashes } from '../src/text';

describe('reflow', () => {
  it('joins hard wrapped lines inside a paragraph', () => {
    expect(
      reflow(
        "Turn around, don't drown when encountering flooded roads. Most flood\ndeaths occur in vehicles.",
      ),
    ).toBe(
      "Turn around, don't drown when encountering flooded roads. Most flood deaths occur in vehicles.",
    );
  });
  it('keeps paragraphs and list markers', () => {
    const text =
      '* WHAT...Flash flooding caused by excessive rainfall\ncontinues.\n\n* WHERE...Jeff Davis and Reeves.\n- first\n- second';
    expect(reflow(text)).toBe(
      '* WHAT...Flash flooding caused by excessive rainfall continues.\n\n* WHERE...Jeff Davis and Reeves.\n- first\n- second',
    );
  });
  it('normalizes Windows line endings', () => {
    expect(reflow('a\r\nb\r\n\r\nc')).toBe('a b\n\nc');
  });
});

describe('tidyDashes', () => {
  it('turns ranges into words and other dashes into commas', () => {
    expect(tidyDashes(`5\u20137 inches`)).toBe('5 to 7 inches');
    expect(tidyDashes(`Hail \u2014 large`)).toBe('Hail, large');
  });
});
