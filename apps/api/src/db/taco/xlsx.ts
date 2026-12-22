// Leitor mínimo de planilhas .xlsx, só com o Node (sem dependência): um .xlsx é um zip
// de arquivos XML. Lê os valores das células (texto e número), o suficiente para a TACO.
import { inflateRawSync } from 'node:zlib';

const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;

/** Arquivos de um zip (só os métodos "sem compressão" e "deflate", usados pelo Excel). */
export function readZip(buffer: Buffer): Map<string, Buffer> {
  let end = buffer.length - 22;
  while (end >= 0 && buffer.readUInt32LE(end) !== END_OF_CENTRAL_DIRECTORY) end -= 1;
  if (end < 0) throw new Error('Arquivo não é um zip válido.');
  const count = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16);
  const files = new Map<string, Buffer>();
  for (let i = 0; i < count; i += 1) {
    if (buffer.readUInt32LE(offset) !== CENTRAL_DIRECTORY_ENTRY) {
      throw new Error('Diretório do zip corrompido.');
    }
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
    if (buffer.readUInt32LE(localOffset) !== LOCAL_FILE_HEADER) {
      throw new Error(`Entrada do zip corrompida: ${name}`);
    }
    const dataStart =
      localOffset +
      30 +
      buffer.readUInt16LE(localOffset + 26) +
      buffer.readUInt16LE(localOffset + 28);
    const data = buffer.subarray(dataStart, dataStart + compressedSize);
    if (method === 0) files.set(name, Buffer.from(data));
    else if (method === 8) files.set(name, inflateRawSync(data));
    else throw new Error(`Compressão não suportada (${method}) em ${name}`);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, entity: string) => {
    if (entity.startsWith('#x')) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    if (entity.startsWith('#')) return String.fromCodePoint(Number(entity.slice(1)));
    return ENTITIES[entity] ?? match;
  });
}

/** Texto de um nó XML, juntando os pedaços <t> (textos com formatação vêm em partes). */
const textOf = (xml: string) =>
  decodeXml([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));

export type CellValue = string | number;
/** Linhas da aba: número da linha → (coluna "A", "B"... → valor). */
export type Sheet = Map<number, Map<string, CellValue>>;

/** Lê todas as abas de um .xlsx, pelo nome. */
export function readWorkbook(buffer: Buffer): Map<string, Sheet> {
  const files = readZip(buffer);
  const read = (path: string) => {
    const file = files.get(path);
    if (!file) throw new Error(`Planilha sem ${path}`);
    return file.toString('utf8');
  };

  const shared = files.has('xl/sharedStrings.xml')
    ? [...read('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]!))
    : [];
  const relations = new Map(
    [...read('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s([^>]*)\/?>/g)].map((m) => [
      /Id="([^"]+)"/.exec(m[1]!)![1]!,
      /Target="([^"]+)"/.exec(m[1]!)![1]!,
    ]),
  );

  const sheets = new Map<string, Sheet>();
  for (const [, attributes] of read('xl/workbook.xml').matchAll(/<sheet\s([^>]*)\/>/g)) {
    const name = decodeXml(/name="([^"]+)"/.exec(attributes!)![1]!);
    const target = relations.get(/r:id="([^"]+)"/.exec(attributes!)![1]!)!;
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    sheets.set(name, parseSheet(read(path), shared));
  }
  return sheets;
}

function parseSheet(xml: string, shared: string[]): Sheet {
  const rows: Sheet = new Map();
  for (const [, cellAttributes, body] of xml.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const reference = /r="([A-Z]+)(\d+)"/.exec(cellAttributes!);
    if (!reference || body === undefined) continue;
    const type = /t="(\w+)"/.exec(cellAttributes!)?.[1];
    const raw = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
    let value: CellValue | undefined;
    if (type === 's' && raw !== undefined) value = shared[Number(raw)];
    else if (type === 'inlineStr') value = textOf(body);
    else if (type === 'str' && raw !== undefined) value = decodeXml(raw);
    else if (raw !== undefined) value = Number(raw);
    if (value === undefined || value === '') continue;
    const [, column, row] = reference;
    const line = rows.get(Number(row)) ?? new Map<string, CellValue>();
    line.set(column!, value);
    rows.set(Number(row), line);
  }
  return rows;
}
