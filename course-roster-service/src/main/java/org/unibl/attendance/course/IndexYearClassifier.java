package org.unibl.attendance.course;

import java.text.Normalizer;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

@Component
public class IndexYearClassifier {

    private static final Pattern INDEX_PATTERN = Pattern.compile("(\\d+)\\s*[/-]\\s*(\\d{2,4})");
    private static final Map<Character, String> CYRILLIC_TO_LATIN = Map.ofEntries(
        Map.entry('а', "a"), Map.entry('б', "b"), Map.entry('в', "v"), Map.entry('г', "g"),
        Map.entry('д', "d"), Map.entry('ђ', "dj"), Map.entry('е', "e"), Map.entry('ж', "z"),
        Map.entry('з', "z"), Map.entry('и', "i"), Map.entry('ј', "j"), Map.entry('к', "k"),
        Map.entry('л', "l"), Map.entry('љ', "lj"), Map.entry('м', "m"), Map.entry('н', "n"),
        Map.entry('њ', "nj"), Map.entry('о', "o"), Map.entry('п', "p"), Map.entry('р', "r"),
        Map.entry('с', "s"), Map.entry('т', "t"), Map.entry('ћ', "c"), Map.entry('у', "u"),
        Map.entry('ф', "f"), Map.entry('х', "h"), Map.entry('ц', "c"), Map.entry('ч', "c"),
        Map.entry('џ', "dz"), Map.entry('ш', "s")
    );

    public String extractAcademicYear(String indexNumber) {
        Matcher matcher = INDEX_PATTERN.matcher(indexNumber == null ? "" : indexNumber.trim());
        if (!matcher.find()) {
            return "2025/2026";
        }
        int year = Integer.parseInt(matcher.group(2));
        if (year < 100) {
            year += 2000;
        }
        return year + "/" + (year + 1);
    }

    public String buildInstitutionalEmail(String firstName, String lastName, String allowedDomain) {
        String fn = normalizeAscii(firstName);
        String ln = normalizeAscii(lastName);
        String domain = allowedDomain.trim().toLowerCase().replaceAll("^@+", "");
        return fn + "." + ln + "@" + domain;
    }

    public String assignFirstYearGroup(String indexNumber, String lastName) {
        Matcher m = INDEX_PATTERN.matcher(indexNumber == null ? "" : indexNumber.trim());
        if (m.find()) {
            String serial = m.group(1);
            if (serial.startsWith("11")) return "Grupa 1 (11xx)";
            if (serial.startsWith("12")) return "Grupa 2 (12xx)";
            if (serial.startsWith("13")) return "Grupa 3 (13xx)";
        }
        String norm = normalizeAscii(lastName);
        if (!norm.isEmpty() && norm.charAt(0) <= 'l') {
            return "Grupa 1";
        }
        return "Grupa 2";
    }

    public String normalizeAscii(String raw) {
        if (raw == null) return "";
        StringBuilder sb = new StringBuilder();
        for (char ch : raw.trim().toLowerCase().toCharArray()) {
            if (CYRILLIC_TO_LATIN.containsKey(ch)) {
                sb.append(CYRILLIC_TO_LATIN.get(ch));
            } else if (ch == 'č' || ch == 'ć') {
                sb.append('c');
            } else if (ch == 'đ') {
                sb.append("dj");
            } else if (ch == 'š') {
                sb.append('s');
            } else if (ch == 'ž') {
                sb.append('z');
            } else {
                sb.append(ch);
            }
        }
        String nfd = Normalizer.normalize(sb.toString(), Normalizer.Form.NFD);
        return nfd.replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
            .replaceAll("[^a-z0-9]", "");
    }
}
