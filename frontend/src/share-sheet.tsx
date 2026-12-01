import { useEffect, useRef, useState } from 'react';
import { useAuth } from './auth/context';
import { useLoginPath } from './auth/pages';
import { Dialog } from './dialog';
import { Icon } from './components';
import { Link, useWorkspace } from './workspace';
import { markShareSent } from './share-api';
import { sendKakaoCard } from './kakao-share';
import { copyLink, prepareShare, saveImage, shareElsewhere } from './share-request';
import type { PreparedShare } from './share-request';
import { displayDate } from './prototype/dates';
import type { RequestPreview } from './prototype/types';

// 카카오 공식 말풍선 모양. 카카오 버튼은 브랜드 규정대로 노란 바탕(--kakao)에 검은 글자
export function KakaoGlyph({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 3.5c-5.25 0-9.5 3.3-9.5 7.37 0 2.62 1.76 4.92 4.4 6.22l-.93 3.42c-.08.3.26.54.52.37l4.08-2.7c.47.05.95.08 1.43.08 5.25 0 9.5-3.3 9.5-7.39S17.25 3.5 12 3.5Z"
      />
    </svg>
  );
}

type Notice = { kind: 'note' | 'error'; text: string } | null;

export function ShareSheet({
  preview,
  open,
  onClose,
}: {
  preview: RequestPreview;
  open: boolean;
  onClose: () => void;
}) {
  const { state } = useAuth();
  const mode = useWorkspace();
  const loginPath = useLoginPath();
  const member = state.status === 'authenticated' ? state.member : null;
  const allowed = mode !== 'example' && Boolean(member);
  const [prepared, setPrepared] = useState<PreparedShare>();
  const [failure, setFailure] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  const [sent, setSent] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const marked = useRef(false);
  // 로그인 상태를 다시 확인하거나 준비 목록이 다시 그려져도 같은 창에서 링크를 또 만들지 않게 ID로만 다시 만듦
  const latest = useRef({ member, preview });
  latest.current = { member, preview };
  const memberId = member?.id;

  // 창을 열 때마다 새 링크를 만듦. 닫으면 버림
  useEffect(() => {
    const { member, preview } = latest.current;
    if (!open || !allowed || !member) return;
    let stale = false;
    setPrepared(undefined);
    setFailure('');
    setNotice(null);
    setSent(false);
    marked.current = false;
    prepareShare(member, preview).then(
      (value) => {
        if (!stale) setPrepared(value);
      },
      (error: unknown) => {
        if (!stale)
          setFailure(error instanceof Error ? error.message : '보낼 내용을 만들지 못했어요.');
      },
    );
    return () => {
      stale = true;
    };
  }, [open, allowed, memberId, preview.id, attempt]);
  useEffect(() => {
    if (!prepared) return setImageUrl('');
    const url = URL.createObjectURL(prepared.summary);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [prepared]);

  // 어느 길로든 한 번 보내면 상담 내역에 보이게 표시함. 실패해도 보낸 것 자체는 되돌릴 수 없어 안내만
  const done = (text: string) => {
    setSent(true);
    setNotice({ kind: 'note', text });
    if (!prepared || !member || marked.current) return;
    marked.current = true;
    markShareSent(member, prepared.share.id).catch(() => {
      marked.current = false;
      setNotice({
        kind: 'error',
        text: '보낸 것을 상담 내역에 남기지 못했어요. 창을 닫기 전에 한 번 더 눌러 주세요.',
      });
    });
  };

  const expires = prepared ? displayDate(prepared.share.expiresAt.slice(0, 10)) : '';

  return (
    <Dialog open={open} title="카카오톡으로 보내기" onClose={onClose} className="share-sheet">
      {!allowed ? (
        <div className="share-sheet-blocked">
          <p>
            {mode === 'example'
              ? '예시 체험에서는 카카오톡으로 보내지 않아요.'
              : '카카오톡으로 보내려면 로그인이 필요해요.'}
          </p>
          {mode !== 'example' && (
            <Link className="button primary full" to={loginPath}>
              로그인
            </Link>
          )}
        </div>
      ) : (
        <>
          <figure className="share-sheet-preview" aria-busy={!prepared && !failure}>
            {imageUrl ? (
              <img src={imageUrl} alt="디자이너가 받을 상담 요청 요약" />
            ) : failure ? (
              <div className="share-sheet-placeholder" role="alert">
                <Icon name="warning" size={24} />
                <p>{failure}</p>
                <button
                  type="button"
                  className="button"
                  onClick={() => setAttempt((value) => value + 1)}
                >
                  다시 만들기
                </button>
              </div>
            ) : (
              <div className="share-sheet-placeholder">
                <span className="button-spinner" aria-hidden="true" />
                <p>보낼 내용을 정리하고 있어요</p>
              </div>
            )}
          </figure>
          <div className="share-sheet-actions">
            {prepared?.kakao || (!prepared && !failure) ? (
              <button
                type="button"
                className="button kakao full"
                disabled={!prepared}
                onClick={() => {
                  if (!prepared?.kakao) return;
                  try {
                    sendKakaoCard(prepared.kakao, {
                      title: prepared.card.title,
                      description: prepared.card.description,
                      imageUrl: prepared.card.imageUrl,
                      imageWidth: prepared.card.width,
                      imageHeight: prepared.card.height,
                      link: prepared.url,
                    });
                    done('카카오톡에서 디자이너와의 대화방을 골라 보내 주세요.');
                  } catch {
                    setNotice({
                      kind: 'error',
                      text: '카카오톡을 열지 못했어요. 링크 복사로 보내 주세요.',
                    });
                  }
                }}
              >
                <KakaoGlyph /> 카카오톡으로 보내기
              </button>
            ) : (
              <button
                type="button"
                className="button primary full"
                disabled={!prepared}
                onClick={() => {
                  if (!prepared) return;
                  void shareElsewhere(prepared).then((result) => {
                    if (result === 'shared') done('보냈어요. 답이 오면 알림이 가요.');
                    else if (result === 'unsupported')
                      setNotice({
                        kind: 'note',
                        text: '이 브라우저에서는 바로 보내지 못해요. 링크 복사나 이미지 저장으로 보내 주세요.',
                      });
                  });
                }}
              >
                <Icon name="share" /> 다른 앱으로 보내기
              </button>
            )}
            <div className="share-sheet-secondary">
              <button
                type="button"
                className="button"
                disabled={!prepared}
                onClick={() => {
                  if (!prepared) return;
                  void copyLink(prepared.url).then((copied) =>
                    copied
                      ? done('링크를 복사했어요. 디자이너와의 대화방에 붙여 넣어 주세요.')
                      : setNotice({
                          kind: 'error',
                          text: `복사하지 못했어요. 이 주소를 직접 보내 주세요: ${prepared.url}`,
                        }),
                  );
                }}
              >
                <Icon name="link" /> 링크 복사
              </button>
              <button
                type="button"
                className="button"
                disabled={!prepared}
                onClick={() => {
                  if (!prepared) return;
                  saveImage(prepared);
                  done('이미지를 저장했어요. 디자이너는 이미지 아래 주소에서 답해요.');
                }}
              >
                <Icon name="download" /> 이미지 저장
              </button>
            </div>
          </div>
          <div className="share-sheet-status" role="status">
            {notice && (
              <p className={notice.kind === 'error' ? 'form-error' : 'form-note'}>{notice.text}</p>
            )}
          </div>
          {prepared && (
            <p className="share-sheet-foot">
              링크는 {expires}까지 열려요. 답은 상담 내역에 모여요.
              {sent && (
                <>
                  {' '}
                  <Link to={`/consultations/shared/${prepared.share.id}`}>보낸 내용 보기</Link>
                </>
              )}
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}
