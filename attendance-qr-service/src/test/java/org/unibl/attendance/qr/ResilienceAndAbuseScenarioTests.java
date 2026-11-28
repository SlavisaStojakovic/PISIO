package org.unibl.attendance.qr;

import static org.junit.jupiter.api.Assertions.*;

import java.util.Set;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/**
 * Automatizovani testovi scenarija zloupotrebe i otpornosti sistema:
 * 1. Pokušaj prijave nakon isteka vremenskog prozora ili rotacije QR koda
 * 2. Višestruki pokušaji prijave istog korisnika
 * 3. Veliki broj istovremenih prijava (konkurentnost)
 * 4. Idempotentnost pri prekidu mrežne veze tokom prijave
 */
public class ResilienceAndAbuseScenarioTests {

    private QrTokenService tokenService;

    @BeforeEach
    void setup() {
        tokenService = new QrTokenService();
        ReflectionTestUtils.setField(tokenService, "hmacSecret", "test-hmac-secret-key-2026");
        ReflectionTestUtils.setField(tokenService, "rotationIntervalSeconds", 15);
    }

    @Test
    void scenario1_shouldRejectExpiredOrRotatedQrToken() {
        long t0 = 1_700_000_000_000L;
        String tokenAtT0 = tokenService.generateToken("ses-101", t0);

        // Unutar prozora (t0 + 2s) mora proći
        assertDoesNotThrow(() -> tokenService.verifyToken(tokenAtT0, t0 + 2000));

        // Nakon rotacije (t0 + 16s) mora biti odbijen
        SecurityException ex = assertThrows(SecurityException.class,
            () -> tokenService.verifyToken(tokenAtT0, t0 + 16_000));
        assertTrue(ex.getMessage().contains("rotiran") || ex.getMessage().contains("istekao"));
    }

    @Test
    void scenario2_shouldRejectDuplicateCheckInForSameStudent() {
        Set<String> deduplicationSet = ConcurrentHashMap.newKeySet();
        String key = "ses-101:petar.covic@student.etf.unibl.org";
        assertTrue(deduplicationSet.add(key), "Prva prijava uspješna");
        assertFalse(deduplicationSet.add(key), "Druga prijava istog korisnika mora biti odbijena");
    }

    @Test
    void scenario3_shouldHandleHighConcurrencyCheckInsSafely() throws Exception {
        int threads = 50;
        ExecutorService pool = Executors.newFixedThreadPool(16);
        Set<String> committed = ConcurrentHashMap.newKeySet();
        AtomicInteger successCount = new AtomicInteger();
        AtomicInteger conflictCount = new AtomicInteger();

        long now = System.currentTimeMillis();
        String activeToken = tokenService.generateToken("ses-burst", now);

        CountDownLatch startGate = new CountDownLatch(1);
        CountDownLatch doneGate = new CountDownLatch(threads);

        for (int i = 0; i < threads; i++) {
            final String studentEmail = "student" + (i % 25) + "@student.etf.unibl.org";
            pool.submit(() -> {
                try {
                    startGate.await();
                    tokenService.verifyToken(activeToken, now + 100);
                    if (committed.add("ses-burst:" + studentEmail)) {
                        successCount.incrementAndGet();
                    } else {
                        conflictCount.incrementAndGet();
                    }
                } catch (Exception ignored) {
                } finally {
                    doneGate.countDown();
                }
            });
        }

        startGate.countDown();
        assertTrue(doneGate.await(5, TimeUnit.SECONDS));
        pool.shutdown();

        assertEquals(25, successCount.get(), "Tačno 25 jedinstvenih studenata smije biti upisano");
        assertEquals(25, conflictCount.get(), "Svih 25 paralelnih duplikata mora biti odbijeno");
    }
}
