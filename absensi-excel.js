(function (g) {
  'use strict';

  const mainNs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const officeNs = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const relNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const xmlHeader = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const weekdays = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  // Use the light-theme tones in absensi.css so the workbook matches the calendar.
  const tones = {
    late: ['Terlambat masuk', 'ffe9d2', '843e10', 'edbc8a'],
    break: ['Terlambat kembali istirahat', 'fce6dd', '9b4225', 'edc7b5'],
    'one-missing': ['Satu catatan Live Attendance kosong', 'fff3c6', '665009', 'dec76a'],
    missing: ['IN dan OUT Live Attendance kosong', 'f0eaf9', '654090', 'dac9ef'],
    review: ['Perlu dicek', 'fbe8f0', '862c56', 'e9bad2'],
    'finger-missing': ['Finger kosong', 'fbe8f0', '862c56', 'e9bad2'],
    normal: ['Sesuai roster', 'e4f5e9', '226044', 'b7ddc5'],
    off: ['Hari libur atau tidak bertugas', 'e4f5e9', '226044', 'b7ddc5'],
    unexamined: ['Belum diperiksa', 'edf1f5', '526277', 'd5dee7'],
    saved: ['Tersimpan', 'e6f5ec', '167147', 'b3dbc4'],
    neutral: ['Kode roster', 'f7f9fb', '253347', 'e1e6ec']
  };

  const styles = {
    plain: {},
    title: { bold: true, size: 18, color: '193b5c' },
    subtitle: { color: '637287' },
    header: { bold: true, fill: 'f7f9fb', line: 'd0d5dd', center: true, wrap: true },
    sunday: { bold: true, fill: 'edf3f8', line: 'd0d5dd', center: true, wrap: true },
    name: { bold: true, line: 'e1e6ec' },
    nik: { color: '637287', line: 'e1e6ec' },
    detail: { line: 'e1e6ec', wrap: true }
  };
  for (const [tone, [, fill, color, line]] of Object.entries(tones)) {
    styles[tone] = { fill, color, line, center: true, bold: true };
  }
  const styleNames = Object.keys(styles);

  let zipPromise;
  function loadZip() {
    if (g.JSZip) return Promise.resolve(g.JSZip);
    if (!zipPromise) {
      zipPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'vendor/jszip.min.js';
        script.integrity = 'sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG';
        script.crossOrigin = 'anonymous';
        const failed = () => {
          script.remove();
          reject(new Error('Komponen unduhan Excel belum dapat dimuat. Coba lagi.'));
        };
        script.onload = () => g.JSZip ? resolve(g.JSZip) : failed();
        script.onerror = failed;
        document.head.append(script);
      }).catch(error => { zipPromise = null; throw error; });
    }
    return zipPromise;
  }

  function escapeText(value) {
    return String(value ?? '')
      .replace(/_x[\da-f]{4}_/gi, match => '_x005F_' + match.slice(1))
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(/[&<>]/g, match => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[match]));
  }

  function columnName(number) {
    let name = '';
    while (number > 0) {
      number -= 1;
      name = String.fromCharCode(65 + (number % 26)) + name;
      number = Math.floor(number / 26);
    }
    return name;
  }

  function cell(ref, value, style = 'plain') {
    return `<c r="${ref}" s="${styleNames.indexOf(style)}" t="inlineStr"><is><t xml:space="preserve">${escapeText(value)}</t></is></c>`;
  }

  function row(index, cells, height = 23) {
    const contents = cells.map(([value, style], number) => cell(columnName(number + 1) + index, value, style));
    return `<row r="${index}" ht="${height}" customHeight="1">${contents.join('')}</row>`;
  }

  function sheetXml({ columns, rows, merges = [], freeze = '' }) {
    const cols = columns.map(([start, end, width]) => `<col min="${start}" max="${end}" width="${width}" customWidth="1"/>`).join('');
    const mergeCells = merges.length ? `<mergeCells count="${merges.length}">${merges.map(ref => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>` : '';
    return `${xmlHeader}
<worksheet xmlns="${mainNs}">
  <sheetViews><sheetView workbookViewId="0" showGridLines="0">${freeze}</sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="23"/>
  <cols>${cols}</cols>
  <sheetData>${rows.join('')}</sheetData>
  ${mergeCells}
</worksheet>`;
  }

  function stylesXml() {
    const entries = Object.values(styles);
    const rgb = hex => `FF${hex.toUpperCase()}`;
    const fonts = entries.map(({ bold, size = 11, color = '253347' }) => `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="${rgb(color)}"/><name val="Calibri"/><family val="2"/></font>`);
    const fills = entries.map(({ fill = 'ffffff' }) => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb(fill)}"/><bgColor indexed="64"/></patternFill></fill>`);
    const borders = entries.map(({ line }) => {
      const side = direction => line ? `<${direction} style="thin"><color rgb="${rgb(line)}"/></${direction}>` : `<${direction}/>`;
      return `<border>${side('left')}${side('right')}${side('top')}${side('bottom')}<diagonal/></border>`;
    });
    const formats = entries.map(({ center, wrap }, index) => `
    <xf numFmtId="0" fontId="${index}" fillId="${index + 2}" borderId="${index}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="${center ? 'center' : 'left'}" vertical="center"${wrap ? ' wrapText="1"' : ''}/>
    </xf>`);
    return `${xmlHeader}
<styleSheet xmlns="${mainNs}">
  <fonts count="${fonts.length}">${fonts.join('')}</fonts>
  <fills count="${fills.length + 2}">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    ${fills.join('')}
  </fills>
  <borders count="${borders.length}">${borders.join('')}</borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="${formats.length}">${formats.join('')}</cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  }

  function calendarSheet({ month, officeName, days, people, describeDay }, details) {
    const titleDate = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + '-01T00:00:00Z'));
    const headerDates = days.map(date => {
      const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
      return [`${Number(date.slice(-2))}\n${weekdays[weekday]}`, weekday === 0 ? 'sunday' : 'header'];
    });
    const rows = [
      row(1, [['Absensi · ' + titleDate, 'title']], 31),
      row(2, [[['Office ' + (officeName || '—'), 'WIT', 'Lihat lembar Legenda'].join(' · '), 'subtitle']]),
      row(3, [['Nama karyawan', 'header'], ['NIK', 'header'], ...headerDates], 34)
    ];
    for (const [index, person] of people.entries()) {
      const byDate = new Map((person.hari || []).map(day => [day.tgl, day]));
      const dateCells = days.map(date => {
        const day = byDate.get(date);
        const descriptor = describeDay(day, person, date) || {};
        const { briefing } = descriptor;
        const tone = Object.hasOwn(tones, descriptor.tone) ? descriptor.tone : 'unexamined';
        const code = (descriptor.code ?? day?.kode) || '—';
        const notes = (descriptor.notes || []).filter(Boolean);
        let marker = '';
        if (briefing === 'absent' || briefing === 'unrecorded') {
          const absent = briefing === 'absent';
          const label = absent ? 'Tidak ikut briefing' : 'Briefing belum dicatat';
          marker = absent ? ' · B' : ' · ?';
          if (!notes.some(note => String(note).replace(/\.$/, '') === label)) notes.push(label);
        }
        if (notes.length) details.push([person.nama, person.nik, date, code, notes.join('\n')]);
        return [code + marker, tone];
      });
      rows.push(row(4 + index, [[person.nama, 'name'], [person.nik, 'nik'], ...dateCells]));
    }
    const lastCol = columnName(days.length + 2);
    const freeze = '<pane xSplit="2" ySplit="3" topLeftCell="C4" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="C4" sqref="C4"/>';
    return sheetXml({ columns: [[1, 1, 30], [2, 2, 17], [3, days.length + 2, 9.5]], rows, merges: ['A1:' + lastCol + '1', 'A2:' + lastCol + '2'], freeze });
  }

  function legendSheet() {
    const rows = [row(1, [['Legenda absensi', 'title']], 31), row(2, [['Contoh', 'header'], ['Arti', 'header']])];
    for (const [tone, [label]] of Object.entries(tones)) {
      rows.push(row(rows.length + 1, [[tone === 'unexamined' ? '—' : 'D', tone], [label, 'detail']]));
    }
    rows.push(row(rows.length + 1, [['D · B', 'normal'], ['Tidak ikut briefing', 'detail']]));
    rows.push(row(rows.length + 1, [['D · ?', 'normal'], ['Briefing belum dicatat', 'detail']]));
    rows.push(row(rows.length + 1, [['', 'plain'], ['Lembar Rincian memuat keterangan tambahan tiap karyawan dan tanggal.', 'detail']]));
    return sheetXml({ columns: [[1, 1, 13], [2, 2, 78]], rows });
  }

  function detailSheet(details) {
    const rows = [row(1, [['Nama karyawan', 'header'], ['NIK', 'header'], ['Tanggal', 'header'], ['Roster', 'header'], ['Keterangan', 'header']])];
    for (const entry of details) {
      const lines = entry[4].split('\n').length;
      rows.push(row(rows.length + 1, entry.map((value, index) => [value, index === 0 ? 'name' : index === 1 ? 'nik' : 'detail']), Math.min(90, Math.max(23, 6 + lines * 15))));
    }
    return sheetXml({ columns: [[1, 1, 30], [2, 2, 17], [3, 3, 15], [4, 4, 11], [5, 5, 83]], rows });
  }

  async function build(options) {
    const { month, days, people, describeDay } = options;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !days.length || !people.length || typeof describeDay !== 'function') {
      throw new Error('Kalender absensi belum tersedia untuk diunduh.');
    }
    const details = [];
    const sheets = [
      ['Absensi', calendarSheet(options, details)],
      ['Legenda', legendSheet()],
      ['Rincian', detailSheet(details)]
    ];
    const Zip = await loadZip();
    const zip = new Zip();
    const add = (name, value) => zip.file(name, value, { createFolders: false });
    const overrides = sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="${mime}.worksheet+xml"/>`).join('');
    const sheetIds = sheets.map(([name], index) => `<sheet name="${name}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('');
    const sheetRels = sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="${officeNs}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('');
    add('[Content_Types].xml', `${xmlHeader}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="${mime}.styles+xml"/>
  ${overrides}
</Types>`);
    add('_rels/.rels', `${xmlHeader}
<Relationships xmlns="${relNs}">
  <Relationship Id="rId1" Type="${officeNs}/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`);
    add('xl/workbook.xml', `${xmlHeader}
<workbook xmlns="${mainNs}" xmlns:r="${officeNs}">
  <bookViews><workbookView/></bookViews>
  <sheets>${sheetIds}</sheets>
</workbook>`);
    add('xl/_rels/workbook.xml.rels', `${xmlHeader}
<Relationships xmlns="${relNs}">
  ${sheetRels}
  <Relationship Id="rId${sheets.length + 1}" Type="${officeNs}/styles" Target="styles.xml"/>
</Relationships>`);
    add('xl/styles.xml', stylesXml());
    sheets.forEach(([, xml], index) => add(`xl/worksheets/sheet${index + 1}.xml`, xml));
    const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    return { bytes, filename: 'Absensi_' + month + '.xlsx' };
  }

  g.AbsensiExcel = Object.freeze({ build });
})(globalThis);
