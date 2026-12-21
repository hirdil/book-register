# Book register

A Quarkus REST service on Java 25 LTS. Browse the catalog in React or use Swagger UI to explore the API. Keycloak issues short-lived service account tokens and MongoDB stores books by ISBN-13.

## Start locally

Install Docker with Compose v2 and OpenSSL. Run `./setup.sh` from this directory. It creates private random client secrets in .env once and starts all services. Allow time for the initial build and realm import. Follow startup with `docker compose logs -f api`.

### React web app

Open [Book Register](http://localhost:3000/) after startup. Search by title, author or ISBN, sort, toggle list and grid views, or bookmark books on this device. Covers come from Open Library by ISBN, with a title fallback. The web server uses the Keycloak reader service account for catalog reads. Anyone who can reach the web server can browse the catalog. Keep it on loopback or behind authenticated access.

To add a book, click **Add book**. Select a cover to edit or delete a record. Generate a temporary editor token from the project directory on the same machine as Keycloak.

```sh
python3 -c 'from smoke import token; print(token("editor"))'
```

Paste the token into the form. It stays in page memory until refresh or sign-out. Generate another when it expires. Never paste the client secret. The web container receives only the reader secret.

For frontend development with the Docker API running, use Node 24 in `web/`, run `npm ci && npm run build`, then `PORT=3300 API=http://localhost:8080 node --env-file=../.env server.js`. Visit http://localhost:3300/.

### REST API

Open [Swagger UI](http://localhost:8080/q/swagger-ui/) or [OpenAPI](http://localhost:8080/q/openapi). For a token, run the following from the repository with Python 3 installed.

```sh
TOKEN=$(python3 -c 'from smoke import token; print(token("reader"))')
curl -H "Authorization: Bearer $TOKEN" 'http://localhost:8080/api/books?q=harry&limit=5'
```

Paste the token into Swagger UI's Authorize dialog. Replace reader with editor for write access. Request another token after expiry.

| Method | Path | Access |
| --- | --- | --- |
| GET | /api/books | reader or editor |
| GET | /api/books/{isbn} | reader or editor |
| POST | /api/books | editor |
| PUT, DELETE | /api/books/{isbn} | editor |

Lists return total and items. Use q for a title or author substring or exact ISBN, offset from zero, and limit from 1 to 100. POST and PUT accept JSON like this.

```json
{"isbn":"9780132350884","title":"Clean Code","author":"Robert C. Martin","year":2008}
```

PUT replaces the entire record and keeps its ISBN. Duplicate ISBNs return 409. Run `python3 smoke.py` to check authentication, roles, validation, search and CRUD. The test creates and removes a temporary record.

## Storage and security

On first initialization MongoDB inserts 500 distinct checksum-verified ISBNs selected from [Goodbooks-10k](https://github.com/zygmuntz/goodbooks-10k) by Zygmunt Zając, using title, authors and original publication year from books.csv. The catalog volume survives `docker compose down`. Restart with `./setup.sh`. Seeding runs only on an empty data volume.

This setup is for local development. Only the API and Keycloak publish loopback ports. MongoDB relies on network isolation. Keycloak runs in development mode and imports the realm on container creation. Keep .env private. For production enable TLS, database authentication, persistent Keycloak storage, managed secrets and restrict API documentation.

## Tests

Run `mvn test` with Maven 3.9 and JDK 25. The JUnit suite uses Quarkus test identities and a Mockito mock of the MongoDB Panache repository. Dev Services and OIDC are disabled in the test profile. No database, Docker daemon or Keycloak server is required. The separate smoke test uses real services and checks persistence and token validation.
If port 8080 is busy, run `API_PORT=18080 ./setup.sh` and `API_PORT=18080 python3 smoke.py`. Use the same port for Swagger UI and curl.
