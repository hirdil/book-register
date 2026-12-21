"""Run against the local Compose stack with python3 smoke.py."""
import json
import os
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from urllib.parse import urlencode

secrets = dict(line.strip().split("=", 1) for line in open(".env") if "=" in line)


def token(role):
    data = urlencode(dict(grant_type="client_credentials", client_id=role,
                          client_secret=secrets[role.upper() + "_SECRET"])).encode()
    with urlopen("http://localhost:8180/realms/books/protocol/openid-connect/token",
                 data, timeout=10) as response:
        return json.load(response)["access_token"]


def request(status, bearer=None, method="GET", path="", body=None):
    headers = {"Content-Type": "application/json"}
    if bearer:
        headers["Authorization"] = "Bearer " + bearer
    data = json.dumps(body).encode() if body else None
    req = Request(f"http://localhost:{os.getenv('API_PORT', '8080')}/api/books" + path, data, headers, method=method)
    try:
        response = urlopen(req, timeout=15)
    except HTTPError as error:
        response = error
    with response:
        result = response.read()
        assert response.code == status, (method, path, response.code, result[:300])
        if result and status < 300:
            return json.loads(result)


if __name__ == "__main__":
    reader, editor = token("reader"), token("editor")
    request(401)
    page = request(200, reader, path="?limit=2")
    print("Books before test:", page["total"])
    assert len(page["items"]) <= 2
    book = dict(isbn="9780000000002", title="Smoke test", author="Test", year=2025)
    path = "/" + book["isbn"]
    request(403, reader, "POST", body=book)
    request(400, editor, "POST", body=dict(book, title=""))
    request(201, editor, "POST", body=book)
    try:
        request(409, editor, "POST", body=book)
        assert request(200, reader, path=path) == book
        book["year"] += 1
        request(200, editor, "PUT", path, book)
        assert request(200, reader, path="?q=" + book["isbn"])["items"] == [book]
    finally:
        request(204, editor, "DELETE", path)
    request(404, reader, path=path)
    print("Passed")
