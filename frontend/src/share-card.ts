import { AREAS, INTENTS } from './prototype/types';
import type { RequestPreview } from './prototype/types';
import { displayDate } from './prototype/dates';
import { materialSummary } from './prototype/request-flow';

// 카카오톡·사진첩으로 나가는 이미지라 어두운 화면에서도 밝은 화면 색(theme.css :root)으로 그림
const COLOR = {
  page: '#d4e7dc',
  surface: '#ffffff',
  subtle: '#f0f6f3',
  text: '#0f2e30',
  teal: '#0b4f49',
  muted: '#3a5450',
  line: '#b4c8c0',
  soft: '#b6d6c7',
  coral: '#cf3a2c',
};
const FONT = "Pretendard, 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
const font = (size: number, weight = 400) => `${weight} ${size}px ${FONT}`;

export type CardItem = { label: string; chip?: string; text: string };

// 준비 내용을 이미지에 넣을 항목으로. 받은 상담의 요청 카드와 같은 순서·이름
export function cardItems(preview: RequestPreview): CardItem[] {
  return [
    ...preview.requests
      .filter((item) => item.content.trim())
      .map((item) => ({
        label: AREAS[item.area],
        chip: INTENTS[item.intent],
        text: item.content.trim(),
      })),
    ...(preview.homeStyling.trim()
      ? [{ label: '집에서 손질', text: preview.homeStyling.trim() }]
      : []),
    ...(preview.additionalQuestion.trim()
      ? [{ label: '추가 질문', text: preview.additionalQuestion.trim() }]
      : []),
  ];
}

// 한국어는 글자 단위로, 공백이 있으면 단어 단위로 줄을 나눔(keep-all과 비슷하게)
function wrap(context: CanvasRenderingContext2D, text: string, width: number, maxLines: number) {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/(\s+)/)) {
      const next = line + word;
      if (context.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line.trim()) lines.push(line.trimEnd());
      line = word.trimStart();
      // 한 단어가 줄보다 길면 글자로 끊음
      while (context.measureText(line).width > width) {
        let cut = line.length - 1;
        while (cut > 1 && context.measureText(line.slice(0, cut)).width > width) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    lines.push(line.trimEnd());
  }
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last && context.measureText(`${last}…`).width > width) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last}…`;
  return kept;
}

function roundRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  context.beginPath();
  context.roundRect(x, y, w, h, r);
}

// 사진을 정사각·직사각 칸에 꽉 차게 가운데를 잘라 그림
function drawCover(
  context: CanvasRenderingContext2D,
  image: ImageBitmap,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / image.width, h / image.height);
  const sw = w / scale;
  const sh = h / scale;
  context.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
}

function logo(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  context.font = font(size, 800);
  context.fillStyle = color;
  context.textBaseline = 'alphabetic';
  context.fillText('SALU', x, y);
  const width = context.measureText('SALU').width;
  context.fillStyle = COLOR.coral;
  context.beginPath();
  context.arc(x + width + size * 0.22, y - size * 0.1, size * 0.13, 0, Math.PI * 2);
  context.fill();
}

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('image'))), type, 0.9),
  );

export function loadBitmaps(blobs: Blob[]) {
  return Promise.all(blobs.map((blob) => createImageBitmap(blob).catch(() => null)));
}

type SummaryInput = {
  customerName: string;
  preview: RequestPreview;
  photos: (ImageBitmap | null)[];
  photoLabels: string[];
  link?: string;
};

// 보내기 창 미리보기·이미지 저장에 쓰는 세로로 긴 요약. 디자이너가 사진 한 장으로 요청 전체를 읽음
export async function summaryImage({
  customerName,
  preview,
  photos,
  photoLabels,
  link,
}: SummaryInput) {
  const W = 1080;
  const pad = 64;
  const inner = W - pad * 2;
  const items = cardItems(preview);
  const measure = document.createElement('canvas').getContext('2d')!;
  // 높이를 먼저 계산함
  const blocks = items.map((item) => {
    measure.font = font(34);
    return { item, lines: wrap(measure, item.text, inner - 64, 8) };
  });
  measure.font = font(30);
  // 기록이 하나도 없으면 materialSummary의 빈 값 문구가 들어가므로 직접 거름
  const record =
    preview.goodNote?.trim() || preview.progress.length
      ? materialSummary(preview.cut.cutDate, preview.goodNote?.trim(), preview.progress).split('\n')
      : [];
  const recordLines = record.flatMap((line) => wrap(measure, line, inner - 64, 3));
  const shown = photos
    .map((image, index) => ({ image, label: photoLabels[index] ?? '사진' }))
    .filter((photo): photo is { image: ImageBitmap; label: string } => Boolean(photo.image));
  const tile = (inner - 24) / 2;
  const photoRows = Math.ceil(shown.length / 2);

  let H = 300;
  H += blocks.reduce((sum, block) => sum + 112 + block.lines.length * 50 + 20, 0);
  if (recordLines.length) H += 90 + recordLines.length * 46 + 40;
  if (shown.length) H += 90 + photoRows * (tile + 64);
  H += link ? 220 : 120;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  c.fillStyle = COLOR.page;
  c.fillRect(0, 0, W, H);

  // 머리: 로고, 누가 언제 커트했는지
  logo(c, pad, 104, 44, COLOR.teal);
  c.fillStyle = COLOR.text;
  c.font = font(56, 800);
  c.fillText('커트 상담 요청', pad, 196);
  c.fillStyle = COLOR.muted;
  c.font = font(32, 500);
  c.fillText(
    `${customerName}님의 ${displayDate(preview.cut.cutDate)} ${preview.cut.service}`,
    pad,
    250,
  );

  let y = 300;
  for (const { item, lines } of blocks) {
    const h = 92 + lines.length * 50;
    c.fillStyle = COLOR.surface;
    roundRect(c, pad, y, inner, h, 28);
    c.fill();
    c.font = font(34, 800);
    c.fillStyle = COLOR.text;
    c.fillText(item.label, pad + 32, y + 60);
    if (item.chip) {
      const lw = c.measureText(item.label).width;
      c.font = font(28, 700);
      const cw = c.measureText(item.chip).width + 32;
      c.fillStyle = COLOR.soft;
      roundRect(c, pad + 32 + lw + 16, y + 26, cw, 46, 23);
      c.fill();
      c.fillStyle = COLOR.teal;
      c.fillText(item.chip, pad + 32 + lw + 32, y + 59);
    }
    c.font = font(34);
    c.fillStyle = COLOR.text;
    lines.forEach((line, index) => c.fillText(line, pad + 32, y + 120 + index * 50));
    y += h + 20;
  }

  if (recordLines.length) {
    y += 40;
    c.font = font(32, 800);
    c.fillStyle = COLOR.muted;
    c.fillText('지난 커트 기록', pad, y + 20);
    y += 50;
    const h = 40 + recordLines.length * 46;
    c.fillStyle = COLOR.subtle;
    roundRect(c, pad, y, inner, h, 24);
    c.fill();
    c.font = font(30);
    c.fillStyle = COLOR.text;
    recordLines.forEach((line, index) => c.fillText(line, pad + 32, y + 56 + index * 46));
    y += h + 10;
  }

  if (shown.length) {
    y += 40;
    c.font = font(32, 800);
    c.fillStyle = COLOR.muted;
    c.fillText(`사진 ${shown.length}장`, pad, y + 20);
    y += 50;
    shown.forEach((photo, index) => {
      const x = pad + (index % 2) * (tile + 24);
      const top = y + Math.floor(index / 2) * (tile + 64);
      c.save();
      roundRect(c, x, top, tile, tile, 24);
      c.clip();
      drawCover(c, photo.image, x, top, tile, tile);
      c.restore();
      c.font = font(28, 600);
      c.fillStyle = COLOR.muted;
      c.fillText(photo.label, x + 4, top + tile + 42);
    });
    y += photoRows * (tile + 64);
  }

  // 아래: 답할 곳. 링크가 있으면 주소를 크게
  y += 40;
  c.strokeStyle = COLOR.line;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(pad, y);
  c.lineTo(W - pad, y);
  c.stroke();
  if (link) {
    c.font = font(30, 600);
    c.fillStyle = COLOR.muted;
    c.fillText('로그인 없이 이 주소에서 답하기', pad, y + 64);
    c.font = font(32, 700);
    c.fillStyle = COLOR.teal;
    c.fillText(link.replace(/^https?:\/\//, ''), pad, y + 118);
  } else {
    c.font = font(30, 600);
    c.fillStyle = COLOR.muted;
    c.fillText('SALU 커트 상담 요청', pad, y + 64);
  }
  return toBlob(canvas, 'image/png');
}

// 카카오톡 카드 위쪽 이미지(정사각). 사진이 있으면 첫 사진 위에 부위를, 없으면 첫 요청 글을 크게 보여 줌
export async function coverImage(preview: RequestPreview, photo: ImageBitmap | null) {
  const S = 800;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const c = canvas.getContext('2d')!;
  const items = cardItems(preview);
  if (photo) {
    drawCover(c, photo, 0, 0, S, S);
    const shade = c.createLinearGradient(0, S * 0.45, 0, S);
    shade.addColorStop(0, 'rgba(15,46,48,0)');
    shade.addColorStop(1, 'rgba(15,46,48,0.82)');
    c.fillStyle = shade;
    c.fillRect(0, 0, S, S);
  } else {
    c.fillStyle = COLOR.teal;
    c.fillRect(0, 0, S, S);
    const first = items[0];
    if (first) {
      c.font = font(54, 700);
      c.fillStyle = '#ffffff';
      wrap(c, first.text, S - 128, 5).forEach((line, index) =>
        c.fillText(line, 64, 200 + index * 76),
      );
    }
  }
  // 아래쪽: 부위 칩을 한 줄로
  let x = 48;
  c.font = font(34, 700);
  for (const item of items.slice(0, 4)) {
    const text = item.chip ? `${item.label} ${item.chip}` : item.label;
    const w = c.measureText(text).width + 40;
    if (x + w > S - 48) break;
    c.fillStyle = 'rgba(255,255,255,0.92)';
    roundRect(c, x, S - 128, w, 64, 32);
    c.fill();
    c.fillStyle = COLOR.teal;
    c.fillText(text, x + 20, S - 84);
    x += w + 12;
  }
  logo(c, 52, 96, 40, '#ffffff');
  return toBlob(canvas, 'image/jpeg');
}
