import { describe, expect, it } from 'vitest';
import { PageDocument } from '../src/page-document.js';
import { bytes, fixture, MAINTENANCE_PAGE } from './helpers.js';

function pageWith(content: string): PageDocument {
  return new PageDocument(
    bytes(`<body><main><div><div><div>${content}</div></div></div></main></body>`),
  );
}

describe('PageDocument', () => {
  it('tells a regular page from a maintenance page and an empty body', () => {
    expect(new PageDocument(fixture('racelist-20170331-24-1.html')).hasContainer).toBe(true);
    expect(new PageDocument(MAINTENANCE_PAGE).hasContainer).toBe(false);
    expect(new PageDocument(bytes('')).hasContainer).toBe(false);
  });

  it('counts the children of one tag only', () => {
    const page = pageWith('<p>a</p><div>b</div><p>c</p><div>d</div>');

    expect(page.text('div[2]')).toBe('d');
    expect(page.text('p[2]')).toBe('c');
    expect(page.text('div[3]')).toBeNull();
    expect(page.text('div[0]')).toBeNull();
  });

  it('follows every branch when a step has no number', () => {
    expect(pageWith('<div></div><div><p>a</p><p>b</p></div>').texts('div/p')).toEqual(['a', 'b']);
  });

  it('joins and trims the text below an element', () => {
    const page = pageWith('<p>\n  １１Ｒ <!-- x --><b>時点</b>&nbsp;\t</p><p> &nbsp; </p>');

    expect(page.text('p[1]')).toBe('11R 時点');
    expect(page.text('p[2]')).toBeNull();
    expect(page.has('p[2]')).toBe(true);
    expect(page.has('p[3]')).toBe(false);
  });

  it('refuses a path it cannot read', () => {
    expect(() => pageWith('').text('//div')).toThrow(TypeError);
  });
});
