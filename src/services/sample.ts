import * as PDFLib from 'pdf-lib'
export async function example() {
  const doc = await PDFLib.PDFDocument.create()
  const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica)
  const bold = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold)
  const ink = PDFLib.rgb(0.09, 0.19, 0.22)
  const pale = PDFLib.rgb(0.9, 0.93, 0.94)
  const colors: [number, number, number][] = [
    [0.05, 0.46, 0.39],
    [0.2, 0.38, 0.67],
    [0.63, 0.32, 0.22],
    [0.31, 0.29, 0.52]
  ]
  for (let i = 1; i <= 200; i++) {
    const page = doc.addPage()
    const section = Math.floor((i - 1) / 10)
    const accent = PDFLib.rgb(...colors[section % colors.length])
    const rect = (x: number, y: number, width: number, height: number, color: PDFLib.RGB) =>
      page.drawRectangle({ x, y, width, height, color })
    page.drawText('PageCut', { x: 48, y: 772, size: 22, font: bold, color: ink })
    page.drawText('SAMPLE DOCUMENT', { x: 426, y: 774, size: 12, font, color: accent })
    rect(48, 735, 499, 2, pale)
    rect(48, 654, 48, 7, accent)
    page.drawText('Page ' + i, { x: 46, y: 546, size: 82, font: bold, color: ink })
    page.drawText('Section ' + String(section + 1).padStart(2, '0') + '    /    20', {
      x: 50,
      y: 497,
      size: 18,
      font,
      color: accent
    })
    // A ten-page position indicator makes adjacent thumbnails easy to identify.
    for (let j = 0; j < 10; j++) rect(49 + j * 50, 210, 42, 40 + j * 21, j <= (i - 1) % 10 ? accent : pale)
    rect(48, 91, 499, 2, pale)
    page.drawText('Your PDFs stay yours.', { x: 48, y: 55, size: 13, font, color: ink })
    page.drawText(String(i).padStart(3, '0') + ' / 200', { x: 490, y: 55, size: 13, font, color: accent })
  }
  return doc
}
