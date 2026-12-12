import type { SessionMember } from './auth/api';
import { coverImage, loadBitmaps, summaryImage } from './share-card';
import { createShare } from './share-api';
import type { ConsultationShare } from './share-api';
import { loadKakao, uploadKakaoImage } from './kakao-share';
import type { KakaoCard } from './kakao-share';
import { fitPhoto } from './prototype/photo-fit';
import { newId } from './prototype/ids';
import {
  photoOrigin,
  previewSummary,
  requestFromPreview,
  requestItemTitle,
  requestItems,
} from './prototype/request-flow';
import { displayDate } from './prototype/dates';
import type { RequestPreview } from './prototype/types';
import { MAX_CONSULTATION_PHOTOS } from './consultation-api';

// 보내기 창을 열 때 한 번 만들어 두는 것. 카카오톡·공유 창은 누른 직후에만 열려 누르기 전에 모두 준비함
export type PreparedShare = {
  share: ConsultationShare;
  url: string;
  summary: File;
  card: KakaoCard;
  kakao: Awaited<ReturnType<typeof loadKakao>>;
};

export async function prepareShare(
  member: SessionMember,
  preview: RequestPreview,
): Promise<PreparedShare> {
  const photos = preview.photos.slice(0, MAX_CONSULTATION_PHOTOS);
  let blobs: Blob[];
  try {
    blobs = await Promise.all(
      photos.map(async (photo) => fitPhoto(await (await fetch(photo.url)).blob())),
    );
  } catch {
    throw new Error('첨부할 사진을 읽지 못했어요. 화면을 새로고침한 뒤 다시 눌러 주세요.');
  }
  const labels = photos.map((photo) => photoOrigin(photo, preview.cut.cutDate));
  // 디자이너마다 링크를 따로 주어 답이 섞이지 않게 창을 열 때마다 새 키를 씀
  const [share, bitmaps, kakao] = await Promise.all([
    createShare(
      member,
      {
        requestKey: newId(),
        request: requestFromPreview(preview),
        attachment: {
          cutDate: preview.cut.cutDate,
          service: preview.cut.service,
          summary: previewSummary(preview),
          photoLabels: labels,
        },
      },
      blobs,
    ),
    loadBitmaps(blobs),
    loadKakao(),
  ]);
  const url = `${location.origin}${share.link}`;
  const items = requestItems(preview);
  // 카드 아래 글: 무엇을 묻는지 한 줄. 카카오톡이 길면 자르므로 앞의 두 항목만
  const description = items
    .slice(0, 2)
    .map(requestItemTitle)
    .join(', ')
    .concat(items.length > 2 ? ` 외 ${items.length - 2}건` : '');
  const card: KakaoCard = {
    title: `${member.displayName}님의 커트 상담 요청`,
    description: `${displayDate(preview.cut.cutDate)} ${preview.cut.service} · ${description}`,
    imageUrl: `${location.origin}/og.png`,
    imageWidth: 1200,
    imageHeight: 630,
    link: url,
  };
  // 요약 이미지와 카드 이미지 올리기는 서로 기다릴 필요가 없어 함께 진행함
  const [summary, kakaoImage] = await Promise.all([
    summaryImage({
      customerName: member.displayName,
      preview,
      photos: bitmaps,
      photoLabels: labels,
      link: url,
    }),
    kakao
      ? coverImage(preview, bitmaps[0] ?? null)
          .then((cover) => uploadKakaoImage(kakao, cover))
          // 카드 이미지를 못 올려도 SALU 소개 이미지로 보냄
          .catch(() => null)
      : null,
  ]);
  bitmaps.forEach((bitmap) => bitmap?.close());
  return {
    share,
    url,
    summary: new File([summary], 'salu-상담요청.png', { type: 'image/png' }),
    card: kakaoImage ? { ...card, imageUrl: kakaoImage, imageWidth: 800, imageHeight: 800 } : card,
    kakao,
  };
}

// 링크 만료일. 시각은 빼고 날짜만
export const expiryDate = (value: string) => displayDate(value.slice(0, 10));

export async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}

export function saveImage(prepared: PreparedShare) {
  const href = URL.createObjectURL(prepared.summary);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = prepared.summary.name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}

// 카카오 키가 없을 때의 길. 누른 직후 await 전에 navigator.share를 불러야 공유 창이 열림
export async function shareElsewhere(
  prepared: PreparedShare,
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator.share !== 'function') return 'unsupported';
  const text = `${prepared.card.title}\n${prepared.url}`;
  const files = [prepared.summary];
  const withFile = Boolean(navigator.canShare?.({ files, text }));
  try {
    await navigator.share(withFile ? { files, text } : { text, url: prepared.url });
    return 'shared';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    return 'unsupported';
  }
}
