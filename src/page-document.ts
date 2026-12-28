import { type DefaultTreeAdapterTypes, parse } from 'parse5';
import { normalizeWidth } from './text.js';

type Element = DefaultTreeAdapterTypes.Element;
type ParentNode = DefaultTreeAdapterTypes.ParentNode;

/**
 * The container every page this library requests keeps its content in. A
 * maintenance or error page is built on a different template and lacks it.
 */
const CONTAINER_PATH = 'body/main/div/div/div';

const SPACES = /[ \t\n\r\f]+/g;

/**
 * One boatrace.jp page. The markup gives most cells no name of their own, so
 * they are found by their position, with paths that start at the container of
 * the page: `div[2]/table/tbody[1]/tr` follows child elements only, and `[n]`
 * picks the n-th child of that tag, counting from 1. A step without `[n]` takes
 * all of them, and the first element reached at the end is the one read.
 */
export class PageDocument {
  readonly #root: ParentNode;
  readonly #containers: readonly Element[];

  /**
   * @param html the response body, read as UTF-8 whatever the server declared
   */
  constructor(html: Uint8Array) {
    // With scripting on, the contents of <noscript> would be left as text.
    this.#root = parse(new TextDecoder().decode(html), { scriptingEnabled: false });
    this.#containers = follow(childElements(this.#root), CONTAINER_PATH);
  }

  /** Whether this looks like a regular page rather than a maintenance or error page. */
  get hasContainer(): boolean {
    return this.#containers.length > 0;
  }

  has(path: string): boolean {
    return follow(this.#containers, path).length > 0;
  }

  /** The text of the first match, or null when there is none or it is blank. */
  text(path: string): string | null {
    const [element] = follow(this.#containers, path);

    return element === undefined ? null : readText(element) || null;
  }

  /** The text of every match, for lists whose length varies. Blank ones are left out. */
  texts(path: string): string[] {
    return follow(this.#containers, path)
      .map(readText)
      .filter((text) => text !== '');
  }

  /** The class attribute of the first match. */
  className(path: string): string | null {
    const [element] = follow(this.#containers, path);

    return element === undefined ? null : attribute(element, 'class');
  }

  /**
   * The alternative texts of the images in the cells that carry all the given
   * classes, within the first element of the page that has `scopeClass`.
   */
  imageLabels(scopeClass: string, cellClasses: readonly string[]): string[] {
    const scope = descendants(this.#root).find((element) => hasClasses(element, [scopeClass]));
    if (scope === undefined) {
      return [];
    }

    return descendants(scope)
      .filter((element) => element.tagName === 'td' && hasClasses(element, cellClasses))
      .map((cell) => descendants(cell).find((element) => element.tagName === 'img'))
      .map((image) => (image === undefined ? null : attribute(image, 'alt')))
      .filter((label) => label !== null);
  }
}

function follow(from: readonly Element[], path: string): readonly Element[] {
  let elements = from;

  for (const step of path.split('/')) {
    const match = /^([a-z][a-z0-9]*)(?:\[(\d+)\])?$/.exec(step);
    if (match === null) {
      throw new TypeError(`Cannot read the step ${JSON.stringify(step)} of the path ${path}.`);
    }

    const [, tagName, position] = match;

    elements = elements.flatMap((parent) => {
      const children = childElements(parent).filter((child) => child.tagName === tagName);

      return position === undefined
        ? children
        : children.slice(Number(position) - 1, Number(position));
    });
  }

  return elements;
}

function childElements(parent: ParentNode): Element[] {
  return parent.childNodes.filter((node): node is Element => 'tagName' in node);
}

/** Every element below the parent, in document order. */
function descendants(parent: ParentNode): Element[] {
  return childElements(parent).flatMap((child) => [child, ...descendants(child)]);
}

function attribute(element: Element, name: string): string | null {
  return element.attrs.find((attr) => attr.name === name)?.value ?? null;
}

function hasClasses(element: Element, classNames: readonly string[]): boolean {
  const own = (attribute(element, 'class') ?? '').split(SPACES);

  return classNames.every((className) => own.includes(className));
}

function readText(element: Element): string {
  return normalizeWidth(textContent(element).replace(SPACES, ' ')).trim();
}

function textContent(parent: ParentNode): string {
  return parent.childNodes
    .map((node) => {
      if ('value' in node) {
        return node.value;
      }

      return 'childNodes' in node ? textContent(node) : '';
    })
    .join('');
}
