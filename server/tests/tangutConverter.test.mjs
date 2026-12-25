import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  classifyDocxFontName,
  convertTangutFile,
  loadFontMaps,
} from '../dist/tangutConverterService.js';

async function buildTestDocx({ documentXml, stylesXml, fontTableXml, footnotesXml, endnotesXml, commentsXml }) {
  const zip = new JSZip();
  zip.file('word/document.xml', documentXml);
  if (stylesXml) zip.file('word/styles.xml', stylesXml);
  if (fontTableXml) zip.file('word/fontTable.xml', fontTableXml);
  if (footnotesXml) zip.file('word/footnotes.xml', footnotesXml);
  if (endnotesXml) zip.file('word/endnotes.xml', endnotesXml);
  if (commentsXml) zip.file('word/comments.xml', commentsXml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('Tangut Word/PDF font converter', () => {
  it('classifies legacy and Unicode Tangut font names accurately (including PDF subset prefixes)', () => {
    assert.equal(classifyDocxFontName('西夏字体'), 'jys');
    assert.equal(classifyDocxFontName('FZZiDianSongYiExtention C'), 'jys');
    assert.equal(classifyDocxFontName('ABCDEF+XXZT'), 'jys');
    assert.equal(classifyDocxFontName('西夏古籍字库'), 'jys');
    assert.equal(classifyDocxFontName('tangut'), 'tw_tangut');
    assert.equal(classifyDocxFontName('Tangut Font'), 'tw_tangut');
    assert.equal(classifyDocxFontName('新明細黑體'), 'tw_xmxh');
    assert.equal(classifyDocxFontName('Tangut Yinchuan'), 'unicode');
    assert.equal(classifyDocxFontName('Noto西夏宋体'), 'unicode');
    assert.equal(classifyDocxFontName('西夏银川体'), 'unicode');
    assert.equal(classifyDocxFontName('Tangut N4694'), 'unicode');
    assert.equal(classifyDocxFontName('SimSun'), null);
    assert.equal(classifyDocxFontName('Times New Roman'), null);
  });

  it('converts direct, style-inherited, footnote, and nested textbox Tangut runs without touching normal Chinese', async () => {
    const maps = loadFontMaps();
    const jysEntries = Object.entries(maps.jysToUni).slice(0, 4);
    const [j1, u1] = jysEntries[0];
    const [j2, u2] = jysEntries[1];
    const [j3, u3] = jysEntries[2];
    const [j4, u4] = jysEntries[3];

    const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:eastAsia="SimSun" w:ascii="Times New Roman"/></w:rPr></w:rPrDefault></w:docDefaults>
  <w:style w:type="paragraph" w:styleId="TangutBase">
    <w:rPr><w:rFonts w:eastAsia="西夏字体"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="TangutChild">
    <w:basedOn w:val="TangutBase"/>
  </w:style>
</w:styles>`;

    const documentXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:r><w:rPr><w:rFonts w:eastAsia="SimSun"/></w:rPr><w:t>中文正文：${j1}</w:t></w:r>
      <w:r><w:rPr><w:rFonts w:eastAsia="西夏字体"/></w:rPr><w:t>${j1}${j2}</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="TangutChild"/></w:pPr>
      <w:r><w:t>${j3}</w:t></w:r>
    </w:p>
    <w:p>
      <w:r>
        <w:drawing>
          <w:txbxContent>
            <w:p>
              <w:r><w:rPr><w:rFonts w:eastAsia="西夏字体"/></w:rPr><w:t>${j4}</w:t></w:r>
            </w:p>
          </w:txbxContent>
        </w:drawing>
      </w:r>
    </w:p>
  </w:body>
</w:document>`;

    const footnotesXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:footnote w:id="1">
    <w:p>
      <w:r><w:rPr><w:rFonts w:eastAsia="XXZT"/></w:rPr><w:t>${j1}</w:t></w:r>
    </w:p>
  </w:footnote>
</w:footnotes>`;

    const buf = await buildTestDocx({ documentXml, stylesXml, footnotesXml });
    // Default outputWordFont must be Tangut N4694 (not Tangut Yinchuan)
    const resDefault = await convertTangutFile(buf, 'sample.docx', 'auto', 'unicode');
    assert.equal(resDefault.outputWordFont, 'Tangut N4694');

    const res = await convertTangutFile(buf, 'sample.docx', 'auto', 'unicode', {
      outputWordFont: 'Noto Serif Tangut',
    });

    assert.equal(res.fileType, 'docx');
    assert.equal(res.convertedCount, 5);
    assert.equal(res.outputWordFont, 'Noto Serif Tangut');

    // Inspect generated .docx XML
    const outZip = await JSZip.loadAsync(Buffer.from(res.outputBase64, 'base64'));
    const outDocXml = await outZip.file('word/document.xml').async('string');
    const outFootXml = await outZip.file('word/footnotes.xml').async('string');

    // Normal Chinese run kept intact (including j1 when styled in SimSun!)
    assert.ok(outDocXml.includes(`<w:t>中文正文：${j1}</w:t>`), 'Normal SimSun Chinese text must not be altered');
    // Direct run converted + font updated
    assert.ok(outDocXml.includes(`<w:t>${u1}${u2}</w:t>`), 'Direct 西夏字体 run must convert to Unicode');
    assert.ok(outDocXml.includes('w:eastAsia="Noto Serif Tangut"'), 'Converted runs must use requested outputWordFont');
    // Style-inherited run converted
    assert.ok(outDocXml.includes(`<w:t>${u3}</w:t>`), 'Style-inherited Tangut run must convert to Unicode');
    // Nested textbox run converted cleanly without breaking drawing wrapper
    assert.ok(outDocXml.includes('<w:drawing>') && outDocXml.includes(`<w:t>${u4}</w:t>`), 'Nested textbox run must convert cleanly');
    // Footnote run converted
    assert.ok(outFootXml.includes(`<w:t>${u1}</w:t>`), 'Footnote run must convert to Unicode');
    // Inventory lists both SimSun and 西夏字体
    const fontNames = (res.allFontsInDoc || []).map((f) => f.name);
    assert.ok(fontNames.includes('SimSun'));
    assert.ok(fontNames.includes('西夏字体'));
  });

  it('supports manual per-font overrides for custom/unknown font names in Word', async () => {
    const maps = loadFontMaps();
    const [j1, u1] = Object.entries(maps.jysToUni)[0];

    const documentXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:r><w:rPr><w:rFonts w:eastAsia="MyCustomSecretFont"/></w:rPr><w:t>${j1}</w:t></w:r>
      <w:r><w:rPr><w:rFonts w:eastAsia="SimSun"/></w:rPr><w:t>${j1}</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`;

    const buf = await buildTestDocx({ documentXml });

    // Without override: auto detects 0 conversions, reports MyCustomSecretFont in inventory
    const resAuto = await convertTangutFile(buf, 'custom.docx', 'auto', 'unicode');
    assert.equal(resAuto.convertedCount, 0);
    assert.ok((resAuto.allFontsInDoc || []).some((f) => f.name === 'MyCustomSecretFont'));

    // With override: converts ONLY MyCustomSecretFont as jys, leaving SimSun intact
    const resOverride = await convertTangutFile(buf, 'custom.docx', 'auto', 'unicode', {
      fontOverrides: { MyCustomSecretFont: 'jys' },
    });
    assert.equal(resOverride.convertedCount, 1);
    const outZip = await JSZip.loadAsync(Buffer.from(resOverride.outputBase64, 'base64'));
    const outDocXml = await outZip.file('word/document.xml').async('string');
    assert.ok(outDocXml.includes(`<w:t>${u1}</w:t>`));
    assert.ok(outDocXml.includes(`<w:rFonts w:eastAsia="SimSun"/></w:rPr><w:t>${j1}</w:t>`));
  });

  it('converts tricky footnote & endnote runs: shadowed style rPr, linked styles, w:sym, fontTable aliases, and mixed Unicode+legacy rFonts', async () => {
    const maps = loadFontMaps();
    const entries = Object.entries(maps.jysToUni).slice(0, 6);
    const [j1, u1] = entries[0];
    const [j2, u2] = entries[1];
    const [j3, u3] = entries[2];
    const [j4, u4] = entries[3];
    const [j5, u5] = entries[4];
    const [j6, u6] = entries[5];
    const j3Hex = j3.codePointAt(0).toString(16).toUpperCase();

    const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="FootnoteTextShadow">
    <w:pPr><w:rPr><w:sz w:val="18"/></w:rPr></w:pPr>
    <w:rPr><w:rFonts w:eastAsia="西夏字体"/></w:rPr>
  </w:style>
  <w:style w:type="character" w:styleId="FootnoteLinkedChar">
    <w:rPr><w:rFonts w:eastAsia="XXZT"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="FootnoteLinkedPara">
    <w:link w:val="FootnoteLinkedChar"/>
  </w:style>
</w:styles>`;

    const fontTableXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:font w:name="CustomAliasFont"><w:altName w:val="西夏字体"/></w:font>
</w:fonts>`;

    const documentXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body><w:p><w:r><w:t>正文</w:t></w:r></w:p></w:body>
</w:document>`;

    const footnotesXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:footnote w:id="1">
    <w:p>
      <w:pPr><w:pStyle w:val="FootnoteTextShadow"/></w:pPr>
      <w:r><w:t>${j1}</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="FootnoteLinkedPara"/></w:pPr>
      <w:r><w:t>${j2}</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:sym w:font="西夏字体" w:char="${j3Hex}"/></w:r>
    </w:p>
    <w:p>
      <w:r><w:rPr><w:rFonts w:ascii="Tangut N4694" w:eastAsia="西夏字体"/></w:rPr><w:t>${j4}</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:rPr><w:rFonts w:eastAsia="CustomAliasFont"/></w:rPr><w:t>${j5}</w:t></w:r>
    </w:p>
  </w:footnote>
</w:footnotes>`;

    const endnotesXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:endnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:endnote w:id="1">
    <w:p>
      <w:r><w:rPr><w:rFonts w:eastAsia="西夏字体"/></w:rPr><w:t>${j6}</w:t></w:r>
    </w:p>
  </w:endnote>
</w:endnotes>`;

    const buf = await buildTestDocx({ documentXml, stylesXml, fontTableXml, footnotesXml, endnotesXml });
    const res = await convertTangutFile(buf, 'footnotes_complex.docx', 'auto', 'unicode');

    assert.equal(res.convertedCount, 6);
    assert.equal(res.partStats?.footnotes, 5);
    assert.equal(res.partStats?.endnotes, 1);

    const outZip = await JSZip.loadAsync(Buffer.from(res.outputBase64, 'base64'));
    const outFootXml = await outZip.file('word/footnotes.xml').async('string');
    const outEndXml = await outZip.file('word/endnotes.xml').async('string');

    assert.ok(outFootXml.includes(`<w:t>${u1}</w:t>`), 'Shadowed style rPr in footnote must convert');
    assert.ok(outFootXml.includes(`<w:t>${u2}</w:t>`), 'Linked style in footnote must convert');
    assert.ok(outFootXml.includes(`<w:t>${u3}</w:t>`), '<w:sym> symbol in footnote must convert to <w:t>');
    assert.ok(outFootXml.includes(`<w:t>${u4}</w:t>`), 'Mixed Unicode+legacy rFonts must not skip legacy chars');
    assert.ok(outFootXml.includes(`<w:t>${u5}</w:t>`), 'fontTable.xml altName alias in footnote must convert');
    assert.ok(outEndXml.includes(`<w:t>${u6}</w:t>`), 'Endnote Tangut run must convert');
  });
});
