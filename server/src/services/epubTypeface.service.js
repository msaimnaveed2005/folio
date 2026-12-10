import { createHash } from "node:crypto";
import { posix } from "node:path";
import { EPub } from "epub2";
import postcss from "postcss";
import parseValue from "postcss-value-parser";
import sax from "sax";

const FONT_TYPES = {
    ".woff2": { mime: "font/woff2", signature: "wOF2" },
    ".woff": { mime: "font/woff", signature: "wOFF" },
    ".otf": { mime: "font/otf", signature: "OTTO" },
    ".ttf": { mime: "font/ttf", signature: "\u0000\u0001\u0000\u0000" },
};
const IDPF_FONT_OBFUSCATION = "http://www.idpf.org/2008/embedding";

function archivePath(href, from = "") {
    if (!href) return null;
    try {
        const path = decodeURIComponent(href.trim().split(/[?#]/u, 1)[0]);
        if (!path || /^[a-z][a-z0-9+.-]*:|^\/|[\\\u0000]/iu.test(path)) return null;
        const relative = posix.normalize(posix.join(posix.dirname(from), path));
        return relative === ".." || relative.startsWith("../") ? null : relative;
    } catch {
        return null;
    }
}

function findManifestItem(epub, path) {
    return Object.values(epub.manifest).find((item) => archivePath(item.href) === path);
}

function readArchive(epub, path) {
    return new Promise((resolve, reject) => {
        epub.readFile(path, (error, data) => error ? reject(error) : resolve(data));
    });
}

function readManifestItem(epub, item) {
    return readArchive(epub, item.href).catch((error) => {
        const decoded = archivePath(item.href);
        if (!decoded || decoded === item.href) throw error;
        return readArchive(epub, decoded);
    });
}

function parseXml(source, { open, text, close }) {
    const parser = sax.parser(false, { lowercase: true });
    parser.onopentag = (tag) => open?.(tag.name.split(":").at(-1), tag.attributes);
    parser.ontext = parser.oncdata = (value) => text?.(value);
    parser.onclosetag = (tag) => close?.(tag.split(":").at(-1));
    parser.write(source).close();
}

function describeChapter(source) {
    const styles = [];
    const stack = [];
    let body = [];
    let passage = [];
    let passageLength = 0;
    let style = null;
    let textLength = 0;

    parseXml(source, {
        open(tag, attrs) {
            stack.push({ tag, attrs, start: textLength });
            if (tag === "body") body = [...stack];
            if (tag === "link" && attrs.rel?.toLowerCase().split(/\s+/).includes("stylesheet") &&
                attrs.href && !/^print$/i.test(attrs.media || "")) {
                styles.push({ href: attrs.href });
            }
            if (tag === "style" && !/^print$/i.test(attrs.media || "")) style = "";
        },
        text(value) {
            if (style !== null) style += value;
            else if (body.length && stack.some((element) => element.tag === "body")) textLength += value.trim().length;
        },
        close(tag) {
            const length = textLength - (stack.at(-1)?.start ?? textLength);
            if (/^(p|li|blockquote)$/u.test(tag) && length > passageLength) {
                passageLength = length;
                passage = [...stack];
            }
            if (tag === "style" && style !== null) {
                styles.push({ content: style });
                style = null;
            }
            stack.pop();
        },
    });
    return { styles, elements: passage.length ? passage : body, textLength };
}

function familiesFromValue(value) {
    const families = [];
    let name = "";
    for (const node of parseValue(value).nodes) {
        if (node.type === "div" && node.value === ",") {
            if (name.trim()) families.push(name.trim());
            name = "";
        } else if (node.type === "space") {
            name += " ";
        } else if (["word", "string"].includes(node.type) && !/[\u0000-\u001f]/u.test(node.value)) {
            name += node.value;
        } else if (node.type !== "comment") {
            return [];
        }
    }
    if (name.trim()) families.push(name.trim());
    return families.filter((family) => !/^(inherit|initial|unset|revert|revert-layer)$/i.test(family));
}

function familiesFromDeclaration(declaration) {
    if (declaration.prop.toLowerCase() === "font-family") return familiesFromValue(declaration.value);
    if (declaration.prop.toLowerCase() !== "font") return [];

    const tokens = parseValue(declaration.value).nodes.filter((node) => node.type !== "comment");
    const size = tokens.findIndex((node) => node.type === "word" && /^(?:\d*\.?\d+(?:px|pt|pc|mm|cm|in|em|rem|ch|ex|vw|vh|%)|(?:xx?-)?(?:small|large)|medium|larger|smaller)$/i.test(node.value));
    if (size === -1) return [];
    const tail = tokens.slice(size + 1);
    if (tail[0]?.value === "/") tail.splice(0, 2);
    return familiesFromValue(parseValue.stringify(tail));
}

// Match the common EPUB body, paragraph and class selectors against the representative passage.
function selectorSpecificity(selector, elements) {
    const parts = selector.trim().replace(/\s*>\s*/gu, " > ").split(/\s+/u);
    let specificity = 0;
    let elementIndex = elements.length - 1;
    let direct = true;
    for (const part of parts.reverse()) {
        if (part === ">") {
            direct = true;
            continue;
        }
        const compound = part.match(/^(\*|:root|[a-z][\w-]*)?((?:[.#][\w-]+)*)$/iu);
        if (!compound || !part) return -1;
        const [, tag, qualifiers] = compound;
        const tests = [...qualifiers.matchAll(/([.#])([\w-]+)/gu)];
        const matches = ({ tag: name, attrs }) => {
            const tagMatches = !tag || tag === "*" || name === (tag === ":root" ? "html" : tag.toLowerCase());
            return tagMatches && tests.every(([, kind, value]) => kind === "#"
                ? attrs.id === value
                : attrs.class?.split(/\s+/u).includes(value));
        };
        while (!direct && elementIndex >= 0 && !matches(elements[elementIndex])) elementIndex--;
        if (elementIndex < 0 || !matches(elements[elementIndex])) return -1;
        specificity += tests.reduce((sum, [, kind]) => sum + (kind === "#" ? 10000 : 100), 0);
        if (tag && tag !== "*") specificity += tag === ":root" ? 100 : 1;
        elementIndex--;
        direct = false;
    }
    return specificity;
}

async function loadStyles(epub, source, from, visited) {
    let content = source.content;
    if (source.href) {
        const path = archivePath(source.href, from);
        if (!path || visited.has(path)) return [];
        const item = findManifestItem(epub, path);
        if (!item || item["media-type"] !== "text/css") return [];
        visited.add(path);
        from = path;
        content = (await readManifestItem(epub, item).catch(() => null))?.toString("utf8");
    }
    if (!content) return [];
    let parsed;
    try {
        parsed = postcss.parse(content);
    } catch {
        return [];
    }

    const nodes = [];
    for (const node of parsed.nodes) {
        if (node.type === "atrule" && node.name.toLowerCase() === "import") {
            const target = parseValue(node.params).nodes.find((part) => part.type !== "space");
            const href = target?.type === "function" && target.value.toLowerCase() === "url"
                ? target.nodes[0]?.value : target?.type === "string" ? target.value : null;
            if (href) nodes.push(...await loadStyles(epub, { href }, from, visited));
        } else {
            nodes.push({ node, from });
        }
    }
    return nodes;
}

function getTypefaceFamilies(styles, elements) {
    let family = [];
    for (let index = 0; index < elements.length; index++) {
        let bestScore = -1;
        function consider(declarations, specificity) {
            for (const declaration of declarations) {
                if (declaration.type !== "decl") continue;
                const families = familiesFromDeclaration(declaration);
                const score = specificity + (declaration.important ? 1e9 : 0);
                if (families.length && score >= bestScore) {
                    family = families;
                    bestScore = score;
                }
            }
        }
        for (const { node } of styles) {
            if (node.type !== "rule") continue;
            const specificity = Math.max(-1, ...node.selectors.map((part) =>
                selectorSpecificity(part, elements.slice(0, index + 1))));
            if (specificity >= 0) consider(node.nodes, specificity);
        }
        const { style } = elements[index].attrs;
        if (style) {
            try {
                consider(postcss.parse(`p{${style}}`).first.nodes, 1e8);
            } catch {
                // Skip malformed inline CSS on this element.
            }
        }
    }
    return family;
}

function getEmbeddedFaces(epub, styles, families) {
    const names = new Set(families.map((family) => family.toLowerCase()));
    const faces = [];
    for (const { node, from } of styles) {
        if (node.type !== "atrule" || node.name.toLowerCase() !== "font-face") continue;
        const values = Object.fromEntries(node.nodes.filter((child) => child.type === "decl")
            .map((child) => [child.prop.toLowerCase(), child.value]));
        const [family] = familiesFromValue(values["font-family"] || "");
        if (!family || !names.has(family.toLowerCase())) continue;

        const sources = parseValue(values.src || "").nodes
            .filter((part) => part.type === "function" && part.value.toLowerCase() === "url")
            .map((part) => archivePath(part.nodes[0]?.value, from))
            .filter((path) => path && FONT_TYPES[posix.extname(path).toLowerCase()])
            .map((path) => findManifestItem(epub, path)?.href)
            .filter(Boolean);
        if (!sources.length) continue;
        faces.push({
            family,
            sources,
            style: values["font-style"],
            weight: values["font-weight"],
            unicodeRange: values["unicode-range"],
        });
    }
    return faces;
}

export async function readEpubTypeface(filePath) {
    const epub = await EPub.createAsync(filePath);
    let readingChapter;
    for (const chapter of epub.flow) {
        if (!chapter.href || /\bnav\b/i.test(chapter.properties || "")) continue;
        const raw = await readManifestItem(epub, chapter).catch(() => null);
        if (!raw) continue;
        const { styles: sources, elements, textLength } = describeChapter(raw.toString("utf8"));
        if (!textLength || !elements.length) continue;
        const candidate = { sources, elements, path: archivePath(chapter.href) || "" };
        if (textLength >= 120) {
            readingChapter = candidate;
            break;
        }
        readingChapter ??= candidate;
    }
    if (!readingChapter) return { families: [], faces: [] };

    const styles = [];
    const visited = new Set();
    for (const source of readingChapter.sources) {
        styles.push(...await loadStyles(epub, source, readingChapter.path, visited));
    }
    const families = getTypefaceFamilies(styles, readingChapter.elements);
    return { families, faces: getEmbeddedFaces(epub, styles, families) };
}

async function getObfuscationKey(epub, fontPath) {
    const encryption = await readArchive(epub, "META-INF/encryption.xml").catch(() => null);
    if (!encryption) return null;

    let method;
    let idpfFont = false;
    parseXml(encryption.toString("utf8"), {
        open(tag, attrs) {
            if (tag === "encrypteddata") method = null;
            if (tag === "encryptionmethod") method = attrs.algorithm;
            if (tag === "cipherreference" && method === IDPF_FONT_OBFUSCATION && archivePath(attrs.uri) === fontPath) {
                idpfFont = true;
            }
        },
    });
    if (!idpfFont) return null;

    let identifierId;
    let readingIdentifier = false;
    let identifier = "";
    const opf = await readArchive(epub, epub.rootFile);
    parseXml(opf.toString("utf8"), {
        open(tag, attrs) {
            if (tag === "package") identifierId = attrs["unique-identifier"];
            if (tag === "identifier") readingIdentifier = Boolean(identifierId && attrs.id === identifierId);
        },
        text(value) { if (readingIdentifier) identifier += value; },
        close(tag) { if (tag === "identifier") readingIdentifier = false; },
    });
    const normalized = identifier.replace(/[\u0009\u000a\u000d\u0020]/gu, "");
    return normalized ? createHash("sha1").update(normalized).digest() : null;
}

export async function readEpubFont(filePath, href) {
    const path = archivePath(href);
    const type = path && FONT_TYPES[posix.extname(path).toLowerCase()];
    if (!type) return null;
    const epub = await EPub.createAsync(filePath);
    const item = findManifestItem(epub, path);
    if (!item) return null;

    const font = await readManifestItem(epub, item).catch(() => null);
    if (!font || font.length < 4) return null;
    if (font.toString("latin1", 0, 4) !== type.signature) {
        const key = await getObfuscationKey(epub, path);
        if (!key) return null;
        for (let i = 0; i < Math.min(font.length, 1040); i++) font[i] ^= key[i % key.length];
    }
    return font.toString("latin1", 0, 4) === type.signature ? { font, mime: type.mime } : null;
}
