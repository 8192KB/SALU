import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate, useParams } from 'react-router';
import { Link, useNavigate, useWorkspace } from './workspace';
import {
  Alert,
  Avatar,
  BackLink,
  FieldFeedback,
  LoadFailure,
  loadProblem,
  PageHeading,
  Loading,
} from './components';
import type { LoadProblem } from './components';
import { CompletedSummary, Completion } from './completion';
import { useAuth } from './auth/context';
import { ApiFailure, directoryRequest } from './auth/api';
import { getConsultation, listReceivedConsultations, replyConsultation } from './consultation-api';
import type { Consultation } from './consultation-api';
import { threadFrom } from './consultation-store';
import {
  AttachmentCard,
  byLatest,
  LatestTime,
  parseRequestItems,
  requestPreview,
  UnreadBadge,
  useConsultationAccess,
} from './consultation-flow';
import { ConsultationConversation } from './consultation-conversation';
import { ReceivedReview } from './consultation-review';
import { cutTitle, sentTime, shortTime } from './prototype/dates';
import { consultationEvent, useLiveRefresh, useLocalSignal } from './realtime';
import { useReadNotifications } from './notifications';
import { readTabDraft, writeTabDraft } from './tab-draft';

// 디자이너가 받은 상담. 로그인한 실제 회원 화면이며 예시 체험과 섞지 않음
function useMember() {
  const { state } = useAuth();
  return state.status === 'authenticated' ? state.member : null;
}
// 답변할 차례인 상담은 색을 채워 보낸 상담의 '답변 도착'처럼 눈에 띄게 함
function Status({ item }: { item: Consultation }) {
  const waiting = item.status === 'REQUESTED';
  return (
    <span className={waiting ? 'consultation-status filled' : 'consultation-status'}>
      {waiting ? '답변 대기' : item.status === 'CANCELED' ? '취소됨' : '답변 완료'}
    </span>
  );
}

function ExampleNotice() {
  return (
    <div className="consultation-screen">
      <PageHeading
        title="받은 상담 내역"
        back={<BackLink to="/consultations">상담 내역</BackLink>}
      />
      <section className="consultation-soft-panel">
        <h2>예시 체험에서는 받은 상담을 볼 수 없어요</h2>
        <p>받은 상담은 디자이너 프로필을 등록한 계정으로 로그인해야 보여요.</p>
      </section>
    </div>
  );
}

export function ReceivedList() {
  const example = useWorkspace() === 'example';
  const access = useConsultationAccess();
  const member = useMember();
  const [items, setItems] = useState<Consultation[] | null>(null);
  const [profileState, setProfileState] = useState<'PUBLIC' | 'PRIVATE' | 'NONE'>('PUBLIC');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!member) return;
    setLoading(true);
    try {
      const [list, profile] = await Promise.all([
        listReceivedConsultations(member),
        directoryRequest<{ id: string; visibility: 'PUBLIC' | 'PRIVATE' }>(
          '/api/my/designer-profile',
        ),
      ]);
      setItems(list);
      setProfileState(profile ? profile.visibility : 'NONE');
      setError('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '받은 상담을 불러오지 못했어요.');
    } finally {
      setLoading(false);
    }
  }, [member]);
  useLiveRefresh(member && !example ? load : undefined, consultationEvent());
  if (example) return <ExampleNotice />;
  return (
    <div className="consultation-screen">
      <PageHeading
        title="받은 상담 내역"
        back={<BackLink to="/consultations">상담 내역</BackLink>}
      />
      {access ??
        (error ? (
          <section className="consultation-soft-panel">
            <Alert title="불러오지 못했어요" message={error} />
            <button type="button" className="button" onClick={() => void load()}>
              다시 불러오기
            </button>
          </section>
        ) : !items ? (
          <Loading>받은 상담을 불러오고 있어요.</Loading>
        ) : items.length ? (
          <div className="consultation-history">
            {waitingFirst(items).map((item) => (
              <Link
                className="consultation-history-card"
                key={item.id}
                to={`/consultations/received/${item.id}`}
              >
                <div className="consultation-history-heading">
                  <Avatar name={item.customer.displayName} />
                  <h2>{item.customer.displayName}님</h2>
                  <UnreadBadge count={item.unreadCount} />
                  <Status item={item} />
                </div>
                {/* 목록은 메신저처럼 한 줄씩. 요청 전문과 첨부 기록은 상세에서 */}
                <p>{requestPreview(item.request)}</p>
                <div className="consultation-history-foot">
                  <span>{cutTitle(item.attachment.cutDate, item.attachment.service)}</span>
                  <LatestTime sentAt={item.sentAt} lastMessageAt={item.lastMessageAt} />
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <section className="consultation-soft-panel">
            <h2>아직 받은 상담이 없어요</h2>
            {profileState === 'PUBLIC' ? (
              <p>고객이 상담을 보내면 여기에 떠요.</p>
            ) : profileState === 'PRIVATE' ? (
              <>
                <p>디자이너 프로필이 비공개라 새 상담을 받을 수 없어요.</p>
                <Link className="button" to="/account/designer">
                  디자이너 프로필 공개하기
                </Link>
              </>
            ) : (
              <>
                <p>디자이너 프로필을 공개로 등록하면 고객에게 보여요.</p>
                <Link className="button" to="/account/designer">
                  디자이너 프로필 등록
                </Link>
              </>
            )}
          </section>
        ))}
      {!access && items && !error && (
        <div className="consultation-list-actions">
          <button
            type="button"
            className="text-link"
            // 잠그면 누른 버튼에서 초점이 빠지므로 불러오는 중임만 알리고 두 번 누름은 무시함
            aria-busy={loading}
            onClick={() => {
              if (!loading) void load();
            }}
          >
            {loading ? '불러오는 중' : '목록 새로고침'}
          </button>
        </div>
      )}
    </div>
  );
}

// 준비 내용에서 온 요청은 부위별 카드로, 직접 쓴 글은 예전처럼 한 덩어리로 보여 줌
export function RequestCards({ request }: { request: string }) {
  const items = parseRequestItems(request);
  if (!items.some((value) => value.label)) return <p className="consultation-message">{request}</p>;
  return (
    <ul className="request-cards">
      {items.map((value, index) => (
        <li key={index}>
          {value.label && <RequestLabel label={value.label} />}
          {value.text && <p>{value.text}</p>}
        </li>
      ))}
    </ul>
  );
}
// 고객의 준비 내용 화면과 같게 `옆머리 물어보기`처럼 부위와 방향을 나눠 보여 주고, 질문은 같은 이름 `추가 질문`으로 씀
function RequestLabel({ label }: { label: string }) {
  const area = /^(.+)\(([^)]+)\)$/.exec(label);
  if (area)
    return (
      <h3>
        {area[1]}
        <span className="request-chip">{area[2]}</span>
      </h3>
    );
  return <h3>{label === '질문' ? '추가 질문' : label}</h3>;
}
export function ReceivedDetail() {
  const { id = '' } = useParams();
  const example = useWorkspace() === 'example';
  const access = useConsultationAccess();
  const member = useMember();
  const navigate = useNavigate();
  const signal = useLocalSignal();
  const [item, setItem] = useState<Consultation | null>(null);
  const [loadError, setLoadError] = useState<LoadProblem | null>(null);
  const [content, setContent] = useState('');
  const [error, setError] = useState('');
  const [empty, setEmpty] = useState(false);
  // 다른 탭에서 먼저 답변해 이 탭의 답변 입력칸이 사라질 때 대신 보여 줄 안내
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  // 쓰던 답변은 이 탭에 남겨 세션이 끊겨 다시 로그인하거나 새로고침해도 이어 씀
  const draftKey = member && !example ? `salu-reply-draft-${member.id}-${id}` : null;
  const restored = useRef<string | null>(null);
  useEffect(() => {
    if (!draftKey || restored.current === draftKey) return;
    restored.current = draftKey;
    const saved = readTabDraft<unknown>(draftKey);
    if (typeof saved === 'string') setContent(saved);
  }, [draftKey]);
  useEffect(() => {
    if (draftKey && restored.current === draftKey)
      writeTabDraft(draftKey, content.trim() ? content : null);
  }, [draftKey, content]);
  const load = useCallback(async () => {
    if (!member) return;
    try {
      setItem(await getConsultation(member, id));
      setLoadError(null);
    } catch (failure) {
      // 이미 받은 상담을 보여 주는 중이면 화면을 지우지 않고 다음 새로고침을 기다림
      setLoadError(loadProblem(failure, '상담을 불러오지 못했어요.'));
    }
  }, [member, id]);
  // 답변을 쓰는 동안 창으로 돌아와도 입력은 그대로 두고 상담만 다시 받음
  useLiveRefresh(member && !example ? load : undefined, consultationEvent(id));
  // 후기는 상담 실시간 신호 없이 알림만 오므로 상담을 다시 받아 후기를 보여 준 뒤 읽음으로 바꿈
  useReadNotifications(
    item?.viewerRole === 'DESIGNER' ? id : undefined,
    ['CONSULTATION_REQUESTED', 'CONSULTATION_MESSAGE', 'REVIEW_RECEIVED'],
    load,
  );
  if (example) return <ExampleNotice />;
  const heading = (
    <PageHeading
      title="받은 상담"
      back={<BackLink to="/consultations/received">받은 상담 내역</BackLink>}
    />
  );
  if (access)
    return (
      <div className="consultation-screen">
        {heading}
        {access}
      </div>
    );
  if (!item)
    return loadError ? (
      <LoadFailure problem={loadError} title="상담을 찾을 수 없어요" onRetry={() => void load()} />
    ) : (
      <Loading>상담을 불러오고 있어요.</Loading>
    );
  // 보낸 사람이 받은 상담 주소를 열면 보낸 상담 화면으로 바꿈
  if (item.viewerRole === 'CUSTOMER')
    return <Navigate to={`/consultations/${encodeURIComponent(id)}`} replace />;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !member) return;
    const text = content.trim();
    if (!text) {
      // 다른 작성 양식처럼 빈 칸 아래에 알리고 그 칸으로 초점을 옮김
      setEmpty(true);
      document.getElementById('received-reply')?.focus();
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const saved = await replyConsultation(member, id, text);
      if (draftKey) writeTabDraft(draftKey, null);
      setItem(saved);
      navigate(`/consultations/received/${id}/complete`, {
        replace: true,
        state: { celebrate: true },
      });
    } catch (failure) {
      // 이미 답변한 상담이면 상담과 대화를 다시 받아 저장된 답변을 보여 줌. 그 밖의 실패는 입력을 유지함
      // 답변 전에 고객이 취소했어도 같은 409이므로 상담을 다시 받아 어느 쪽인지 가름
      if (failure instanceof ApiFailure && failure.code === 'RESOURCE_CONFLICT') {
        signal({ type: 'CONSULTATION', id });
        if (draftKey) writeTabDraft(draftKey, null);
        const current = await getConsultation(member, id).catch(() => null);
        setNotice(
          current?.status === 'CANCELED'
            ? '고객이 취소한 상담이라 답변을 보낼 수 없어요.'
            : '이미 답변한 상담이에요. 저장된 답변은 대화에 있어요.',
        );
      } else
        setError(
          failure instanceof Error
            ? failure.message
            : '답변을 보내지 못했어요. 다시 시도해 주세요.',
        );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="consultation-screen">
      {heading}
      <div className="consultation-history-heading">
        <Avatar name={item.customer.displayName} />
        <h2>{item.customer.displayName}님</h2>
        <Status item={item} />
      </div>
      <section className="consultation-soft-panel">
        <h2>받은 요청</h2>
        <RequestCards request={item.request} />
        <time dateTime={item.sentAt} title={sentTime(item.sentAt)}>
          {shortTime(item.sentAt)}
        </time>
      </section>
      <section className="consultation-soft-panel">
        <h2>첨부한 커트 기록</h2>
        <AttachmentCard attachment={threadFrom(item).attachment} zoom />
      </section>
      <ReceivedReview id={item.id} reviewId={item.reviewId} />
      {item.status === 'CANCELED' && (
        <section className="consultation-soft-panel" role="status">
          <p>고객이 답변 전에 취소했거나 72시간 안에 답변하지 않아 취소된 상담이에요.</p>
        </section>
      )}
      {notice && (
        <section className="consultation-soft-panel" role="status">
          <p>{notice}</p>
        </section>
      )}
      {member && (
        <ConsultationConversation
          id={item.id}
          member={member}
          partner={`${item.customer.displayName}님`}
          placeholder="예: 오시면 옆머리 숱을 조금 더 정리해 볼게요."
          canWrite={!item.canReply && item.status !== 'CANCELED'}
        />
      )}
      {item.canReply && (
        <form className="consultation-reply-form" onSubmit={submit} noValidate>
          <label className="consultation-request-field">
            <span>답변</span>
            <textarea
              id="received-reply"
              aria-label="답변"
              aria-invalid={empty || undefined}
              aria-describedby={empty ? 'received-reply-error' : undefined}
              maxLength={2000}
              rows={4}
              placeholder="예: 드라이할 때 옆머리를 아래로 눌러 말리면 덜 떠요."
              value={content}
              disabled={busy}
              onChange={(event) => {
                setContent(event.target.value);
                setError('');
                setEmpty(false);
              }}
            />
            {empty && <FieldFeedback id="received-reply-error" message="답변을 적어 주세요." />}
          </label>
          <Alert message={error} />
          <div className="consultation-action">
            <button type="submit" className="button primary full" disabled={busy} aria-busy={busy}>
              {busy ? '보내는 중' : '답변 보내기'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function ReceivedComplete() {
  const { id = '' } = useParams();
  const member = useMember();
  const [item, setItem] = useState<Consultation | null>(null);
  useEffect(() => {
    if (!member) return;
    // 요약을 못 받아도 완료 안내와 버튼은 그대로 보임
    getConsultation(member, id).then(setItem, () => {});
  }, [member?.id, id]);
  return (
    <div className="consultation-sent">
      <Completion
        title="답변을 보냈어요"
        description="고객에게 답변 알림이 가요."
        primary="받은 상담 내역"
        to="/consultations/received"
        secondary="보낸 답변 보기"
        secondaryTo={`/consultations/received/${id}`}
      >
        {item?.reply && (
          <CompletedSummary
            photo={item.attachment.photos?.[0]?.url ?? item.attachment.photoUrl}
            photoAlt={`${cutTitle(item.attachment.cutDate, item.attachment.service)} 사진`}
            title={`${item.customer.displayName}님 상담`}
            text={item.reply.content.split('\n')[0]}
            meta={cutTitle(item.attachment.cutDate, item.attachment.service)}
          />
        )}
      </Completion>
    </div>
  );
}

// 답할 상담을 놓치지 않게 답변 대기를 위로 모음. 같은 묶음 안은 최근 순(정렬은 안정적이라 순서가 유지됨)
function waitingFirst(items: Consultation[]) {
  return [...byLatest(items)].sort(
    (a, b) => Number(b.status === 'REQUESTED') - Number(a.status === 'REQUESTED'),
  );
}
