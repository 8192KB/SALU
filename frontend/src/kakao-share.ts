// 카카오 JavaScript SDK로 카카오톡 공유 카드를 보냄. 키는 지도와 같은 카카오 앱의 JavaScript 키(VITE_KAKAO_MAP_KEY)이고,
// 카드 링크는 그 앱에 등록한 사이트 도메인이어야 열림. 키가 없거나 SDK를 못 불러오면 화면이 다른 길(휴대폰 공유 창)을 보여 줌
const appKey = import.meta.env.VITE_KAKAO_MAP_KEY as string | undefined;
const SDK = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js';

type KakaoSdk = {
  init: (key: string) => void;
  isInitialized: () => boolean;
  Share: {
    sendDefault: (settings: unknown) => void;
    uploadImage: (settings: { file: File[] }) => Promise<{ infos: { original: { url: string } } }>;
  };
};
declare global {
  interface Window {
    Kakao?: KakaoSdk;
  }
}

let loading: Promise<KakaoSdk | null> | undefined;
export function kakaoAvailable() {
  return Boolean(appKey);
}
export function loadKakao(): Promise<KakaoSdk | null> {
  if (!appKey) return Promise.resolve(null);
  loading ??= new Promise((resolve) => {
    const ready = () => {
      const sdk = window.Kakao;
      if (!sdk) return resolve(null);
      try {
        if (!sdk.isInitialized()) sdk.init(appKey);
        resolve(sdk);
      } catch {
        resolve(null);
      }
    };
    if (window.Kakao) return ready();
    const script = document.createElement('script');
    script.src = SDK;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = ready;
    // 다음에 다시 누르면 새로 불러 보게 기억을 지움
    script.onerror = () => {
      loading = undefined;
      script.remove();
      resolve(null);
    };
    document.head.append(script);
  });
  return loading;
}

// 카드 이미지는 카카오 서버에 올린 주소를 씀(우리 서버 주소는 카카오가 가져갈 때 막히거나 늦을 수 있음)
export async function uploadKakaoImage(sdk: KakaoSdk, image: Blob) {
  const file = new File([image], 'salu-request.jpg', { type: image.type || 'image/jpeg' });
  const result = await sdk.Share.uploadImage({ file: [file] });
  return result.infos.original.url;
}

export type KakaoCard = {
  title: string;
  description: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  link: string;
};
// 누른 직후 그대로 불러야 휴대폰에서 카카오톡이 열림. 이 앞에 await를 두지 않음
export function sendKakaoCard(sdk: KakaoSdk, card: KakaoCard) {
  const link = { mobileWebUrl: card.link, webUrl: card.link };
  sdk.Share.sendDefault({
    objectType: 'feed',
    content: {
      title: card.title,
      description: card.description,
      imageUrl: card.imageUrl,
      imageWidth: card.imageWidth,
      imageHeight: card.imageHeight,
      link,
    },
    buttons: [{ title: '요청 보고 답하기', link }],
  });
}
