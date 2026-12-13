(function (g) {
  'use strict';

  const categories = {
    late: 'Terlambat Masuk',
    'one-missing': 'Satu Catatan Live Attendance Kosong',
    missing: 'Live Attendance Masuk dan Pulang Kosong',
    break: 'Terlambat Kembali Istirahat',
    briefing: 'Tidak Ikut Briefing'
  };
  const timedTypes = { late: 'Terlambat masuk', break: 'Terlambat kembali istirahat' };
  const ink = [28, 46, 62], muted = [65, 82, 97], line = [207, 216, 223];
  const tones = {
    neutral: { fillColor: [247, 249, 251], textColor: ink },
    red: { fillColor: [252, 225, 226], textColor: [141, 27, 37] },
    yellow: { fillColor: [255, 243, 198], textColor: [102, 80, 9] }
  };
  const weekdays = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
  const monthText = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const names = new Intl.Collator('id-ID', { numeric: true });
  const text = value => String(value ?? '').replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim();
  const displayDate = date => date.split('-').reverse().join('/');

  function reportData({ month, officeName, days, people, choices, describeDay }) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Array.isArray(days) || !days.length
      || days.length > 31 || new Set(days).size !== days.length || !days.every(date => /^\d{4}-\d{2}-\d{2}$/.test(date) && date.startsWith(month + '-'))
      || !Array.isArray(people) || typeof describeDay !== 'function') {
      throw new Error('Kalender absensi belum tersedia untuk dicetak.');
    }
    const selected = [...new Set(choices || [])].filter(choice => Object.hasOwn(categories, choice));
    if (!selected.length) throw new Error('Pilih kategori laporan absensi.');
    const selectedTimes = new Set(selected.map(choice => timedTypes[choice]).filter(Boolean));
    const title = selected.length === 1 ? 'Laporan ' + categories[selected[0]] : 'Laporan Pemeriksaan Absensi';
    const rows = [], late = [];
    for (const person of people) {
      const byDate = new Map((person.hari || []).map(row => [row.tgl, row]));
      const descriptors = days.map(date => {
        const row = byDate.get(date);
        const descriptor = describeDay(row, person, date) || {};
        const briefing = descriptor.briefing === true;
        const tone = briefing ? 'red' : Object.hasOwn(tones, descriptor.tone) ? descriptor.tone : 'neutral';
        const match = typeof descriptor.matches === 'boolean' ? descriptor.matches : tone !== 'neutral';
        return { date, tone, briefing, match, code: text(descriptor.code ?? row?.kode) || '-', lateEntries: descriptor.lateEntries || [] };
      });
      if (!descriptors.some(day => day.match)) continue;
      const employee = { name: text(person.nama) || '-', nik: text(person.nik) || '-' };
      const calendar = { ...employee };
      for (const day of descriptors) {
        calendar[day.date] = {
          content: day.briefing ? `${day.code}\nB` : day.code,
          styles: { ...tones[day.tone], fontStyle: day.tone === 'neutral' ? 'normal' : 'bold' }
        };
        const scans = new Set();
        if (day.match) for (const { type, time } of day.lateEntries) {
          const stamp = `${type}|${time}`;
          if (!selectedTimes.has(type) || !timePattern.test(time) || scans.has(stamp)) continue;
          scans.add(stamp);
          late.push({ ...employee, iso: day.date, date: displayDate(day.date), type, time });
        }
      }
      rows.push(calendar);
    }
    if (!rows.length) throw new Error('Tidak ada data absensi yang sesuai kategori laporan.');
    late.sort((a, b) => a.iso.localeCompare(b.iso) || names.compare(a.name, b.name) || a.time.localeCompare(b.time));
    return {
      title, period: monthText.format(new Date(month + '-01T00:00:00Z')), office: text(officeName) || '-',
      categories: selected.length > 1 ? selected.map(choice => categories[choice]).join(' · ') : '',
      filename: `Laporan_Absensi_${month}_${selected.join('_')}.pdf`, selected, days, rows, late
    };
  }

  function logoImage(doc, base64) {
    if (!base64) return null;
    const source = 'data:image/jpeg;base64,' + base64;
    try {
      const { width, height, fileType } = doc.getImageProperties(source);
      const scale = Math.min(35 / width, 12 / height);
      if (fileType === 'JPEG' && Number.isFinite(scale) && scale > 0) {
        return { source, width: width * scale, height: height * scale };
      }
    } catch { /* A damaged image cannot block the report. */ }
    return null;
  }

  function drawReport(report, fonts) {
    const doc = new g.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
    doc.addFileToVFS('GA-Regular.ttf', fonts.regular); doc.addFont('GA-Regular.ttf', 'GA', 'normal');
    doc.addFileToVFS('GA-Bold.ttf', fonts.bold); doc.addFont('GA-Bold.ttf', 'GA', 'bold');
    doc.setProperties({ title: report.title, subject: `${report.office} · ${report.period}`, creator: 'Portal GA', author: 'GA Services' });
    const margin = 12, right = doc.internal.pageSize.getWidth() - margin;
    const width = right - margin, pageHeight = doc.internal.pageSize.getHeight();
    const logo = logoImage(doc, fonts.logo);
    const titleX = logo ? margin + logo.width + 6 : margin;
    doc.setFont('GA', 'normal').setFontSize(8.5);
    const metadata = `${logo ? '' : 'General Affair Services · '}Office ${report.office} · Periode ${report.period} · WIT`;
    const lines = [metadata, report.categories].filter(Boolean).flatMap(value => doc.splitTextToSize(value, right - titleX));
    const headerLine = 23 + 3.7 * lines.length;
    const sectionY = headerLine + 6;
    const calendarTop = sectionY + 12, appendixTop = sectionY + 5;

    function drawHeader(section, count, pageNumber) {
      if (logo) doc.addImage(logo.source, 'JPEG', margin, 16 - logo.height / 2, logo.width, logo.height, 'logo-ga');
      doc.setFont('GA', 'bold').setFontSize(15.5).setTextColor(...ink);
      doc.text(report.title, titleX, 14.5);
      doc.setFont('GA', 'normal').setFontSize(8.5).setTextColor(...muted);
      lines.forEach((value, i) => doc.text(value, titleX, 20.8 + i * 3.7));
      doc.setDrawColor(...line).setLineWidth(0.22).line(margin, headerLine, right, headerLine);
      doc.setFont('GA', 'bold').setFontSize(10).setTextColor(...ink);
      doc.text(section + (pageNumber > 1 ? ' · Lanjutan' : ''), margin, sectionY);
      doc.setFont('GA', 'normal').setFontSize(8.5).setTextColor(...muted);
      doc.text(count, right, sectionY, { align: 'right' });
    }

    function calendarHeader({ pageNumber }) {
      drawHeader('Kalender Absensi', report.rows.length.toLocaleString('id-ID') + ' karyawan', pageNumber);
      const y = sectionY + 6;
      let x = margin;
      const legend = [];
      if (report.selected.some(type => type === 'late' || type === 'break')) legend.push(['yellow', 'Terlambat']);
      const missingLive = report.selected.some(type => type === 'one-missing' || type === 'missing');
      if (report.selected.includes('break')) legend.push(['red', missingLive ? 'Data kosong' : 'Finger kosong']);
      else if (missingLive) legend.push(['red', 'Live Attendance kosong']);
      if (report.selected.includes('briefing')) legend.push(['red', 'B · Tidak ikut briefing']);
      legend.push(['neutral', 'Tanggal lain']);
      doc.setFont('GA', 'normal').setFontSize(8).setTextColor(...muted);
      for (const [tone, label] of legend) {
        doc.setFillColor(...tones[tone].fillColor).setDrawColor(...line).setLineWidth(0.15);
        doc.roundedRect(x, y - 2.8, 4, 3.2, 0.6, 0.6, 'FD');
        doc.text(label, x + 6, y);
        x += 12 + doc.getTextWidth(label);
      }
    }

    const defaultTable = {
      tableWidth: width, showHead: 'everyPage', rowPageBreak: 'avoid', theme: 'grid',
      styles: { font: 'GA', fontSize: 8, textColor: ink, lineColor: line, lineWidth: 0.14, valign: 'middle' },
      headStyles: { fillColor: [236, 242, 246], textColor: ink, fontStyle: 'bold' }
    };
    const nameWidth = 50, nikWidth = 20, dayWidth = (width - nameWidth - nikWidth) / report.days.length;
    const calendarColumns = [{ header: 'Nama karyawan', dataKey: 'name' }, { header: 'NIK', dataKey: 'nik' }];
    const calendarStyles = { name: { cellWidth: nameWidth, fontStyle: 'bold' }, nik: { cellWidth: nikWidth, fontSize: 7 } };
    for (const date of report.days) {
      const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
      calendarColumns.push({ header: `${Number(date.slice(-2))}\n${weekdays[weekday]}`, dataKey: date });
      calendarStyles[date] = { cellWidth: dayWidth, fontSize: 6.4, halign: 'center', cellPadding: { top: 1.25, bottom: 1.25, left: 0.55, right: 0.55 } };
    }
    doc.autoTable({
      ...defaultTable, startY: calendarTop, margin: { top: calendarTop, bottom: 16, left: margin, right: margin },
      styles: { ...defaultTable.styles, cellPadding: 1.35, minCellHeight: 5.7 },
      columns: calendarColumns, columnStyles: calendarStyles, body: report.rows, willDrawPage: calendarHeader,
      didParseCell({ section, column, cell }) {
        if (section === 'head' && column.index >= 2) Object.assign(cell.styles, calendarStyles[column.dataKey]);
      }
    });

    if (report.late.length) {
      const firstAppendix = doc.getNumberOfPages() + 1;
      doc.addPage();
      doc.autoTable({
        ...defaultTable, startY: appendixTop, margin: { top: appendixTop, bottom: 16, left: margin, right: margin },
        styles: { ...defaultTable.styles, cellPadding: 2 },
        columns: [
          { header: 'Nama karyawan', dataKey: 'name' }, { header: 'NIK', dataKey: 'nik' },
          { header: 'Tanggal', dataKey: 'date' }, { header: 'Jenis temuan', dataKey: 'type' }, { header: 'Jam (WIT)', dataKey: 'time' }
        ],
        columnStyles: { nik: { cellWidth: 25 }, date: { cellWidth: 32 }, type: { cellWidth: 71 }, time: { cellWidth: 30 } },
        body: report.late,
        willDrawPage({ pageNumber }) {
          drawHeader('Lampiran Keterlambatan', report.late.length.toLocaleString('id-ID') + ' scan terlambat', pageNumber);
        }
      });
      // Keep the appendix on page two even when the calendar spans multiple pages.
      for (let page = firstAppendix, target = 2; page <= doc.getNumberOfPages(); page++, target++) {
        if (page !== target) doc.movePage(page, target);
      }
    }

    const total = doc.getNumberOfPages();
    for (let page = 1; page <= total; page++) {
      doc.setPage(page).setDrawColor(...line).setLineWidth(0.2).line(margin, pageHeight - 12, right, pageHeight - 12);
      doc.setFont('GA', 'normal').setFontSize(8).setTextColor(...muted);
      if (page === 1 && report.late.length) doc.text('Rincian jam pada halaman 2', margin, pageHeight - 7);
      doc.text(`Halaman ${page} dari ${total}`, right, pageHeight - 7, { align: 'right' });
    }
    return doc;
  }

  async function build(options) {
    const report = reportData(options);
    const fonts = await g.TrackingPDF.ready();
    return { doc: drawReport(report, fonts), filename: report.filename };
  }

  g.AbsensiPDF = Object.freeze({ build });
})(window);
