# Distribuirani sistem za evidenciju prisustva studenata putem QR koda

Kompletan kontejnerizovani mikroservisni sistem realizovan u **Java 21**, **Spring Boot 3.4**, **Spring Cloud 2024**, **Keycloak (OAuth2/OIDC)**, **PostgreSQL**, **Redis**, **RabbitMQ** i **Docker Compose / Kubernetes**.

## Arhitektura sistema

1. **discovery-service (Netflix Eureka, port 8761)** — dinamičko registrovanje i otkrivanje mikroservisa (Service Discovery).
2. **config-service (Spring Cloud Config, port 8888)** — centralizovana eksterna konfiguracija (dozvoljeni OIDC domen, interval rotacije QR koda, prag prisustva za analitiku).
3. **api-gateway (Spring Cloud Gateway, port 8080)** — jedinstvena ulazna tačka, OAuth2/JWT validacija, Resilience4j Circuit Breaker sa fallback odgovorima, Redis Rate Limiter.
4. **course-roster-service (port 8081)** — upravljanje predmetima, parsiranje fakultetskih Excel (.xlsx) i CSV šablona, automatska klasifikacija po studijskoj godini na osnovu broja indeksa, automatsko mapiranje `ime.prezime@<domen>`.
5. **attendance-qr-service (port 8082)** — životni ciklus sesija (`KREIRANA`, `AKTIVNA`, `ZATVORENA`), HMAC-SHA256 rotirajući QR kodovi, WebSocket/STOMP real-time dashboard, detekcija IP/User-Agent anomalija, idempotentnost i Redis/DB zaključavanje, asinhrono slanje događaja na RabbitMQ.
6. **analytics-export-service (port 8083)** — asinhroni RabbitMQ potrošač događaja, semestralna analitika, poređenje grupa, Apache POI (.xlsx) i OpenPDF (.pdf) eksport (pojedinačne sesije i kumulativni izvještaj sortiran opadajuće po broju dolazaka).
7. **keycloak (port 8180)** — institucionalni OAuth2/OIDC Identity Provider sa prekonfigurisanim realmom `unibl-attendance`.

## Preduslovi (Windows 10)

- Instaliran **Docker Desktop for Windows** (sa WSL2 backendom)
- Slobodni portovi: `8080`, `8180`, `8761`, `8888`, `5432`, `6379`, `5672`, `15672`

## Pokretanje jednom komandom (Docker Compose - Windows 10 PowerShell / CMD)

- Otvorite PowerShell ili Command Prompt u tom folderu i pokrenite (BuildKit dijeli `.m2` keš između servisa i sprječava paralelne TLS greške ka Maven Centralu):

```powershell
docker compose up --build
```

Ako koristite stariju verziju Docker Compose-a, prethodno uključite BuildKit u PowerShell-u:

```powershell
$env:DOCKER_BUILDKIT=1
$env:COMPOSE_DOCKER_CLI_BUILD=1
docker compose up --build
```

Za pokretanje u pozadini:

```powershell
docker compose up -d --build
```


3. Provjera statusa servisa:
   - API Gateway: `http://localhost:8080`
   - Eureka Dashboard: `http://localhost:8761`
   - Config Server: `http://localhost:8888/attendance-qr-service/default`
   - Keycloak OIDC Console: `http://localhost:8180` (admin / admin)
   - RabbitMQ Management: `http://localhost:15672` (guest / guest)

## Testni nalozi (Keycloak realm: unibl-attendance)

- **Nastavnik (STAFF)**: `marko.markovic@etf.unibl.org` / lozinka: `Nastavnik123!`
- **Asistent (STAFF)**: `ana.petrovic@etf.unibl.org` / lozinka: `Asistent123!`
- **Student (STUDENT)**: `petar.covic@student.etf.unibl.org` / lozinka: `Student123!`
- **Student (STUDENT)**: `milica.jovanovic@student.etf.unibl.org` / lozinka: `Student123!`

## Pokretanje automatizovanih testova (abuse & resilience scenariji)

```powershell
mvn test -pl attendance-qr-service -Dtest=ResilienceAndAbuseScenarioTests
```

## Kubernetes Deployment

Manifesti se nalaze u folderu `k8s/`:

```powershell
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/infrastructure.yaml
kubectl apply -f k8s/microservices.yaml
kubectl apply -f k8s/ingress.yaml
```
