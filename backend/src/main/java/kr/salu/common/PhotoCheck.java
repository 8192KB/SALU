package kr.salu.common;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import javax.imageio.ImageIO;
import kr.salu.common.error.ApiException;

// 계정 백업과 상담 첨부가 같은 기준으로 사진을 받도록 형식 서명·디코딩·화소 수를 함께 확인함
public final class PhotoCheck {
    public static final int MAX_BYTES = 5 * 1024 * 1024;
    public static final Set<String> TYPES = Set.of("image/jpeg", "image/png", "image/webp");
    private PhotoCheck() {}

    public static boolean readable(String type, byte[] bytes) {
        if (type == null || !TYPES.contains(type) || bytes.length == 0 || !signature(type, bytes)) return false;
        try (var input = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            var readers = ImageIO.getImageReaders(input); if (!readers.hasNext()) return false;
            var reader = readers.next();
            try {
                reader.setInput(input, true, true);
                return reader.getWidth(0) * (long) reader.getHeight(0) <= 40000000 && reader.read(0) != null;
            } finally { reader.dispose(); }
        } catch (java.io.IOException | IllegalArgumentException e) { return false; }
    }

    // 받은 첨부 사진 한 장을 확인함. 너무 크면 413, 읽을 수 없는 형식이면 415
    public static void require(String type, byte[] bytes) {
        if (bytes.length > MAX_BYTES) throw ApiException.tooLarge();
        if (!readable(type, bytes)) throw ApiException.unsupportedMedia();
    }

    // 사진 이름은 없으면 모두 '사진'. 있으면 사진 수와 같아야 하고 줄바꿈을 넣을 수 없음(목록 조회에서 줄바꿈으로 나눔)
    public static List<String> labels(List<String> input, int count) {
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

    private static boolean signature(String type, byte[] b) {
        if (b.length < 12) return false;
        return switch (type) {
            case "image/jpeg" -> (b[0] & 255) == 255 && (b[1] & 255) == 216 && (b[2] & 255) == 255;
            case "image/png" -> Arrays.equals(Arrays.copyOf(b, 8), new byte[]{(byte) 137, 80, 78, 71, 13, 10, 26, 10});
            default -> new String(b, 0, 4, StandardCharsets.US_ASCII).equals("RIFF") && new String(b, 8, 4, StandardCharsets.US_ASCII).equals("WEBP");
        };
    }
}
