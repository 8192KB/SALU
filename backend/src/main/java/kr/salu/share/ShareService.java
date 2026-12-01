package kr.salu.share;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import kr.salu.auth.MemberPrincipal;
import kr.salu.auth.StorageContext;
import kr.salu.backup.BackupCrypto;
import kr.salu.common.Inputs;
import kr.salu.common.PhotoCheck;
import kr.salu.common.error.ApiException;
import kr.salu.notification.NotificationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

// 카카오톡으로 보낸 상담 요청. 링크를 가진 디자이너가 로그인 없이 보고 답함(docs/share-api.md)
@Service
public class ShareService {
    public static final int MAX_PHOTOS = 6;
    public static final int MAX_REPLIES = 20;
    static final Duration LIFETIME = Duration.ofDays(30);
    public record AttachmentInput(String cutDate, String service, String summary, List<String> photoLabels) {}
    public record CreateInput(String requestKey, String request, AttachmentInput attachment) {}
    public record ReplyInput(String clientKey, String designerName, String content) {}
    public record ReadInput(Long replyId) {}
    public record Upload(String contentType, byte[] bytes) {}
    public record PhotoView(String url, String label) {}
    public record Attachment(String cutDate, String service, String summary, List<PhotoView> photos) {}
    public record Reply(long id, String designerName, String content, String createdAt) {}
    public record CustomerView(String displayName) {}
    public record Share(String id, String link, Attachment attachment, String request, String createdAt, String sentAt, String expiresAt, List<Reply> replies, int unreadCount) {}
    public record Shared(CustomerView customer, Attachment attachment, String request, String createdAt, String expiresAt, List<Reply> replies) {}
    public record Created(boolean created, Share share) {}
    public record Replied(boolean created, Shared shared) {}
    public record PhotoFile(String contentType, byte[] bytes) {}

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final SecureRandom RANDOM = new SecureRandom();
    private final ShareMapper mapper; private final BackupCrypto crypto; private final ObjectMapper json; private final NotificationService notifications;
    public ShareService(ShareMapper mapper, BackupCrypto crypto, ObjectMapper json, NotificationService notifications) {
        this.mapper=mapper; this.crypto=crypto; this.json=json; this.notifications=notifications;
    }
    private static String aad(String id, int position) { return "salu:v1:share:" + id + ":photo:" + position; }
    // 24바이트 무작위 값을 base64url로 바꾼 32자. 링크를 아는 사람만 열 수 있음
    private static String token() {
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    @Transactional(rollbackFor=Exception.class)
    public Created create(MemberPrincipal principal, String context, CreateInput input, List<Upload> uploads) {
        StorageContext.check(principal, context);
        if (input == null || input.attachment() == null || !Inputs.uuid(input.requestKey())) throw ApiException.invalidRequest();
        String request = Inputs.text(input.request(), 2000), service = Inputs.text(input.attachment().service(), 60), summary = Inputs.text(input.attachment().summary(), 2000);
        LocalDate cutDate;
        try { cutDate = LocalDate.parse(input.attachment().cutDate()); } catch (RuntimeException e) { throw ApiException.invalidRequest(); }
        if (cutDate.isAfter(LocalDate.now(SEOUL))) throw ApiException.invalidRequest();
        List<Upload> photos = uploads == null ? List.of() : uploads;
        if (photos.size() > MAX_PHOTOS) throw ApiException.invalidRequest();
        List<String> labels = labels(input.attachment().photoLabels(), photos.size());
        for (var photo : photos) {
            if (photo.bytes().length > PhotoCheck.MAX_BYTES) throw ApiException.tooLarge();
            if (!PhotoCheck.readable(photo.contentType(), photo.bytes())) throw ApiException.unsupportedMedia();
        }
        // 같은 회원의 만들기를 차례로 처리해 같은 requestKey가 두 건으로 저장되지 않게 함
        String customerName = mapper.lockMember(principal.id());
        if (customerName == null) throw ApiException.notFound();
        byte[] hash = hash(cutDate, service, summary, request, photos, labels);
        var existing = mapper.byRequestKey(principal.id(), input.requestKey());
        if (existing != null) {
            if (!MessageDigest.isEqual(existing.contentHash(), hash)) throw ApiException.conflict();
            return new Created(false, view(existing));
        }
        String id = UUID.randomUUID().toString();
        if (mapper.insert(id, token(), principal.id(), input.requestKey(), hash, customerName, cutDate, service, summary, request, Instant.now().plus(LIFETIME)) != 1) throw ApiException.conflict();
        for (int i = 0; i < photos.size(); i++) {
            var photo = photos.get(i);
            if (mapper.insertPhoto(id, i, labels.get(i), photo.contentType(), photo.bytes().length, crypto.encrypt(photo.bytes(), aad(id, i))) != 1) throw ApiException.conflict();
        }
        return new Created(true, view(mapper.get(id)));
    }

    @Transactional
    public void markSent(MemberPrincipal principal, String id) {
        owned(principal, id);
        if (mapper.markSent(id) != 1) throw ApiException.conflict();
    }
    @Transactional(readOnly=true) public List<Share> sent(MemberPrincipal principal) { return mapper.sent(principal.id()).stream().map(this::view).toList(); }
    @Transactional(readOnly=true) public Share get(MemberPrincipal principal, String id) { return view(owned(principal, id)); }
    @Transactional
    public void read(MemberPrincipal principal, String id, ReadInput input) {
        if (input == null || input.replyId() == null) throw ApiException.invalidRequest();
        owned(principal, id);
        if (mapper.replyIn(id, input.replyId()) != 1) throw ApiException.invalidRequest();
        if (mapper.read(id, input.replyId()) != 1) throw ApiException.conflict();
    }

    @Transactional(readOnly=true) public Shared shared(String token) { return sharedView(open(token)); }
    @Transactional(readOnly=true)
    public PhotoFile photo(String token, int position) {
        var row = open(token);
        if (position < 0 || position >= MAX_PHOTOS) throw ApiException.notFound();
        var photo = mapper.photo(row.id(), position);
        if (photo == null) throw ApiException.notFound();
        return new PhotoFile(photo.contentType(), crypto.decrypt(photo.keyId(), photo.nonce(), photo.ciphertext(), aad(row.id(), position)));
    }

    @Transactional(rollbackFor=Exception.class)
    public Replied reply(String token, ReplyInput input) {
        if (input == null || !Inputs.uuid(input.clientKey())) throw ApiException.invalidRequest();
        String content = Inputs.text(input.content(), 2000);
        String name = Inputs.optionalText(input.designerName(), 30);
        if (name != null && name.chars().anyMatch(Character::isISOControl)) throw ApiException.invalidRequest();
        var found = open(token);
        if (mapper.lock(found.id()) == null) throw ApiException.notFound();
        var row = open(token);
        // 응답을 못 받아 다시 보낸 같은 답은 처음 저장한 것을 그대로 둠
        var existing = mapper.replyByKey(row.id(), input.clientKey());
        if (existing != null) {
            if (!existing.content().equals(content) || !java.util.Objects.equals(existing.designerName(), name)) throw ApiException.conflict();
            return new Replied(false, sharedView(row));
        }
        if (mapper.replyCount(row.id()) >= MAX_REPLIES) throw ApiException.conflict();
        if (mapper.insertReply(row.id(), input.clientKey(), name, content) != 1) throw ApiException.conflict();
        notifications.create(row.customerId(), NotificationService.SHARE_REPLIED, row.id(), name);
        return new Replied(true, sharedView(mapper.get(row.id())));
    }

    // 지난 링크·없는 링크·탈퇴하거나 정지된 회원의 링크는 모두 없는 것으로 봄
    private ShareMapper.Row open(String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{32}")) throw ApiException.notFound();
        var row = mapper.byToken(token);
        if (row == null || !row.customerActive() || !row.expiresAt().isAfter(Instant.now())) throw ApiException.notFound();
        return row;
    }
    // 남의 공유는 있는지도 알리지 않음
    private ShareMapper.Row owned(MemberPrincipal principal, String id) {
        if (!Inputs.uuid(id)) throw ApiException.notFound();
        var row = mapper.get(id);
        if (row == null || row.customerId() != principal.id()) throw ApiException.notFound();
        return row;
    }

    // 사진 이름은 없으면 모두 '사진'. 있으면 사진 수와 같아야 하고 줄바꿈을 넣을 수 없음(목록 조회에서 줄바꿈으로 나눔)
    private static List<String> labels(List<String> input, int count) {
        if (input == null) return Collections.nCopies(count, "사진");
        if (input.size() != count) throw ApiException.invalidRequest();
        var labels = new ArrayList<String>(count);
        for (String value : input) {
            String label = Inputs.text(value, 30);
            if (label.chars().anyMatch(Character::isISOControl)) throw ApiException.invalidRequest();
            labels.add(label);
        }
        return labels;
    }
    private byte[] hash(LocalDate cutDate, String service, String summary, String request, List<Upload> photos, List<String> labels) {
        try {
            var digest = MessageDigest.getInstance("SHA-256");
            digest.update(json.writeValueAsBytes(List.of(cutDate.toString(), service, summary, request, photos.stream().map(Upload::contentType).toList(), labels)));
            for (var photo : photos) digest.update(photo.bytes());
            return digest.digest();
        } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(); }
    }

    private static Attachment attachment(ShareMapper.Row row) {
        var photos = new ArrayList<PhotoView>();
        if (row.photoLabels() != null && !row.photoLabels().isEmpty()) {
            String[] labels = row.photoLabels().split("\n", -1);
            for (int i = 0; i < labels.length; i++) photos.add(new PhotoView("/api/shared/" + row.token() + "/photos/" + i, labels[i]));
        }
        return new Attachment(row.cutDate().toString(), row.service(), row.summary(), photos);
    }
    private List<Reply> replies(ShareMapper.Row row) {
        return mapper.replies(row.id()).stream().map(r -> new Reply(r.id(), r.designerName(), r.content(), Inputs.time(r.createdAt()))).toList();
    }
    private Share view(ShareMapper.Row row) {
        return new Share(row.id(), "/s/" + row.token(), attachment(row), row.requestText(), Inputs.time(row.createdAt()), Inputs.time(row.sentAt()), Inputs.time(row.expiresAt()), replies(row), row.unreadCount());
    }
    private Shared sharedView(ShareMapper.Row row) {
        return new Shared(new CustomerView(row.customerName()), attachment(row), row.requestText(), Inputs.time(row.createdAt()), Inputs.time(row.expiresAt()), replies(row));
    }
}
