package org.unibl.attendance.gateway;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class GatewayHomeController {

    @GetMapping(value = "/", produces = MediaType.TEXT_HTML_VALUE)
    public String home() {
        return """
            <!DOCTYPE html>
            <html lang="bs">
            <head><meta charset="UTF-8"><title>QR Attendance API Gateway</title></head>
            <body style="font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;line-height:1.5;color:#1e293b">
              <h1>UNIBL ETF — QR Attendance API Gateway (8080)</h1>
              <p>Gateway je aktivan. Zaštićene rute zahtijevaju Keycloak OAuth2 Bearer JWT token.</p>
              <ul>
                <li><a href="/actuator/health">/actuator/health</a> — Health status</li>
                <li><code>/api/courses/**</code> &rarr; course-roster-service (8081)</li>
                <li><code>/api/sessions/**, /api/attendance/**, /ws-attendance/**</code> &rarr; attendance-qr-service (8082)</li>
                <li><code>/api/analytics/**, /api/exports/**</code> &rarr; analytics-export-service (8083)</li>
              </ul>
            </body>
            </html>
            """;
    }
}
