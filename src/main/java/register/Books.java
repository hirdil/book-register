package register;

import com.mongodb.MongoWriteException;
import com.mongodb.ErrorCategory;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoCollection;
import jakarta.annotation.security.RolesAllowed;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.Response;
import org.bson.Document;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

import static com.mongodb.client.model.Filters.*;
import static com.mongodb.client.model.Sorts.ascending;
import static jakarta.ws.rs.core.MediaType.APPLICATION_JSON;

@Path("/api/books")
@Produces(APPLICATION_JSON)
@Consumes(APPLICATION_JSON)
@RolesAllowed({"reader", "editor"})
public class Books {
    private final MongoCollection<Document> books;

    public Books(MongoClient client) {
        books = client.getDatabase("register").getCollection("books");
    }

    public record Book(@NotBlank @jakarta.validation.constraints.Pattern(regexp="[0-9]{13}") String isbn,
                       @NotBlank @Size(max=500) String title,
                       @NotBlank @Size(max=500) String author,
                       @Min(1) @Max(9999) int year) {
        Document document() {
            int sum = 0;
            for (int i = 0; i < 13; i++) {
                sum += (isbn.charAt(i) - '0') * (i % 2 == 0 ? 1 : 3);
            }
            if (sum % 10 != 0) throw new BadRequestException("Invalid ISBN checksum");
            return new Document("_id", isbn).append("title", title)
                    .append("author", author).append("year", year);
        }

        static Book from(Document doc) {
            if (doc == null) throw new NotFoundException();
            return new Book(doc.getString("_id"), doc.getString("title"),
                    doc.getString("author"), ((Number) doc.get("year")).intValue());
        }
    }

    public record Page(long total, List<Book> items) {}

    @GET
    public Page list(@QueryParam("q") @DefaultValue("") @Size(max=100) String query,
                     @QueryParam("offset") @DefaultValue("0") @Min(0) int offset,
                     @QueryParam("limit") @DefaultValue("25") @Min(1) @Max(100) int limit) {
        String literal = Pattern.quote(query.strip());
        var filter = query.isBlank() ? new Document() :
                or(regex("title", literal, "i"), regex("author", literal, "i"), eq("_id", query));
        var items = books.find(filter).sort(ascending("title", "_id"))
                .skip(offset).limit(limit).map(Book::from).into(new ArrayList<Book>());
        return new Page(books.countDocuments(filter), items);
    }

    @GET @Path("/{isbn}")
    public Book get(@PathParam("isbn") String isbn) {
        return Book.from(books.find(eq("_id", isbn)).first());
    }

    @POST @RolesAllowed("editor")
    public Response create(@Valid @NotNull Book book) {
        try {
            books.insertOne(book.document());
        } catch (MongoWriteException ex) {
            if (ex.getError().getCategory() == ErrorCategory.DUPLICATE_KEY)
                return Response.status(409).build();
            throw ex;
        }
        return Response.created(URI.create("/api/books/" + book.isbn())).entity(book).build();
    }

    @PUT @Path("/{isbn}") @RolesAllowed("editor")
    public Book update(@PathParam("isbn") String isbn, @Valid @NotNull Book book) {
        if (!isbn.equals(book.isbn())) throw new BadRequestException("ISBN must match the path");
        if (books.replaceOne(eq("_id", isbn), book.document()).getMatchedCount() == 0)
            throw new NotFoundException();
        return book;
    }

    @DELETE @Path("/{isbn}") @RolesAllowed("editor")
    public void delete(@PathParam("isbn") String isbn) {
        if (books.deleteOne(eq("_id", isbn)).getDeletedCount() == 0)
            throw new NotFoundException();
    }
}
