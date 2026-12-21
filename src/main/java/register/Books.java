package register;

import com.mongodb.MongoWriteException;
import com.mongodb.ErrorCategory;
import jakarta.annotation.security.RolesAllowed;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.Response;
import java.net.URI;
import java.util.List;

import static jakarta.ws.rs.core.MediaType.APPLICATION_JSON;

@Path("/api/books")
@Produces(APPLICATION_JSON)
@Consumes(APPLICATION_JSON)
@RolesAllowed({"reader", "editor"})
public class Books {
    private final BookRepository books;

    public Books(BookRepository books) {
        this.books = books;
    }

    public record Book(@NotBlank @jakarta.validation.constraints.Pattern(regexp="[0-9]{13}") String isbn,
                       @NotBlank @Size(max=500) String title,
                       @NotBlank @Size(max=500) String author,
                       @Min(1) @Max(9999) int year) {
        BookEntity entity() {
            int sum = 0;
            for (int i = 0; i < 13; i++) {
                sum += (isbn.charAt(i) - '0') * (i % 2 == 0 ? 1 : 3);
            }
            if (sum % 10 != 0) throw new BadRequestException("Invalid ISBN checksum");
            var entity = new BookEntity();
            entity.isbn = isbn;
            entity.title = title;
            entity.author = author;
            entity.year = year;
            return entity;
        }

        static Book from(BookEntity entity) {
            if (entity == null) throw new NotFoundException();
            return new Book(entity.isbn, entity.title, entity.author, entity.year);
        }
    }

    public record Page(long total, List<Book> items) {}

    @GET
    public Page list(@QueryParam("q") @DefaultValue("") @Size(max=100) String query,
                     @QueryParam("offset") @DefaultValue("0") @Min(0) @Max(2147483547) int offset,
                     @QueryParam("limit") @DefaultValue("25") @Min(1) @Max(100) int limit) {
        return books.search(query, offset, limit);
    }

    @GET @Path("/{isbn}")
    public Book get(@PathParam("isbn") String isbn) {
        return Book.from(books.findById(isbn));
    }

    @POST @RolesAllowed("editor")
    public Response create(@Valid @NotNull Book book) {
        try {
            books.persist(book.entity());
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
        if (!books.replace(book.entity()))
            throw new NotFoundException();
        return book;
    }

    @DELETE @Path("/{isbn}") @RolesAllowed("editor")
    public void delete(@PathParam("isbn") String isbn) {
        if (!books.deleteById(isbn))
            throw new NotFoundException();
    }
}
