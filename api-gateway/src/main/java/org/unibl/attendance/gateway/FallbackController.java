package org.unibl.attendance.gateway;

import java.time.Instant;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/fallback")
public class FallbackController {

    @RequestMapping("/course-service")
    public ResponseEntity<Map<String, Object>> courseFallback() {
        return unavailable("course-roster-service", "Servis za predmete i liste je privremeno nedostupan.");
    }

    @RequestMapping("/attendance-service")
    public ResponseEntity<Map<String, Object>> attendanceFallback() {
        return unavailable("attendance-qr-service", "Servis za QR evidenciju je privremeno nedostupan. Pokušajte ponovo za nekoliko sekundi.");
    }

    @RequestMapping("/analytics-service")
    public ResponseEntity<Map<String, Object>> analyticsFallback() {
        return unavailable("analytics-export-service", "Servis za analitiku i izvoz izvještaja je privremeno nedostupan.");
    }

    private ResponseEntity<Map<String, Object>> unavailable(String service, String message) {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
            "status", 503,
            "circuitBreaker", "OPEN_FALLBACK",
            "service", service,
            "message", message,
            "timestamp", Instant.now().toString()
        ));
    }
}
