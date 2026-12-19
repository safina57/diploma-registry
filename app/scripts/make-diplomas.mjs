// Creates 12 fictional diplomas in samples/diplomas and one modified copy. Usage: npm run diplomas
import { mkdirSync, writeFileSync } from "node:fs"
import { PDFDocument, StandardFonts, rgb } from "pdf-lib"

const students = [
  "Alia Sample", "Bilel Sample", "Chaima Sample", "Dali Sample", "Emna Sample", "Firas Sample",
  "Ghada Sample", "Hatem Sample", "Ines Sample", "Jawher Sample", "Khadija Sample", "Louay Sample",
]
const red = rgb(0.608, 0.106, 0.125)
const ink = rgb(0.12, 0.12, 0.14)

async function diploma(name, number, honours) {
  const pdf = await PDFDocument.create()
  // Fixed dates, so that the script always gives the same bytes and the same fingerprints.
  const date = new Date("2026-12-25T00:00:00Z")
  pdf.setTitle(`Fictional diploma ${number}`)
  pdf.setCreationDate(date)
  pdf.setModificationDate(date)
  const [serif, sans] = [await pdf.embedFont(StandardFonts.TimesRoman), await pdf.embedFont(StandardFonts.Helvetica)]
  const page = pdf.addPage([842, 595])
  const center = (text, y, size, font = sans, color = ink) =>
    page.drawText(text, { x: (842 - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color })
  page.drawRectangle({ x: 28, y: 28, width: 786, height: 539, borderColor: red, borderWidth: 3 })
  center("Fictional diploma", 460, 40, serif, red)
  center("Specimen for a student project. It has no value.", 428, 13)
  center(name, 330, 34, serif)
  center("Software Engineering, class of 2027", 290, 17)
  center(`Honours: ${honours}`, 258, 17)
  center(`Specimen number ${number}`, 80, 12)
  return pdf.save()
}

const folder = new URL("../samples/", import.meta.url)
mkdirSync(new URL("diplomas/", folder), { recursive: true })
for (const [i, name] of students.entries()) {
  const number = String(i + 1).padStart(2, "0")
  writeFileSync(new URL(`diplomas/diploma-${number}.pdf`, folder), await diploma(name, number, "Good"))
}
writeFileSync(new URL("modified-diploma-01.pdf", folder), await diploma(students[0], "01", "Excellent"))
