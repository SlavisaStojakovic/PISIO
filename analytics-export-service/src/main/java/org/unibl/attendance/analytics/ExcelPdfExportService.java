package org.unibl.attendance.analytics;

import com.lowagie.text.Document;
import com.lowagie.text.Paragraph;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import java.io.ByteArrayOutputStream;
import java.util.Comparator;
import java.util.List;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

@Service
public class ExcelPdfExportService {

    public record StudentCumulativeRow(
        String firstName, String lastName, String indexNumber,
        String email, int arrivals, int absences, double attendancePercent) {}

    public byte[] exportCumulativeExcel(String courseTitle, List<StudentCumulativeRow> rows) throws Exception {
        List<StudentCumulativeRow> sorted = rows.stream()
            .sorted(Comparator.comparingInt(StudentCumulativeRow::arrivals).reversed())
            .toList();

        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("Kumulativna evidencija");
            Row title = sheet.createRow(0);
            title.createCell(0).setCellValue("Predmet: " + courseTitle);

            Row header = sheet.createRow(2);
            header.createCell(0).setCellValue("Ime");
            header.createCell(1).setCellValue("Prezime");
            header.createCell(2).setCellValue("Broj indeksa");
            header.createCell(3).setCellValue("E-mail");
            header.createCell(4).setCellValue("Broj dolazaka");
            header.createCell(5).setCellValue("Broj izostanaka");
            header.createCell(6).setCellValue("Postotak prisustva (%)");

            int r = 3;
            for (StudentCumulativeRow item : sorted) {
                Row row = sheet.createRow(r++);
                row.createCell(0).setCellValue(item.firstName());
                row.createCell(1).setCellValue(item.lastName());
                row.createCell(2).setCellValue(item.indexNumber());
                row.createCell(3).setCellValue(item.email());
                row.createCell(4).setCellValue(item.arrivals());
                row.createCell(5).setCellValue(item.absences());
                row.createCell(6).setCellValue(item.attendancePercent());
            }
            wb.write(out);
            return out.toByteArray();
        }
    }

    public byte[] exportCumulativePdf(String courseTitle, List<StudentCumulativeRow> rows) throws Exception {
        List<StudentCumulativeRow> sorted = rows.stream()
            .sorted(Comparator.comparingInt(StudentCumulativeRow::arrivals).reversed())
            .toList();

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document();
            PdfWriter.getInstance(doc, out);
            doc.open();
            doc.add(new Paragraph("Kumulativni izvještaj prisustva — " + courseTitle));
            doc.add(new Paragraph(" "));
            PdfPTable table = new PdfPTable(6);
            table.addCell("Ime i prezime");
            table.addCell("Indeks");
            table.addCell("E-mail");
            table.addCell("Dolasci");
            table.addCell("Izostanci");
            table.addCell("Postotak");
            for (StudentCumulativeRow item : sorted) {
                table.addCell(item.firstName() + " " + item.lastName());
                table.addCell(item.indexNumber());
                table.addCell(item.email());
                table.addCell(String.valueOf(item.arrivals()));
                table.addCell(String.valueOf(item.absences()));
                table.addCell(item.attendancePercent() + "%");
            }
            doc.add(table);
            doc.close();
            return out.toByteArray();
        }
    }
}
