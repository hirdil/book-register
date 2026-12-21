package register;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import org.junit.jupiter.api.Test;
import io.quarkus.test.InjectMock;
import java.util.List;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.any;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.*;

@QuarkusTest
class BooksTest {
    @InjectMock BookRepository repository;

    private static final String API = "/api/books";
    private static final String ITEM = API + "/9780000000002";
    private static final String BOOK = """
            {"isbn":"9780000000002","title":"A [Test] Book","author":"A. Writer","year":2024}
            """;

    @Test
    void anonymousRequestsAreRejected() {
        given().get(API).then().statusCode(401);
    }

    @Test
    @TestSecurity(user="guest", roles="reader")
    void readerCannotWrite() {
        given().contentType("application/json").body(BOOK).post(API).then().statusCode(403);
        given().contentType("application/json").body(BOOK).put(ITEM).then().statusCode(403);
        given().delete(ITEM).then().statusCode(403);
    }

    @Test
    @TestSecurity(user="staff", roles="editor")
    void invalidRequestsAreRejected() {
        given().queryParam("limit", 101).get(API).then().statusCode(400);
        given().contentType("application/json").body(BOOK.replace("A. Writer", " "))
                .post(API).then().statusCode(400);
        given().contentType("application/json").body(BOOK.replace("0002", "0003"))
                .post(API).then().statusCode(400);
        given().contentType("application/json").body(BOOK).put(API + "/other").then().statusCode(400);
    }

    @Test
    @TestSecurity(user="staff", roles="editor")
    void createsBook() {
        given().contentType("application/json").body(BOOK).post(API).then().statusCode(201)
                .header("Location", endsWith(ITEM));
        verify(repository).persist(any(BookEntity.class));
    }

    @Test
    @TestSecurity(user="guest", roles="reader")
    void listsAndReadsBooks() {
        var book = new Books.Book("9780000000002", "A [Test] Book", "A. Writer", 2024);
        when(repository.search("[test]", 0, 25)).thenReturn(new Books.Page(1, List.of(book)));
        when(repository.findById(book.isbn())).thenReturn(book.entity());
        given().queryParam("q", "[test]").get(API).then().statusCode(200)
                .body("total", equalTo(1), "items[0].isbn", equalTo(book.isbn()));
        given().get(ITEM).then().statusCode(200).body("year", equalTo(2024));
        given().get(API + "/unknown").then().statusCode(404);
    }

    @Test
    @TestSecurity(user="staff", roles="editor")
    void updatesAndDeletesExistingBooksOnly() {
        when(repository.replace(any(BookEntity.class))).thenReturn(true, false);
        when(repository.deleteById("9780000000002")).thenReturn(true, false);
        given().contentType("application/json").body(BOOK).put(ITEM).then().statusCode(200);
        given().contentType("application/json").body(BOOK).put(ITEM).then().statusCode(404);
        given().delete(ITEM).then().statusCode(204);
        given().delete(ITEM).then().statusCode(404);
    }
}
