import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import { Link } from './workspace';
import {
  Alert,
  Avatar,
  BackLink,
  FieldFeedback,
  Icon,
  LoadFailure,
  Loading,
  PageHeading,
  loadProblem,
} from './components';
import type { LoadProblem } from './components';
import { useAuth } from './auth/context';
import type { SessionMember } from './auth/api';
import { getShare, getShared, listShares, readShare, replyShared } from './share-api';
import type { ConsultationShare, ShareAttachment, ShareReply, SharedRequest } from './share-api';
import {
  AttachmentCard,
  ConsultationStatus,
  LatestTime,
  UnreadBadge,
  requestPreview,
} from './consultation-flow';
import { RequestCards } from './received-consultations';
import { KakaoGlyph } from './share-sheet';
import { copyLink } from './share-request';
import { useReadNotifications } from './notifications';
import { cutTitle, displayDate, sentTime, shortTime } from './prototype/dates';
import { newId } from './prototype/ids';
import { readTabDraft, writeTabDraft } from './tab-draft';

function useMember(): SessionMember | null {
  const { state } = useAuth();
  return state.status === 'authenticated' ? state.member : null;
}

// 공유 응답의 첨부를 상담 화면의 첨부 카드 모양으로 바꿈
function attachmentOf(value: ShareAttachment) {
  return {
    cutId: '',
    designerId: '',
    cutDate: value.cutDate,
    service: value.service,
    summary: value.summary,
    photos: value.photos.map((photo, index) => ({
      id: String(index),
      url: photo.url,
      caption: '',
      label: photo.label,
    })),
  };
}
const replyName = (reply: ShareReply) =>
  reply.designerName ? `${reply.designerName} 디자이너` : '디자이너';
const expiryDate = (value: string) => displayDate(value.slice(0, 10));

function ReplyList({ replies }: { replies: ShareReply[] }) {
  return (
    <ol className="share-replies">
      {replies.map((reply) => (
        <li key={reply.id}>
          <div className="share-reply-head">
            <strong>{replyName(reply)}</strong>
            <time dateTime={reply.createdAt} title={sentTime(reply.createdAt)}>
              {shortTime(reply.createdAt)}
            </time>
          </div>
          <p>{reply.content}</p>
        </li>
      ))}
    </ol>
  );
}

// 상담 내역에 섞어 보일 카카오톡으로 보낸 요청. 실패해도 SALU 상담 목록은 그대로 보이게 빈 목록으로 둠
export function useSentShares(enabled: boolean) {
  const member = useMember();
  const [shares, setShares] = useState<ConsultationShare[]>([]);
  const memberId = member?.id;
  const latest = useRef(member);
  latest.current = member;
  const load = useCallback(async () => {
    const current = latest.current;
    if (!enabled || !current) return setShares([]);
    try {
      setShares(await listShares(current));
    } catch {
      /* 상담 목록의 새로고침으로 다시 시도함 */
    }
  }, [enabled]);
  useEffect(() => {
    void load();
  }, [load, memberId]);
  return { shares, reload: load };
}
export const shareActivity = (share: ConsultationShare) =>
  share.replies.at(-1)?.createdAt ?? share.sentAt ?? share.createdAt;

export function ShareHistoryCard({ share }: { share: ConsultationShare }) {
  const last = share.replies.at(-1);
  return (
    <Link className="consultation-history-card" to={`/consultations/shared/${share.id}`}>
      <div className="consultation-history-heading">
        <span className="share-avatar" aria-hidden="true">
          <KakaoGlyph size={18} />
        </span>
        <h2>{last ? replyName(last) : '카카오톡으로 보낸 요청'}</h2>
        <UnreadBadge count={share.unreadCount} />
        <ConsultationStatus status={share.replies.length ? 'ANSWERED' : 'REQUESTED'} />
      </div>
      <p>{last ? last.content : requestPreview(share.request)}</p>
      <div className="consultation-history-foot">
        <span>{cutTitle(share.attachment.cutDate, share.attachment.service)}</span>
        <LatestTime sentAt={share.sentAt ?? share.createdAt} lastMessageAt={last?.createdAt} />
      </div>
    </Link>
  );
}

// 고객이 보는 카카오톡으로 보낸 상담. 답은 링크에서만 오고 이어서 이야기는 카카오톡에서 함
export function SharedConsultationPage() {
  const { id = '' } = useParams();
  const member = useMember();
  const [share, setShare] = useState<ConsultationShare | null>(null);
  const [problem, setProblem] = useState<LoadProblem | null>(null);
  const [copied, setCopied] = useState('');
  const load = useCallback(async () => {
    if (!member) return;
    try {
      const value = await getShare(member, id);
      setShare(value);
      setProblem(null);
      const last = value.replies.at(-1);
      if (value.unreadCount && last) await readShare(member, id, last.id).catch(() => {});
    } catch (failure) {
      setProblem(loadProblem(failure, '카카오톡으로 보낸 상담을 불러오지 못했어요.'));
    }
  }, [member, id]);
  useEffect(() => {
    void load();
  }, [load]);
  useReadNotifications(share ? id : undefined, ['SHARE_REPLIED'], load);
  const heading = (
    <PageHeading
      title="카카오톡으로 보낸 상담"
      back={<BackLink to="/consultations">상담 내역</BackLink>}
    />
  );
  if (!member)
    return (
      <div className="consultation-screen">
        {heading}
        <Loading>로그인 상태를 확인하고 있어요.</Loading>
      </div>
    );
  if (!share)
    return problem ? (
      <LoadFailure problem={problem} title="상담을 찾을 수 없어요" onRetry={() => void load()} />
    ) : (
      <Loading>상담을 불러오고 있어요.</Loading>
    );
  const url = `${location.origin}${share.link}`;
  return (
    <div className="consultation-screen">
      {heading}
      <section className="consultation-soft-panel consultation-reply">
        <h2>{share.replies.length ? `받은 답 ${share.replies.length}개` : '아직 답이 없어요'}</h2>
        {share.replies.length ? (
          <ReplyList replies={share.replies} />
        ) : (
          <p>링크는 {expiryDate(share.expiresAt)}까지 열려요.</p>
        )}
      </section>
      <section className="consultation-soft-panel">
        <h2>보낸 요청</h2>
        <RequestCards request={share.request} />
        {share.sentAt && (
          <time dateTime={share.sentAt} title={sentTime(share.sentAt)}>
            {shortTime(share.sentAt)}
          </time>
        )}
      </section>
      <section className="consultation-soft-panel">
        <h2>첨부한 커트 기록</h2>
        <AttachmentCard attachment={attachmentOf(share.attachment)} zoom />
      </section>
      <div className="consultation-action share-detail-actions">
        <button
          type="button"
          className="button full"
          onClick={() =>
            void copyLink(url).then((ok) =>
              setCopied(ok ? '링크를 복사했어요.' : `복사하지 못했어요. 주소: ${url}`),
            )
          }
        >
          <Icon name="link" /> 링크 복사
        </button>
        <p className="form-note" role="status">
          {copied}
        </p>
      </div>
    </div>
  );
}

// 카카오톡 링크로 여는 디자이너 화면. 로그인·앱 메뉴 없이 요청을 보고 답함(docs/share-api.md)
export function SharedRequestPage() {
  const { token = '' } = useParams();
  const [shared, setShared] = useState<SharedRequest | null>(null);
  const [problem, setProblem] = useState<LoadProblem | null>(null);
  const draftKey = `salu-share-reply-${token}`;
  const [content, setContent] = useState(() => readTabDraft<string>(draftKey) ?? '');
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem('salu-share-designer-name') ?? '';
    } catch {
      return '';
    }
  });
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  // 응답을 못 받아 다시 보낼 때 같은 키를 써서 답이 두 번 저장되지 않게 함. 내용을 바꾸면 새 키
  const pending = useRef<{ key: string; text: string; name: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setShared(await getShared(token));
      setProblem(null);
    } catch (failure) {
      setProblem(loadProblem(failure, '상담 요청을 불러오지 못했어요.'));
    }
  }, [token]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    writeTabDraft(draftKey, content.trim() ? content : null);
  }, [draftKey, content]);
  useEffect(() => {
    document.title = shared
      ? `${shared.customer.displayName}님의 커트 상담 요청 | SALU`
      : '커트 상담 요청 | SALU';
  }, [shared]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const text = content.trim();
    if (!text) {
      setEmpty(true);
      document.getElementById('shared-reply')?.focus();
      return;
    }
    const designerName = name.trim();
    if (pending.current?.text !== text || pending.current.name !== designerName)
      pending.current = { key: newId(), text, name: designerName };
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await replyShared(token, {
        clientKey: pending.current.key,
        designerName,
        content: text,
      });
      pending.current = null;
      setShared(saved);
      setContent('');
      writeTabDraft(draftKey, null);
      try {
        if (designerName) localStorage.setItem('salu-share-designer-name', designerName);
      } catch {
        /* 이름 기억은 편의 기능이라 못 해도 넘어감 */
      }
      setNotice(`답을 보냈어요. ${saved.customer.displayName}님에게 알림이 가요.`);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : '답을 보내지 못했어요. 다시 눌러 주세요.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shared-page">
      <header className="shared-top">
        <RouterLink className="brand" to="/" aria-label="SALU 소개">
          salu<span>.</span>
        </RouterLink>
      </header>
      <main className="shared-main">
        {!shared ? (
          problem ? (
            <section className="consultation-soft-panel shared-gone" role="alert">
              <h1>
                {problem.kind === 'missing' ? '링크가 만료됐어요' : '요청을 불러오지 못했어요'}
              </h1>
              <p>
                {problem.kind === 'missing'
                  ? '링크는 보낸 날부터 30일 동안 열려요. 고객에게 새 링크를 받아 주세요.'
                  : problem.message}
              </p>
              {problem.kind !== 'missing' && (
                <button type="button" className="button" onClick={() => void load()}>
                  다시 불러오기
                </button>
              )}
            </section>
          ) : (
            <Loading>상담 요청을 불러오고 있어요.</Loading>
          )
        ) : (
          <>
            <div className="shared-heading">
              <Avatar name={shared.customer.displayName} />
              <div>
                <p className="shared-kicker">카카오톡으로 받은 상담 요청</p>
                <h1>{shared.customer.displayName}님의 커트 상담</h1>
                <p className="muted">
                  {cutTitle(shared.attachment.cutDate, shared.attachment.service)}
                </p>
              </div>
            </div>
            <section className="consultation-soft-panel">
              <h2>원하는 점</h2>
              <RequestCards request={shared.request} />
            </section>
            <section className="consultation-soft-panel">
              <h2>첨부한 커트 기록</h2>
              <AttachmentCard attachment={attachmentOf(shared.attachment)} zoom />
            </section>
            {shared.replies.length > 0 && (
              <section className="consultation-soft-panel consultation-reply">
                <h2>보낸 답</h2>
                <ReplyList replies={shared.replies} />
              </section>
            )}
            <form
              className="consultation-reply-form shared-reply-form"
              onSubmit={submit}
              noValidate
            >
              <h2>{shared.replies.length ? '답 더 보내기' : '답 보내기'}</h2>
              <label className="consultation-request-field">
                <span>이름(선택)</span>
                <input
                  type="text"
                  maxLength={30}
                  autoComplete="name"
                  placeholder="예: 그린 헤어 지우"
                  value={name}
                  disabled={busy}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="consultation-request-field">
                <span>답</span>
                <textarea
                  id="shared-reply"
                  aria-invalid={empty || undefined}
                  aria-describedby={empty ? 'shared-reply-error' : undefined}
                  maxLength={2000}
                  rows={5}
                  placeholder="예: 다음에 오시면 옆머리 아래쪽 숱을 조금 더 정리해 볼게요."
                  value={content}
                  disabled={busy}
                  onChange={(event) => {
                    setContent(event.target.value);
                    setEmpty(false);
                    setError('');
                  }}
                />
                {empty && <FieldFeedback id="shared-reply-error" message="답을 적어 주세요." />}
              </label>
              <Alert message={error} />
              <p className="form-note" role="status">
                {notice}
              </p>
              <button
                type="submit"
                className="button primary full"
                disabled={busy}
                aria-busy={busy}
              >
                {busy ? '보내는 중' : '답 보내기'}
              </button>
              <p className="shared-privacy">
                답은 {shared.customer.displayName}님만 봐요. 링크는 {expiryDate(shared.expiresAt)}
                까지 열려요.
              </p>
            </form>
            <p className="shared-join">
              가입하면 상담과 후기가 디자이너 프로필에 남아요.{' '}
              <RouterLink to="/signup">가입하기</RouterLink>
            </p>
          </>
        )}
      </main>
    </div>
  );
}
