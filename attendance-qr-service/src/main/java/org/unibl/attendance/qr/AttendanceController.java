package org.unibl.attendance.qr;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/attendance")
public class AttendanceController {

    private final QrTokenService qrTokenService;
    private final StringRedisTemplate redisTemplate;
    private final RabbitTemplate rabbitTemplate;
    private final SimpMessagingTemplate wsTemplate;

    public AttendanceController(
            QrTokenService qrTokenService,
            StringRedisTemplate redisTemplate,
            RabbitTemplate rabbitTemplate,
            SimpMessagingTemplate wsTemplate) {
        this.qrTokenService = qrTokenService;
        this.redisTemplate = redisTemplate;
        this.rabbitTemplate = rabbitTemplate;
        this.wsTemplate = wsTemplate;
    }

    @PostMapping("/checkin")
    public ResponseEntity<Map<String, Object>> checkIn(
            @RequestBody Map<String, String> body,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @AuthenticationPrincipal Jwt jwt,
            HttpServletRequest request) {

        String studentEmail = jwt != null ? jwt.getClaimAsString("email") : body.get("studentEmail");
        String qrToken = body.get("token");

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            String cached = redisTemplate.opsForValue().get("idem:" + idempotencyKey);
            if (cached != null) {
                return ResponseEntity.ok(Map.of(
                    "status", "ALREADY_COMMITTED_IDEMPOTENT",
                    "recordId", cached
                ));
            }
        }

        QrTokenService.VerifiedPayload payload = qrTokenService.verifyToken(qrToken, System.currentTimeMillis());

        String lockKey = "lock:checkin:" + payload.sessionId() + ":" + studentEmail;
        Boolean acquired = redisTemplate.opsForValue().setIfAbsent(lockKey, "1", Duration.ofSeconds(10));
        if (Boolean.FALSE.equals(acquired)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of("error", "DUPLICATE_CHECKIN", "message", "Student je već evidentiran u ovoj sesiji."));
        }

        String recordId = UUID.randomUUID().toString();
        String ipAddress = OptionalHeader(request.getHeader("X-Forwarded-For"), request.getRemoteAddr());
        String userAgent = OptionalHeader(request.getHeader("User-Agent"), "Unknown");

        Map<String, Object> event = Map.of(
            "recordId", recordId,
            "sessionId", payload.sessionId(),
            "studentEmail", studentEmail,
            "checkedInAt", Instant.now().toString(),
            "ipAddress", ipAddress,
            "userAgent", userAgent,
            "slot", payload.slot()
        );

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            redisTemplate.opsForValue().set("idem:" + idempotencyKey, recordId, Duration.ofMinutes(15));
        }

        rabbitTemplate.convertAndSend("attendance.exchange", "attendance.recorded", event);
        wsTemplate.convertAndSend("/topic/sessions/" + payload.sessionId(), event);

        return ResponseEntity.status(HttpStatus.CREATED).body(event);
    }

    private String OptionalHeader(String primary, String fallback) {
        return (primary != null && !primary.isBlank()) ? primary : fallback;
    }
}
