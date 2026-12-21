package register;

import io.quarkus.mongodb.panache.common.MongoEntity;
import org.bson.codecs.pojo.annotations.BsonId;

@MongoEntity(collection = "books")
public class BookEntity {
    @BsonId
    public String isbn;
    public String title;
    public String author;
    public int year;
}
