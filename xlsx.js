// Zero-dependency Excel (.xlsx) and CSV exporter for browser & Node.
(function (root) {
  const encoder = new TextEncoder();

  // Precompute CRC-32 lookup table.
  const CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    CRC_TABLE[n] = c >>> 0;
  }

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function escapeXml(value) {
    return String(value == null ? '' : value)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colName(index) {
    let n = index + 1;
    let out = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function sanitizeSheetName(name) {
    const clean = String(name || 'Sheet1').replace(/[\\/?*\[\]:]/g, ' ').trim();
    return (clean || 'Sheet1').slice(0, 31);
  }

  function buildSheetXml(rows) {
    const xmlRows = [];
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      const cells = [];
      for (let c = 0; c < row.length; c++) {
        const ref = colName(c) + (r + 1);
        const text = escapeXml(row[c]);
        const preserve = /^\s|\s$|\n/.test(String(row[c] == null ? '' : row[c])) ? ' xml:space="preserve"' : '';
        cells.push(`<c r="${ref}" t="inlineStr"><is><t${preserve}>${text}</t></is></c>`);
      }
      xmlRows.push(`<row r="${r + 1}">${cells.join('')}</row>`);
    }
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetData>' + xmlRows.join('') + '</sheetData>' +
      '</worksheet>'
    );
  }

  // Builds an uncompressed (STORE, method 0) ZIP archive from [{ name, data }].
  function buildZip(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local file header (30 bytes + filename)
      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034B50, true); // signature
      lv.setUint16(4, 20, true);         // version needed (2.0)
      lv.setUint16(6, 0x0800, true);     // general purpose flag (UTF-8)
      lv.setUint16(8, 0, true);          // compression method (0 = STORE)
      lv.setUint16(10, 0, true);         // mod time
      lv.setUint16(12, 0x5421, true);    // mod date (2022-01-01)
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      localParts.push(local, dataBytes);

      // Central directory file header (46 bytes + filename)
      const central = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014B50, true); // signature
      cv.setUint16(4, 20, true);         // version made by
      cv.setUint16(6, 20, true);         // version needed
      cv.setUint16(8, 0x0800, true);     // UTF-8 flag
      cv.setUint16(10, 0, true);         // STORE
      cv.setUint16(12, 0, true);         // mod time
      cv.setUint16(14, 0x5421, true);    // mod date
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);         // extra len
      cv.setUint16(32, 0, true);         // comment len
      cv.setUint16(34, 0, true);         // disk number
      cv.setUint16(36, 0, true);         // internal attrs
      cv.setUint32(38, 0, true);         // external attrs
      cv.setUint32(42, offset, true);    // relative offset of local header
      central.set(nameBytes, 46);

      centralParts.push(central);
      offset += local.length + dataBytes.length;
    }

    const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054B50, true);     // EOCD signature
    ev.setUint16(4, 0, true);              // disk number
    ev.setUint16(6, 0, true);              // central dir disk
    ev.setUint16(8, entries.length, true); // entries on this disk
    ev.setUint16(10, entries.length, true);// total entries
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);             // comment length

    const allParts = localParts.concat(centralParts, [eocd]);
    const totalLength = allParts.reduce((sum, p) => sum + p.length, 0);
    const out = new Uint8Array(totalLength);
    let pos = 0;
    for (const part of allParts) {
      out.set(part, pos);
      pos += part.length;
    }
    return out;
  }

  function buildXlsx(sheetName, rows) {
    const safeName = escapeXml(sanitizeSheetName(sheetName));
    const contentTypes =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '</Types>';

    const rootRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    const workbook =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="' + safeName + '" sheetId="1" r:id="rId1"/></sheets>' +
      '</workbook>';

    const workbookRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '</Relationships>';

    return buildZip([
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: workbook },
      { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
      { name: 'xl/worksheets/sheet1.xml', data: buildSheetXml(rows || []) },
    ]);
  }

  function neutralizeCsvCell(value) {
    const str = String(value == null ? '' : value);
    // Avoid breaking simple phone numbers (+91 ...) or negative numbers (-5) while blocking formula triggers.
    if (/^[=@\t\r]/.test(str)) return "'" + str;
    if (/^[+-]/.test(str) && !/^\+\d[\d\s()-]*$/.test(str) && !/^-\d+(\.\d+)?$/.test(str)) {
      return "'" + str;
    }
    return str;
  }

  function buildCsv(rows) {
    const lines = (rows || []).map((row) =>
      (row || []).map((cell) => {
        const s = neutralizeCsvCell(cell);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',')
    );
    return '\uFEFF' + lines.join('\r\n');
  }

  const api = { buildXlsx, buildCsv, escapeXml, colName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SimpleXlsx = api;
})(typeof window !== 'undefined' ? window : globalThis);
