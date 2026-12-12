package kr.salu.share;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import kr.salu.backup.BackupCrypto;
import org.apache.ibatis.annotations.*;

@Mapper
public interface ShareMapper {
    // 열 순서가 Row 생성자 순서와 같아야 함. 안 읽은 수는 고객 읽음 위치 뒤의 답
    record Row(String id, String token, long customerId, byte[] contentHash, String customerName, LocalDate cutDate, String service, String summary,
        String requestText, Instant createdAt, Instant sentAt, Instant expiresAt, String photoLabels, int unreadCount, boolean customerActive) {}
    record Photo(String contentType, String keyId, byte[] nonce, byte[] ciphertext) {}
    record Reply(String shareId, long id, String clientKey, String designerName, String content, Instant createdAt) {}
    String ROW = "SELECT s.id,s.token,s.customer_id,s.content_hash,s.customer_name,s.cut_date,s.service,s.summary,s.request_text,s.created_at,s.sent_at,s.expires_at,"
        + "(SELECT GROUP_CONCAT(f.label ORDER BY f.position SEPARATOR '\\n') FROM consultation_share_photos f WHERE f.share_id=s.id) AS photo_labels,"
        + "(SELECT COUNT(*) FROM consultation_share_replies r WHERE r.share_id=s.id AND r.id>COALESCE(s.customer_read_reply_id,0)) AS unread_count,"
        + "m.status='ACTIVE' AS customer_active "
        + "FROM consultation_shares s JOIN members m ON m.id=s.customer_id ";
    String REPLY = "SELECT share_id,id,client_key,designer_name,content,created_at FROM consultation_share_replies ";

    @Select("SELECT display_name FROM members WHERE id=#{member} AND status='ACTIVE' FOR UPDATE") String lockMember(long member);
    @Select(ROW + "WHERE s.customer_id=#{customer} AND s.request_key=#{key}") Row byRequestKey(long customer, String key);
    @Select(ROW + "WHERE s.id=#{id}") Row get(String id);
    @Select(ROW + "WHERE s.token=#{token}") Row byToken(String token);
    @Select(ROW + "WHERE s.customer_id=#{customer} AND s.sent_at IS NOT NULL ORDER BY COALESCE((SELECT MAX(r.created_at) FROM consultation_share_replies r WHERE r.share_id=s.id),s.sent_at) DESC,s.id LIMIT 100") List<Row> sent(long customer);
    @Insert("INSERT INTO consultation_shares(id,token,customer_id,request_key,content_hash,customer_name,cut_date,service,summary,request_text,expires_at) "
        + "VALUES(#{id},#{token},#{customer},#{key},#{hash},#{customerName},#{cutDate},#{service},#{summary},#{request},#{expiresAt})")
    int insert(String id, String token, long customer, String key, byte[] hash, String customerName, LocalDate cutDate, String service, String summary, String request, Instant expiresAt);
    @Insert("INSERT INTO consultation_share_photos(share_id,position,label,content_type,byte_size,key_id,nonce,ciphertext) VALUES(#{id},#{position},#{label},#{type},#{size},#{data.keyId},#{data.nonce},#{data.ciphertext})")
    int insertPhoto(String id, int position, String label, String type, int size, BackupCrypto.Encrypted data);
    @Select("SELECT content_type,key_id,nonce,ciphertext FROM consultation_share_photos WHERE share_id=#{id} AND position=#{position}") Photo photo(String id, int position);
    // 이미 보냈다고 표시했으면 처음 시각을 그대로 둠
    @Update("UPDATE consultation_shares SET sent_at=COALESCE(sent_at,CURRENT_TIMESTAMP(6)) WHERE id=#{id}") int markSent(String id);
    // 같은 링크의 답하기를 차례로 처리해 답 개수 제한과 같은 clientKey가 어긋나지 않게 함
    @Select("SELECT id FROM consultation_shares WHERE token=#{token} FOR UPDATE") String lockByToken(String token);
    @Select(REPLY + "WHERE share_id=#{id} ORDER BY id LIMIT 20") List<Reply> replies(String id);
    // 목록의 여러 공유 답을 한 번에 읽음. 공유마다 답은 20개까지라 따로 자르지 않음
    @Select("<script>" + REPLY + "WHERE share_id IN <foreach item='id' collection='ids' open='(' separator=',' close=')'>#{id}</foreach> ORDER BY share_id,id</script>")
    List<Reply> repliesOf(List<String> ids);
    @Select(REPLY + "WHERE share_id=#{id} AND client_key=#{key}") Reply replyByKey(String id, String key);
    @Select("SELECT COUNT(*) FROM consultation_share_replies WHERE share_id=#{id}") int replyCount(String id);
    @Insert("INSERT INTO consultation_share_replies(share_id,client_key,designer_name,content) VALUES(#{id},#{key},#{name},#{content})") int insertReply(String id, String key, String name, String content);
    @Select("SELECT LAST_INSERT_ID()") long lastId();
    @Select("SELECT COUNT(*) FROM consultation_share_replies WHERE id=#{reply} AND share_id=#{id}") int replyIn(String id, long reply);
    @Update("UPDATE consultation_shares SET customer_read_reply_id=GREATEST(COALESCE(customer_read_reply_id,0),#{reply}) WHERE id=#{id}") int read(String id, long reply);
}
