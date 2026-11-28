package org.unibl.attendance.qr;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class QrTokenService {

    private static final String HMAC_ALGO = "HmacSHA256";
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Value("${attendance.qr.hmac-secret:unibl-qr-distributed-hmac-secret-2026-prod}")
    private String hmacSecret;

    @Value("${attendance.qr.rotation-interval-seconds:15}")
    private int rotationIntervalSeconds;

    public String generateToken(String sessionId, long nowMillis) {
        long windowMs = Math.max(5, rotationIntervalSeconds) * 1000L;
        long slot = nowMillis / windowMs;
        long iat = slot * windowMs;
        long exp = iat + windowMs;
        try {
            String payloadJson = objectMapper.writeValueAsString(Map.of(
                "v", 1,
                "sid", sessionId,
                "slot", slot,
                "iat", iat,
                "exp", exp
            ));
            String encoded = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payloadJson.getBytes(StandardCharsets.UTF_8));
            String sig = sign(encoded);
            return "QR1." + encoded + "." + sig;
        } catch (Exception e) {
            throw new IllegalStateException("Greška pri generisanju QR tokena", e);
        }
    }

    public VerifiedPayload verifyToken(String token, long nowMillis) {
        if (token == null || !token.startsWith("QR1.")) {
            throw new SecurityException("Neispravan format QR tokena.");
        }
        String[] parts = token.split("\\.");
        if (parts.length != 3) {
            throw new SecurityException("Nepotpun QR token.");
        }
        String expectedSig = sign(parts[1]);
        if (!MessageDigest.isEqual(
                parts[2].getBytes(StandardCharsets.UTF_8),
                expectedSig.getBytes(StandardCharsets.UTF_8))) {
            throw new SecurityException("Nevažeći HMAC-SHA256 potpis QR tokena.");
        }
        try {
            byte[] decoded = Base64.getUrlDecoder().decode(parts[1]);
            @SuppressWarnings("unchecked")
            Map<String, Object> claims = objectMapper.readValue(decoded, Map.class);
            long slot = ((Number) claims.get("slot")).longValue();
            long exp = ((Number) claims.get("exp")).longValue();
            String sessionId = (String) claims.get("sid");

            long currentSlot = nowMillis / (Math.max(5, rotationIntervalSeconds) * 1000L);
            if (slot < currentSlot || nowMillis > exp) {
                throw new SecurityException("QR kod je rotiran ili je vremenski prozor istekao.");
            }
            return new VerifiedPayload(sessionId, slot, Instant.ofEpochMilli(exp));
        } catch (SecurityException se) {
            throw se;
        } catch (Exception e) {
            throw new SecurityException("Dekodiranje QR tokena nije uspjelo.");
        }
    }

    private String sign(String data) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGO);
            mac.init(new SecretKeySpec(hmacSecret.getBytes(StandardCharsets.UTF_8), HMAC_ALGO));
            byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        } catch (Exception e) {
            throw new IllegalStateException("HMAC greška", e);
        }
    }

    public record VerifiedPayload(String sessionId, long slot, Instant expiresAt) {}
}
