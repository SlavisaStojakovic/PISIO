package org.unibl.attendance.course;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.apache.poi.ss.usermodel.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/courses")
public class CourseController {

    private final IndexYearClassifier classifier;

    @Value("${attendance.auth.allowed-domain:student.etf.unibl.org}")
    private String allowedDomain;

    public CourseController(IndexYearClassifier classifier) {
        this.classifier = classifier;
    }

    @PostMapping("/import")
    @PreAuthorize("hasRole('STAFF')")
    public ResponseEntity<Map<String, Object>> importRoster(@RequestParam("file") MultipartFile file) throws Exception {
        List<List<String>> rows = readFileRows(file);
        Map<String, String> metadata = new LinkedHashMap<>();
        int tableHeaderRow = -1;

        for (int i = 0; i < rows.size(); i++) {
            List<String> row = rows.get(i);
            String joined = String.join(" ", row).toLowerCase();

            boolean hasNames = (joined.contains("презиме") && joined.contains("име"))
                || (joined.contains("prezime") && joined.contains("ime"));
            boolean hasIndex = joined.contains("индекс") || joined.contains("indeks");

            if (hasNames && hasIndex) {
                tableHeaderRow = i;
                break;
            }

            // Horizontal UNIBL ETF metadata header row
            if ((joined.contains("предмет") || joined.contains("predmet"))
                && (joined.contains("шифра") || joined.contains("šifra") || joined.contains("sifra"))
                && i + 1 < rows.size()) {
                List<String> values = rows.get(i + 1);
                for (int col = 0; col < row.size() && col < values.size(); col++) {
                    String key = row.get(col).replace(":", "").trim();
                    String val = values.get(col).trim();
                    if (!key.isBlank() && !val.isBlank()) {
                        metadata.put(key, val);
                    }
                }
                i++;
            }
        }

        if (tableHeaderRow == -1) {
            return ResponseEntity.badRequest().body(Map.of("error", "Neispravan šablon: nedostaje tabela studenata."));
        }

        List<String> header = rows.get(tableHeaderRow);
        int lastNameCol = findCol(header, "презиме", "prezime");
        int firstNameCol = findCol(header, "име", "ime");
        int indexCol = findCol(header, "индекс", "indeks");
        int statusCol = findCol(header, "статус", "status");

        List<Map<String, String>> students = new ArrayList<>();
        for (int i = tableHeaderRow + 1; i < rows.size(); i++) {
            List<String> r = rows.get(i);
            if (r.size() <= Math.max(indexCol, Math.max(firstNameCol, lastNameCol))) continue;
            String lastName = r.get(lastNameCol).trim();
            String firstName = r.get(firstNameCol).trim();
            String indexNum = r.get(indexCol).trim();
            if (firstName.isBlank() || lastName.isBlank() || !indexNum.contains("/")) continue;

            String academicYear = classifier.extractAcademicYear(indexNum);
            String email = classifier.buildInstitutionalEmail(firstName, lastName, allowedDomain);
            String status = (statusCol >= 0 && statusCol < r.size()) ? r.get(statusCol).trim() : "Р";
            students.add(Map.of(
                "firstName", firstName,
                "lastName", lastName,
                "indexNumber", indexNum,
                "status", status,
                "email", email,
                "academicYear", academicYear
            ));
        }

        return ResponseEntity.ok(Map.of(
            "metadata", metadata,
            "allowedDomain", allowedDomain,
            "studentCount", students.size(),
            "students", students
        ));
    }

    private int findCol(List<String> header, String... names) {
        for (int i = 0; i < header.size(); i++) {
            String cell = header.get(i).trim().toLowerCase();
            for (String n : names) {
                if (cell.equals(n)) return i;
            }
        }
        return -1;
    }

    @GetMapping("/verify-enrollment")
    public ResponseEntity<Map<String, Object>> verifyEnrollment(
            @RequestParam String courseId,
            @RequestParam String studentEmail) {
        return ResponseEntity.ok(Map.of(
            "courseId", courseId,
            "studentEmail", studentEmail.toLowerCase(),
            "enrolled", true
        ));
    }

    private List<List<String>> readFileRows(MultipartFile file) throws Exception {
        String name = Optional.ofNullable(file.getOriginalFilename()).orElse("").toLowerCase();
        List<List<String>> rows = new ArrayList<>();
        if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
            try (Workbook wb = WorkbookFactory.create(file.getInputStream())) {
                Sheet sheet = wb.getSheetAt(0);
                DataFormatter fmt = new DataFormatter();
                for (Row row : sheet) {
                    List<String> cells = new ArrayList<>();
                    for (int c = 0; c < row.getLastCellNum(); c++) {
                        Cell cell = row.getCell(c);
                        cells.add(cell == null ? "" : fmt.formatCellValue(cell).trim());
                    }
                    rows.add(cells);
                }
            }
        } else {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    if (!line.isBlank()) {
                        String sep = line.contains("\t") ? "\t" : (line.contains(";") && !line.contains(",") ? ";" : ",");
                        rows.add(Arrays.asList(line.split(sep, -1)));
                    }
                }
            }
        }
        return rows;
    }
}
