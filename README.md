# Book register

A Quarkus REST service on Java 25 LTS. Browse the catalog in React or use Swagger UI to explore the API. Keycloak issues short-lived user and service account tokens and MongoDB stores books by ISBN-13.

![Book Register library in list view with 500 books and two saved titles](docs/library.png)

## Start locally

Install Docker with Compose v2 and OpenSSL. Run `./setup.sh` from this directory. It creates private random passwords and client secrets in .env once and starts all services. Allow time for the initial build and realm import. Follow startup with `docker compose logs -f api`.

### React web app

Open [Book Register](http://localhost:3000/) using the exact hostname shown. Keycloak redirects back to this origin. Sign in with one of the local accounts created by setup. Find the corresponding password in the untracked `.env` file.

| Username | Password variable | Permissions |
| --- | --- | --- |
| reader | READER_PASSWORD | Browse, search and bookmark |
| editor | EDITOR_PASSWORD | Reader access plus create, edit and delete |

Use the top-right account menu to sign out. Bookmarks stay in this browser under the signed-in account. Cover images come from Open Library by ISBN.

The React client uses Keycloak authorization code flow with PKCE S256 and keeps tokens in memory. The web server proxies the login routes and passes bearer tokens to Quarkus. Quarkus validates issuer, audience and realm roles. No client secrets are needed by the web container. Service accounts remain available for API clients.

To upgrade an old checkout run `./setup.sh` again. It adds any missing passwords and recreates the development Keycloak container when its configuration changes. For frontend development run `docker compose stop web`, then in `web/` use Node 24 and run `npm ci && npm run build` followed by `API=http://localhost:8080 node server.js`. Keep the same localhost URL. For a private HTTPS reverse proxy set WEB_ORIGIN in .env to the exact HTTPS origin without a trailing slash before setup.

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

This setup is for local development. The web app, API and Keycloak publish loopback ports. MongoDB relies on network isolation. Keycloak runs in development mode and imports the realm on container creation. Keep .env private. For production enable TLS, database authentication, persistent Keycloak storage, managed secrets and restrict API documentation.

## Tests

Run `mvn test` with Maven 3.9 and JDK 25. The JUnit suite uses Quarkus test identities and a Mockito mock of the MongoDB Panache repository. Dev Services and OIDC are disabled in the test profile. No database, Docker daemon or Keycloak server is required. The separate smoke test uses real services and checks persistence and token validation.
If port 8080 is busy, run `API_PORT=18080 ./setup.sh` and `API_PORT=18080 python3 smoke.py`. Use the same port for Swagger UI and curl.

Run `python3 web_auth_test.py` against the local stack with Python Playwright and its Chromium browser installed to check login, role-specific controls and logout.
