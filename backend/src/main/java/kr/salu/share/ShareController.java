package kr.salu.share;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import kr.salu.auth.MemberPrincipal;
import kr.salu.auth.StorageContext;
import kr.salu.common.PhotoCheck;
import kr.salu.common.error.ApiException;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

// /api/shared/** 는 SecurityConfig에서 로그인 없이 통과시킴
@RestController
public class ShareController {
    private final ShareService service;
    public ShareController(ShareService service) { this.service = service; }
    private static <T> ResponseEntity<T> ok(T body) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body); }
    private static ResponseEntity<Void> done() { return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build(); }

    @PostMapping(path="/api/consultation-shares", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    ResponseEntity<ShareService.Share> create(@AuthenticationPrincipal MemberPrincipal member, @RequestHeader(StorageContext.HEADER) String context,
            @RequestPart("share") ShareService.CreateInput input, @RequestPart(value="photo", required=false) List<MultipartFile> photos) throws IOException {
        var uploads = new ArrayList<ShareService.Upload>();
        if (photos != null) for (var photo : photos) {
            if (photo.getSize() > PhotoCheck.MAX_BYTES) throw ApiException.tooLarge();
            uploads.add(new ShareService.Upload(photo.getContentType(), photo.getBytes()));
        }
        var created = service.create(member, context, input, uploads);
        return ResponseEntity.status(created.created() ? 201 : 200).cacheControl(CacheControl.noStore()).body(created.share());
    }
    @PostMapping("/api/my/consultation-shares/{id}/sent") ResponseEntity<Void> sent(@AuthenticationPrincipal MemberPrincipal member, @PathVariable String id) { service.markSent(member, id); return done(); }
    @GetMapping("/api/my/consultation-shares") ResponseEntity<List<ShareService.Share>> list(@AuthenticationPrincipal MemberPrincipal member) { return ok(service.sent(member)); }
    @GetMapping("/api/my/consultation-shares/{id}") ResponseEntity<ShareService.Share> get(@AuthenticationPrincipal MemberPrincipal member, @PathVariable String id) { return ok(service.get(member, id)); }
    @PostMapping(path="/api/my/consultation-shares/{id}/read", consumes=MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<Void> read(@AuthenticationPrincipal MemberPrincipal member, @PathVariable String id, @RequestBody ShareService.ReadInput input) { service.read(member, id, input); return done(); }

    @GetMapping("/api/shared/{token}") ResponseEntity<ShareService.Shared> shared(@PathVariable String token) { return ok(service.shared(token)); }
    @GetMapping("/api/shared/{token}/photos/{position}") ResponseEntity<byte[]> photo(@PathVariable String token, @PathVariable int position) {
        var photo = service.photo(token, position);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.parseMediaType(photo.contentType())).header("X-Content-Type-Options","nosniff").body(photo.bytes());
    }
    @PostMapping(path="/api/shared/{token}/replies", consumes=MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<ShareService.Shared> reply(@PathVariable String token, @RequestBody ShareService.ReplyInput input) {
        var replied = service.reply(token, input);
        return ResponseEntity.status(replied.created() ? 201 : 200).cacheControl(CacheControl.noStore()).body(replied.shared());
    }
}
