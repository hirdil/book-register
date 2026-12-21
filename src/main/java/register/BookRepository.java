package register;

import io.quarkus.mongodb.panache.PanacheMongoRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;

import org.bson.Document;
import java.util.regex.Pattern;
import static com.mongodb.client.model.Filters.*;
import static com.mongodb.client.model.Sorts.ascending;

@ApplicationScoped
public class BookRepository implements PanacheMongoRepositoryBase<BookEntity, String> {
    public Books.Page search(String query, int offset, int limit) {
        String literal = Pattern.quote(query.strip());
        var filter = query.isBlank() ? new Document() :
                or(regex("title", literal, "i"), regex("author", literal, "i"), eq("_id", query));
        var items = find(filter, ascending("title", "_id"))
                .range(offset, Math.addExact(offset, limit - 1)).list().stream().map(Books.Book::from).toList();
        return new Books.Page(count(filter), items);
    }

    public boolean replace(BookEntity book) {
        return mongoCollection().replaceOne(eq("_id", book.isbn), book).getMatchedCount() == 1;
    }
}
