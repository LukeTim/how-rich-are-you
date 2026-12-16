import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { crc32, deflateRawSync } from 'node:zlib';
import { OdsWorkbook } from '../scripts/lib/OdsWorkbook.js';
import { openWorkbook } from '../scripts/lib/openWorkbook.js';
import { XlsxWorkbook } from '../scripts/lib/XlsxWorkbook.js';
import { ZipArchive } from '../scripts/lib/ZipArchive.js';

/** Builds a zip in memory: enough of the format to exercise the reader. */
function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = Buffer.from(name);
    const data = Buffer.from(text);
    const compressed = deflateRawSync(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc32(data), 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);

    locals.push(local, nameBytes, compressed);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + compressed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const workbookFiles = {
  'xl/workbook.xml': '<workbook><sheets><sheet name="Data &amp; notes" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/sharedStrings.xml': '<sst><si><t>Year</t></si><si><r><t>Rich</t></r><r><t xml:space="preserve"> text</t></r></si></sst>',
  'xl/worksheets/sheet1.xml': [
    '<worksheet><sheetData>',
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>',
    '<row r="3"><c r="A3"><v>2024</v></c><c r="B3" t="inlineStr"><is><t>a &lt; b</t></is></c><c r="C3" t="b"><v>1</v></c><c r="D3" t="e"><v>#N/A</v></c><c r="E3"/></row>',
    '</sheetData></worksheet>',
  ].join(''),
};

describe('ZipArchive', () => {
  it('lists and inflates entries', () => {
    const archive = new ZipArchive(zip({ 'a.txt': 'hello', 'dir/b.txt': 'world' }));
    assert.deepEqual(archive.fileNames, ['a.txt', 'dir/b.txt']);
    assert.equal(archive.readText('dir/b.txt'), 'world');
    assert.throws(() => archive.read('missing'), /not found/);
  });

  it('rejects data that is not a zip', () => {
    assert.throws(() => new ZipArchive(Buffer.alloc(100)), /Not a zip/);
  });
});

describe('XlsxWorkbook', () => {
  const workbook = new XlsxWorkbook(zip(workbookFiles));

  it('lists worksheets by name', () => {
    assert.deepEqual(workbook.sheetNames, ['Data & notes']);
  });

  it('reads cells by position, with shared, rich and inline strings', () => {
    const rows = workbook.sheet('Data & notes');
    assert.deepEqual(rows[0], ['Year', null, 'Rich text']);
    assert.deepEqual(rows[1], []);
    assert.deepEqual(rows[2], [2024, 'a < b', true, null, null]);
  });

  it('names the sheets available when one is missing', () => {
    assert.throws(() => workbook.sheet('Nope'), /Available: Data & notes/);
  });
});

const odsContent = [
  '<office:document-content><office:body><office:spreadsheet>',
  '<table:table table:name="Table 3.2 &amp; notes">',
  '<table:table-column table:number-columns-repeated="16384"/>',
  '<table:table-row><table:table-cell office:value-type="string"><text:p>Region<text:s text:c="2"/>(3-year average)</text:p></table:table-cell>',
  '<table:table-cell table:number-columns-repeated="2"/>',
  '<table:table-cell office:value-type="float" office:value="23.5"><text:p>23.5</text:p></table:table-cell>',
  '<table:table-cell table:number-columns-repeated="16380"/></table:table-row>',
  '<table:table-row table:number-rows-repeated="2"><table:table-cell table:number-columns-repeated="16384"/></table:table-row>',
  '<table:table-row><table:table-cell office:value-type="percentage" office:value="0.25" table:number-columns-repeated="2"/>',
  '<table:covered-table-cell/><table:table-cell office:value-type="boolean" office:boolean-value="true"/></table:table-row>',
  '<table:table-row table:number-rows-repeated="1048570"><table:table-cell table:number-columns-repeated="16384"/></table:table-row>',
  '</table:table>',
  '<table:table table:name="Empty"><table:table-row><table:table-cell/></table:table-row></table:table>',
  '</office:spreadsheet></office:body></office:document-content>',
].join('');

describe('OdsWorkbook', () => {
  const workbook = new OdsWorkbook(zip({ mimetype: 'application/vnd.oasis.opendocument.spreadsheet', 'content.xml': odsContent }));

  it('lists sheets by name', () => {
    assert.deepEqual(workbook.sheetNames, ['Table 3.2 & notes', 'Empty']);
  });

  it('reads typed cells, expanding repeats but dropping padding', () => {
    const rows = workbook.sheet('Table 3.2 & notes');
    assert.equal(rows.length, 4);
    assert.deepEqual(rows[0], ['Region  (3-year average)', null, null, 23.5]);
    assert.deepEqual(rows[1], []);
    assert.deepEqual(rows[3], [0.25, 0.25, null, true]);
    assert.deepEqual(workbook.sheet('Empty'), []);
  });

  it('names the sheets available when one is missing', () => {
    assert.throws(() => workbook.sheet('Nope'), /Available: Table 3.2 & notes, Empty/);
  });
});

describe('openWorkbook', () => {
  it('picks the reader from the file name', () => {
    assert.ok(openWorkbook(zip(workbookFiles), 'tables.xlsx') instanceof XlsxWorkbook);
    assert.ok(openWorkbook(zip({ 'content.xml': odsContent }), 'tables.ods') instanceof OdsWorkbook);
    assert.throws(() => openWorkbook(Buffer.alloc(0), 'tables.csv'), /Unsupported/);
  });
});
