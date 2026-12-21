import Keycloak from "keycloak-js";
const auth = new Keycloak({
  url: location.origin,
  realm: "books",
  clientId: "book-web",
});
const redirectUri = location.origin + "/";
async function api(url, options = {}) {
  try {
    await auth.updateToken(30);
  } catch {
    location.replace(redirectUri);
    throw Error("Session expired");
  }
  const response = await fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: "Bearer " + auth.token },
  });
  if (response.status === 401) {
    auth.clearToken();
    root.render(
      <div className="empty">
        The API could not verify your session. <a href="/">Try signing in again</a>
      </div>,
    );
    throw Error("Session rejected");
  }
  return response;
}
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LibraryBig,
  Bookmark,
  Search,
  Plus,
  ChevronDown,
  LayoutGrid,
  List,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  X,
  BookOpen,
  Pencil,
  Trash2,
} from "lucide-react";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource/fraunces/latin-600.css";
import "./style.css";

const featured =
  "9780618260300 9780739326220 9780142000670 9780684830490 9780385732550 9780439554930 9780060764890 9780060513030 9781416914280 9780439244190 9780141439600 9780307269980".split(
    " ",
  );
const rank = (b) =>
  featured.indexOf(b.isbn) < 0 ? 999 : featured.indexOf(b.isbn);
const title = (b) => b.title.replace(/ \([^)]*#.*\)$/, "");
const sorts = {
  Featured: (a, b) => rank(a) - rank(b),
  "Title A–Z": (a, b) => a.title.localeCompare(b.title),
  "Author A–Z": (a, b) => a.author.localeCompare(b.author),
  "Newest first": (a, b) => b.year - a.year,
  "Oldest first": (a, b) => a.year - b.year,
};
const blank = { title: "", author: "", year: "", isbn: "" };
function Cover({ book }) {
  const [failed, set] = useState(false);
  return (
    <div className="cover">
      <div aria-hidden="true">{title(book)}</div>
      {!failed && (
        <img
          alt=""
          src={"/covers/" + book.isbn + ".jpg"}
          onError={() => set(true)}
        />
      )}
    </div>
  );
}
function Modal({ close, children }) {
  return (
    <dialog
      ref={(d) => {
        if (d && !d.open) d.showModal();
      }}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section>
        <button className="close" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </section>
    </dialog>
  );
}
function App() {
  const editor = auth.hasRealmRole("editor");
  const bookmarks = "saved:" + auth.subject;

  const [books, setBooks] = useState([]),
    [status, setStatus] = useState("Loading books…"),
    [saved, setSaved] = useState(() =>
      JSON.parse(localStorage.getItem(bookmarks) || "[]"),
    );
  const [only, showSaved] = useState(false),
    [query, search] = useState(""),
    [sort, order] = useState("Featured"),
    [list, setList] = useState(false),
    [page, setPage] = useState(0);
  const [mode, open] = useState(""),
    [book, select] = useState(blank),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  async function load() {
    setStatus("Loading books…");
    try {
      let all = [],
        total;
      do {
        const r = await api("/api/books?limit=100&offset=" + all.length);
        if (!r.ok) throw Error();
        const data = await r.json();
        total = data.total;
        all.push(...data.items);
        if (!data.items.length) break;
      } while (all.length < total);
      setBooks(all);
      setStatus("");
    } catch {
      setStatus("Could not load the catalog.");
    }
  }
  useEffect(() => {
    load();
  }, []);
  function save(id) {
    const next = saved.includes(id)
      ? saved.filter((x) => x !== id)
      : [...saved, id];
    setSaved(next);
    localStorage.setItem(bookmarks, JSON.stringify(next));
  }
  const matching = books
    .filter(
      (b) =>
        (!only || saved.includes(b.isbn)) &&
        [b.title, b.author, b.isbn].some((v) =>
          v.toLowerCase().includes(query.trim().toLowerCase()),
        ),
    )
    .sort(sorts[sort]);
  const last = Math.max(0, Math.ceil(matching.length / 15) - 1),
    current = Math.min(page, last);
  function change(next, b = book) {
    select(b);
    warn("");
    open(next);
  }
  function nav(value) {
    showSaved(value);
    search("");
    setPage(0);
  }
  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.target);
    const method =
      mode === "delete" ? "DELETE" : mode === "add" ? "POST" : "PUT";
    const value =
      method === "DELETE"
        ? book
        : {
            isbn: form.get("isbn"),
            year: Number(form.get("year")),
            title: form.get("title").trim(),
            author: form.get("author").trim(),
          };
    if (
      !value.title ||
      !value.author ||
      [...value.isbn].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) %
        10
    ) {
      warn("Check the title, author and ISBN-13 checksum.");
      return;
    }
    wait(true);
    warn("");
    try {
      const r = await api(
        "/api/books" + (method === "POST" ? "" : "/" + book.isbn),
        {
          method,
          headers: {
            "Content-Type": "application/json",
          },
          body: method === "DELETE" ? undefined : JSON.stringify(value),
        },
      );
      if ([401, 403].includes(r.status)) {
        throw Error("Editor permission required.");
      }
      if (!r.ok)
        throw Error(
          {
            409: "This ISBN is already registered.",
            404: "Book no longer exists.",
            400: "Check the book details.",
          }[r.status] || "Could not save your changes.",
        );

      if (method === "DELETE" && saved.includes(book.isbn)) save(book.isbn);
      if (method === "POST") {
        nav(false);
        search(value.isbn);
      }
      open("");
      await load();
    } catch (err) {
      warn(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <button className="brand" onClick={() => nav(false)}>
            <span>
              <LibraryBig size={25} />
            </span>
            Book Register
          </button>
          <nav>
            {[false, true].map((v) => (
              <button
                key={String(v)}
                onClick={() => nav(v)}
                className={only === v ? "active" : ""}
              >
                {v ? <Bookmark /> : <BookOpen />}
                {v ? "Saved" : "Library"}
              </button>
            ))}
          </nav>
          <button className="account" onClick={() => change("account")}>
            <b>{editor ? "E" : "R"}</b>
            <span>{editor ? "Editor" : "Reader"}</span>
            <ChevronDown size={16} />
          </button>
        </div>
      </header>
      <main className="wrap">
        <div className="heading">
          <h1>
            {only ? "Saved books" : "Library"}{" "}
            <small>
              {matching.length} {matching.length === 1 ? "book" : "books"}
            </small>
          </h1>
          {editor && (
            <button className="primary" onClick={() => change("add", blank)}>
              <Plus />
              Add book
            </button>
          )}
        </div>
        <div className="tools">
          <label className="search">
            <Search />
            <input
              type="search"
              aria-label="Search books"
              placeholder="Search by title, author, or ISBN"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <label className="sort">
            <ArrowUpDown />
            {sort}
            <ChevronDown size={16} />
            <select
              aria-label="Sort books"
              value={sort}
              onChange={(e) => {
                order(e.target.value);
                setPage(0);
              }}
            >
              {Object.keys(sorts).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <div className="views">
            {[false, true].map((v) => (
              <button
                key={String(v)}
                aria-label={v ? "List view" : "Grid view"}
                aria-pressed={list === v}
                onClick={() => setList(v)}
              >
                {v ? <List /> : <LayoutGrid />}
              </button>
            ))}
          </div>
        </div>
        {status || !matching.length ? (
          <div className="empty">
            {status ||
              (query
                ? "No books match your search."
                : "Bookmark a book to save it here.")}
            {status.startsWith("Could") && (
              <button onClick={load}>Retry</button>
            )}
          </div>
        ) : (
          <div className={list ? "rows" : "grid"}>
            {matching.slice(current * 15, current * 15 + 15).map((b) => (
              <article key={b.isbn}>
                <button className="item" onClick={() => change("details", b)}>
                  <div className="panel">
                    <Cover book={b} />
                  </div>
                  <div className="caption">
                    <strong>{title(b)}</strong>
                    <span>{b.author}</span>
                  </div>
                  <time>{b.year}</time>
                </button>
                <button
                  className="mark"
                  aria-label={"Save " + title(b)}
                  aria-pressed={saved.includes(b.isbn)}
                  onClick={() => save(b.isbn)}
                >
                  <Bookmark
                    fill={saved.includes(b.isbn) ? "currentColor" : "none"}
                  />
                </button>
              </article>
            ))}
          </div>
        )}
        {last > 0 && (
          <footer>
            <button
              disabled={!current}
              onClick={() => {
                setPage(current - 1);
                window.scrollTo(0, 0);
              }}
            >
              <ChevronLeft />
              Previous
            </button>
            {current + 1} / {last + 1}
            <button
              disabled={current === last}
              onClick={() => {
                setPage(current + 1);
                window.scrollTo(0, 0);
              }}
            >
              Next
              <ChevronRight />
            </button>
          </footer>
        )}
      </main>
      {mode && (
        <Modal close={() => open("")}>
          {mode === "account" ? (
            <>
              <h2>{auth.tokenParsed.preferred_username}</h2>
              <p>
                {editor
                  ? "Editor · Manage books and browse the catalog"
                  : "Reader · Browse and save books"}
              </p>
              <button
                className="primary"
                style={{ marginBottom: 20 }}
                onClick={() => auth.logout({ redirectUri })}
              >
                Sign out
              </button>
              <a href="/q/swagger-ui/" target="_blank">
                API documentation
              </a>
            </>
          ) : mode === "details" ? (
            <>
              <div className="detail">
                <Cover book={book} />
              </div>
              <h2>{book.title}</h2>
              <p>{book.author}</p>
              <p>
                {book.year} · ISBN {book.isbn}
              </p>
              {editor && (
                <div className="actions">
                  <button onClick={() => change("delete")}>
                    <Trash2 />
                    Delete
                  </button>
                  <button className="primary" onClick={() => change("edit")}>
                    <Pencil />
                    Edit book
                  </button>
                </div>
              )}
            </>
          ) : (
            <form onSubmit={submit}>
              <h2>
                {
                  {
                    add: "Add book",
                    edit: "Edit book",
                    delete: "Delete book?",
                  }[mode]
                }
              </h2>
              {mode === "delete" ? (
                <p>
                  Remove “{book.title}” from the library? This cannot be undone.
                </p>
              ) : (
                Object.entries({
                  title: "Title",
                  author: "Author",
                  isbn: "ISBN-13",
                  year: "Publication year",
                }).map(([field, label]) => (
                  <label key={field}>
                    {label}
                    <input
                      required
                      maxLength={500}
                      defaultValue={book[field]}
                      name={field}
                      readOnly={field === "isbn" && mode === "edit"}
                      pattern={field === "isbn" ? "[0-9]{13}" : undefined}
                      type={field === "year" ? "number" : "text"}
                      min="1"
                      max="9999"
                    />
                  </label>
                ))
              )}
              {error && <p role="alert">{error}</p>}
              <div className="actions">
                <button type="button" onClick={() => open("")}>
                  Cancel
                </button>
                <button disabled={busy} className={"primary " + mode}>
                  {mode === "delete"
                    ? "Delete book"
                    : mode === "edit"
                      ? "Save changes"
                      : "Add book"}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
const root = createRoot(document.getElementById("root"));
root.render(<div className="empty">Connecting to Keycloak…</div>);
auth
  .init({
    onLoad: "login-required",
    checkLoginIframe: false,
    pkceMethod: "S256",
    redirectUri,
  })
  .then((ok) => {
    if (!ok) return;
    if (!auth.hasRealmRole("reader") && !auth.hasRealmRole("editor")) {
      root.render(
        <div className="empty">
          No library access.
          <button onClick={() => auth.logout({ redirectUri })}>Sign out</button>
        </div>,
      );
      return;
    }
    auth.onTokenExpired = () =>
      auth.updateToken(30).catch(() => location.replace(redirectUri));
    root.render(<App />);
  })
  .catch(() =>
    root.render(
      <div className="empty">
        Sign-in unavailable. <a href="/">Try again</a>
      </div>,
    ),
  );
