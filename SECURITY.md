# Opis implementiranih sigurnosnih mehanizama

Sistem za evidenciju prisustva putem QR koda implementira višeslojnu zaštitu (*Defense-in-Depth*) protiv zloupotreba:

## 1. Isključiva OAuth2 / OIDC autentifikacija i RBAC autorizacija
- Svi zahtjevi prolaze kroz **Spring Cloud Gateway** konfigurisan kao OAuth2 Resource Server koji verifikuje potpisane RS256 JWT tokene izdate od strane **Keycloak** OIDC provajdera.
- **Konfigurabilni institucionalni domen**: Eksterna konfiguracija (`attendance.auth.allowed-domain`) definiše domen fakulteta (npr. `student.etf.unibl.org`). Studenti se automatski vezuju za predmete putem pravila `ime.prezime@<konfigurisani_domen>`.
- Uloge `STAFF` (nastavnici, asistenti, demonstratori) i `STUDENT` strogo razdvajaju privilegije putem `@PreAuthorize` anotacija.

## 2. Vremenski ograničen i kriptografski potpisan rotirajući QR token
- Svaka aktivna sesija na serveru generiše kompaktni token strukture `QR1.<Base64UrlPayload>.<HMAC-SHA256>`.
- Payload sadrži `sessionId`, diskretni vremenski prozor (`slot = floor(now / interval)`), `iat`, `exp` i kriptografski `nonce`.
- Tajni ključ za HMAC-SHA256 (`QR_HMAC_SECRET`) nikada ne napušta backend.
- **Rotacija i invalidacija**: Kada istekne konfigurabilni interval (npr. 15s), token iz prethodnog prozora postaje nevažeći (`ROTATED_OUT` / `TOKEN_EXPIRED`), čime se eliminiše dijeljenje fotografije QR koda putem poruka (Viber/WhatsApp/Telegram).
- Verifikacija potpisa koristi `MessageDigest.isEqual` (constant-time comparison) protiv timing napada.

## 3. Zaštita od višestrukih prijava i trke za resursima (Race Conditions)
- Na nivou baze podataka postoji jedinstveno ograničenje `UNIQUE (session_id, student_email)`.
- Prije upisa, **attendance-qr-service** koristi distribuirani Redis lock (`SETNX lock:checkin:{sessionId}:{email}` sa TTL 5s) kako bi spriječio paralelne dvostruke zahtjeve istog studenta pri visokoj konkurentnosti.

## 4. Kontrola upisa i životnog ciklusa sesije
- Provjera pripadnosti: Student može evidentirati prisustvo isključivo ako je njegov normalizovani email pronađen u listi studenata za dati predmet.
- Zatvorene sesije (`ZATVORENA`) i novokreirane neaktivne sesije (`KREIRANA`) odbijaju sve prijave sa HTTP 409 Conflict.

## 5. Forenzika, detekcija anomalija i revizijski trag
- Uz svaku prijavu evidentiraju se: **IP adresa** (`X-Forwarded-For` / `RemoteAddr`), **User-Agent** zaglavlje i **tačan UTC vremenski žig**.
- Sistem automatski označava anomalije kada više različitih studenata izvrši prijavu sa iste IP adrese u istoj sesiji (indikacija dijeljenja uređaja ili proxy zloupotrebe).
- Nastavnik može u realnom vremenu putem WebSocket/STOMP dashboarda ukloniti sumnjiv unos.

## 6. Otpornost sistema i mrežni prekidi
- **Idempotency-Key**: Klijent šalje `Idempotency-Key` zaglavlje; ukoliko dođe do prekida mreže nakon što je server obradio zahtjev, ponovljeni pokušaj vraća prethodni rezultat bez dupliciranja ili lažne greške.
- **Resilience4j Circuit Breaker & Rate Limiter**: API Gateway štiti servise od preopterećenja i vraća strukturisan HTTP 503 fallback odgovor ako je zavisna komponenta privremeno nedostupna.
