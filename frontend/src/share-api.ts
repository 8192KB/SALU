import { ApiFailure, directoryRequest, memberRequest } from './auth/api';
import type { SessionMember } from './auth/api';

// 카카오톡 공유 API 계약(docs/share-api.md)의 응답 모양
export type ShareReply = {
  id: number;
  designerName: string | null;
  content: string;
  createdAt: string;
};
export type ShareAttachment = {
  cutDate: string;
  service: string;
  summary: string;
  photos: { url: string; label: string }[];
};
export type ConsultationShare = {
  id: string;
  link: string;
  attachment: ShareAttachment;
  request: string;
  createdAt: string;
  sentAt: string | null;
  expiresAt: string;
  replies: ShareReply[];
  unreadCount: number;
};
// 링크를 연 디자이너가 받는 모양. 고객 계정 정보는 표시 이름만
export type SharedRequest = {
  customer: { displayName: string };
  attachment: ShareAttachment;
  request: string;
  createdAt: string;
  expiresAt: string;
  replies: ShareReply[];
};
export type ShareInput = {
  requestKey: string;
  request: string;
  attachment: { cutDate: string; service: string; summary: string; photoLabels: string[] };
};

const createMessages: Record<string, string> = {
  AUTHENTICATION_REQUIRED: '카카오톡으로 보내려면 로그인이 필요해요.',
  INVALID_REQUEST: '준비 내용을 다시 확인해 주세요. 원하는 점이 비어 있으면 보낼 수 없어요.',
  STORAGE_CONTEXT_CHANGED: '로그인 계정이 바뀌었어요. 화면을 새로고침해 주세요.',
  UPLOAD_TOO_LARGE: '사진이 너무 커요. 준비 고치기에서 사진을 몇 장 빼고 다시 눌러 주세요.',
  UNSUPPORTED_MEDIA_TYPE: '보낼 수 없는 형식의 사진이 있어요. 준비 고치기에서 그 사진을 빼 주세요.',
};
const readMessages: Record<string, string> = {
  AUTHENTICATION_REQUIRED: '로그인이 필요해요.',
  RESOURCE_NOT_FOUND: '카카오톡으로 보낸 상담을 찾을 수 없어요.',
  STORAGE_CONTEXT_CHANGED: '로그인 계정이 바뀌었어요. 화면을 새로고침해 주세요.',
};
const sharedMessages: Record<string, string> = {
  RESOURCE_NOT_FOUND: '링크가 만료됐거나 없는 주소예요.',
};
const replyMessages: Record<string, string> = {
  ...sharedMessages,
  INVALID_REQUEST: '답은 2,000자, 이름은 30자 이내로 적어 주세요.',
  RESOURCE_CONFLICT:
    '이 링크에 남길 수 있는 답 20개를 채웠어요. 카카오톡으로 이어서 이야기해 주세요.',
};
function translate(error: unknown, table: Record<string, string>): never {
  if (error instanceof ApiFailure) {
    const message =
      table[error.code] ?? (error.status >= 500 ? '잠시 후 다시 시도해 주세요.' : error.message);
    throw new ApiFailure(error.status, error.code, message);
  }
  throw error;
}

const isReply = (value: unknown): value is ShareReply => {
  const item = value as Record<string, unknown> | null;
  return Boolean(
    item &&
    Number.isSafeInteger(item.id) &&
    (item.designerName === null || typeof item.designerName === 'string') &&
    typeof item.content === 'string' &&
    typeof item.createdAt === 'string',
  );
};
const isAttachment = (value: unknown): value is ShareAttachment => {
  const item = value as Record<string, unknown> | null;
  return Boolean(
    item &&
    typeof item.cutDate === 'string' &&
    typeof item.service === 'string' &&
    typeof item.summary === 'string' &&
    Array.isArray(item.photos),
  );
};
const isShared = (value: unknown): value is SharedRequest => {
  const item = value as Record<string, unknown> | null;
  return Boolean(
    item &&
    isAttachment(item.attachment) &&
    typeof item.request === 'string' &&
    typeof item.expiresAt === 'string' &&
    Array.isArray(item.replies) &&
    item.replies.every(isReply),
  );
};
const isShare = (value: unknown): value is ConsultationShare => {
  const item = value as Record<string, unknown> | null;
  return Boolean(
    item &&
    typeof item.id === 'string' &&
    typeof item.link === 'string' &&
    isAttachment(item.attachment) &&
    typeof item.request === 'string' &&
    Array.isArray(item.replies) &&
    item.replies.every(isReply) &&
    typeof item.unreadCount === 'number',
  );
};
async function read<T>(response: Response, check: (value: unknown) => value is T): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (!check(body))
    throw new ApiFailure(0, 'INVALID_RESPONSE', '응답을 읽지 못했어요. 다시 시도해 주세요.');
  return body;
}

export async function createShare(member: SessionMember, input: ShareInput, photos: Blob[]) {
  const form = new FormData();
  form.append('share', new Blob([JSON.stringify(input)], { type: 'application/json' }));
  photos.forEach((photo, index) => form.append('photo', photo, `photo-${index + 1}`));
  try {
    const response = await memberRequest(
      '/api/consultation-shares',
      member,
      { method: 'POST', body: form },
      60000,
    );
    return await read(response, isShare);
  } catch (error) {
    translate(error, createMessages);
  }
}
export async function markShareSent(member: SessionMember, id: string) {
  try {
    await memberRequest(`/api/my/consultation-shares/${encodeURIComponent(id)}/sent`, member, {
      method: 'POST',
    });
  } catch (error) {
    translate(error, readMessages);
  }
}
export async function listShares(member: SessionMember) {
  try {
    const response = await memberRequest('/api/my/consultation-shares', member);
    const body: unknown = await response.json().catch(() => null);
    if (!Array.isArray(body) || !body.every(isShare))
      throw new ApiFailure(0, 'INVALID_RESPONSE', '카카오톡으로 보낸 상담을 읽지 못했어요.');
    return body;
  } catch (error) {
    translate(error, readMessages);
  }
}
export async function getShare(member: SessionMember, id: string) {
  try {
    return await read(
      await memberRequest(`/api/my/consultation-shares/${encodeURIComponent(id)}`, member),
      isShare,
    );
  } catch (error) {
    translate(error, readMessages);
  }
}
export async function readShare(member: SessionMember, id: string, replyId: number) {
  try {
    await memberRequest(`/api/my/consultation-shares/${encodeURIComponent(id)}/read`, member, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ replyId }),
    });
  } catch (error) {
    translate(error, readMessages);
  }
}

// 링크 화면은 로그인 없이 부름
export async function getShared(token: string) {
  try {
    const body = await directoryRequest<unknown>(`/api/shared/${encodeURIComponent(token)}`);
    if (!isShared(body))
      throw new ApiFailure(0, 'INVALID_RESPONSE', '상담 요청을 읽지 못했어요. 다시 시도해 주세요.');
    return body;
  } catch (error) {
    translate(error, sharedMessages);
  }
}
export async function replyShared(
  token: string,
  input: { clientKey: string; designerName: string; content: string },
) {
  try {
    const body = await directoryRequest<unknown>(
      `/api/shared/${encodeURIComponent(token)}/replies`,
      'POST',
      { ...input, designerName: input.designerName.trim() || null },
      15000,
    );
    if (!isShared(body))
      throw new ApiFailure(
        0,
        'INVALID_RESPONSE',
        '보낸 답을 확인하지 못했어요. 새로고침해 주세요.',
      );
    return body;
  } catch (error) {
    translate(error, replyMessages);
  }
}
