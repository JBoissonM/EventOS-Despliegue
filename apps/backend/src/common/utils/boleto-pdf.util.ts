import PDFDocument from 'pdfkit';

export interface DatosBoletoPdf {
  nombreAsistente: string;
  idBoleto: number;
  nombreEvento: string;
  nombreSubEvento: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  nombreRecinto: string;
  asiento?: { fila: string; numero: number } | null;
  qrBase64?: string;
}

export async function generarPDFBoleto(datos: DatosBoletoPdf): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margin: 0 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const startX = 40;
    const startY = 40;
    const width = 532;
    const innerWidth = width - 60;
    const col1X = startX + 45;
    const col2X = startX + 140;
    const valueWidth = width - 185;

    const saludo = `Hola ${datos.nombreAsistente},`;
    const introduccion = 'Tu lugar ha sido reservado exitosamente. A continuación encontrarás los detalles de tu boleto:';
    const pie = 'Si no puedes asistir, recuerda cancelar tu reservación desde la sección "Mis Boletos" en la plataforma.';

    const textoAsiento = datos.asiento
      ? `Fila ${datos.asiento.fila}, Asiento ${datos.asiento.numero}`
      : 'Admisión general — Sin asiento asignado';

    const fields = [
      { label: 'Folio:', value: `#${datos.idBoleto}` },
      { label: 'Evento:', value: datos.nombreEvento },
      { label: 'Actividad:', value: datos.nombreSubEvento },
      { label: 'Horario:', value: `${datos.fecha} (${datos.horaInicio} - ${datos.horaFin})` },
      { label: 'Recinto:', value: datos.nombreRecinto },
      { label: 'Lugar:', value: textoAsiento },
    ];

    const measure = (
      text: string,
      font: string,
      size: number,
      availableWidth: number,
    ) => doc.font(font).fontSize(size).heightOfString(text, {
      width: availableWidth,
    });

    const calculateLayout = (
      fontSize: number,
      greetingSize: number,
      qrSize: number,
      minRowHeight: number,
    ) => {
      const greetingHeight = Math.max(
        25,
        measure(saludo, 'Helvetica-Bold', greetingSize, innerWidth) + 9,
      );

      const introHeight = Math.max(
        40,
        measure(introduccion, 'Helvetica', fontSize, innerWidth) + 12,
      );

      const rowHeights = fields.map((field) =>
        Math.max(
          minRowHeight,
          measure(field.value, 'Helvetica', fontSize, valueWidth) + 8,
          measure(field.label, 'Helvetica-Bold', fontSize, 90) + 8,
        ),
      );

      const tableHeight = 26 + rowHeights.reduce((sum, h) => sum + h, 0);
      const tableY = startY + 100 + greetingHeight + introHeight;
      const qrY = tableY + tableHeight + 30;

      const footerY = qrY +
        (datos.qrBase64 ? 25 + qrSize + 40 : 50) +
        15;

      const footerHeight = measure(pie, 'Helvetica', 10, innerWidth);

      const containerHeight = Math.max(
        datos.qrBase64 ? 660 : 420,
        footerY + footerHeight + 25 - startY,
      );

      return {
        fontSize,
        greetingSize,
        qrSize,
        greetingHeight,
        introHeight,
        rowHeights,
        tableHeight,
        tableY,
        qrY,
        footerY,
        containerHeight,
      };
    };

    const layouts = [
      [12, 14, 180, 24],
      [11, 13, 165, 22],
      [10, 12, 150, 20],
      [9, 11, 140, 18],
    ];

    const layout = layouts
      .map(([font, greeting, qr, row]) =>
        calculateLayout(font, greeting, qr, row),
      )
      .find((candidate) =>
        startY + candidate.containerHeight <= doc.page.height - 40,
      );

    if (!layout) {
      reject(new Error('Los datos del boleto exceden el espacio disponible.'));
      doc.end();
      return;
    }

    doc.save();
    doc.roundedRect(startX, startY, width, layout.containerHeight, 12).clip();
    doc.rect(startX, startY, width, 70).fill('#6b1d2f');
    doc.font('Helvetica-Bold').fontSize(22).fillColor('#ffffff');
    doc.text('Confirmación de Reserva - EventOS', startX, startY + 25, {
      width,
      align: 'center',
    });
    doc.restore();

    doc.roundedRect(startX, startY, width, layout.containerHeight, 12)
      .lineWidth(1).strokeColor('#e2e8f0').stroke();

    let y = startY + 100;

    doc.font('Helvetica').fontSize(layout.greetingSize).fillColor('#334155');
    doc.text('Hola ', startX + 30, y, {
      width: innerWidth,
      continued: true,
    }).font('Helvetica-Bold').text(`${datos.nombreAsistente},`);

    y += layout.greetingHeight;

    doc.font('Helvetica').fontSize(layout.fontSize);
    doc.text(introduccion, startX + 30, y, { width: innerWidth });

    doc.roundedRect(
      startX + 30,
      layout.tableY,
      innerWidth,
      layout.tableHeight,
      8,
    ).fill('#f8fafc');

    y = layout.tableY + 20;

    fields.forEach((field, index) => {
      doc.font('Helvetica-Bold').fontSize(layout.fontSize)
        .fillColor('#1e293b')
        .text(field.label, col1X, y, { width: 90 });

      doc.font('Helvetica').fontSize(layout.fontSize)
        .fillColor('#334155')
        .text(field.value, col2X, y, { width: valueWidth });

      y += layout.rowHeights[index];
    });

    y = layout.qrY;

    if (datos.qrBase64) {
      doc.font('Helvetica-Bold').fontSize(layout.fontSize)
        .fillColor('#1e293b')
        .text('Presenta este código QR en el acceso:', startX, y, {
          width,
          align: 'center',
        });

      y += 25;

      const imageBuffer = Buffer.from(
        datos.qrBase64.replace(/^data:image\/png;base64,/, ''),
        'base64',
      );

      const qrX = startX + (width - layout.qrSize) / 2;

      doc.rect(
        qrX - 5,
        y - 5,
        layout.qrSize + 10,
        layout.qrSize + 10,
      ).lineWidth(1).strokeColor('#e2e8f0').stroke();

      doc.image(imageBuffer, qrX, y, {
        width: layout.qrSize,
        height: layout.qrSize,
      });
    } else {
      doc.font('Helvetica-Oblique').fontSize(layout.fontSize)
        .fillColor('#64748b')
        .text('Esta actividad no requiere presentar código QR en la entrada.', startX + 30, y, {
          width: innerWidth,
          align: 'center',
        });
    }

    y = layout.footerY - 15;

    doc.moveTo(startX + 30, y)
      .lineTo(startX + width - 30, y)
      .lineWidth(1).strokeColor('#e2e8f0').stroke();

    doc.font('Helvetica').fontSize(10).fillColor('#64748b');
    doc.text(pie, startX + 30, layout.footerY, {
      width: innerWidth,
      align: 'center',
    });

    doc.end();
  });
}