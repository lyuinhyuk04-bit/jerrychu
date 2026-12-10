/**
 * 제리츄 팬페이지 설정 파일 (Supabase & SOOP 연동)
 *
 * [중요] 여러 컴퓨터/브라우저에서 동일한 일정과 공지사항을 공유하려면
 * 아래 SUPABASE_URL과 SUPABASE_ANON_KEY를 입력해 주세요.
 * (anon key는 공개용 클라이언트 키이며, 실제 쓰기 권한은 Supabase RLS + 관리자 로그인으로 보호됩니다.)
 *
 * 설정 방법:
 * 1. Supabase 프로젝트 생성 후 SQL Editor에서 `supabase-setup.sql` 실행
 * 2. Authentication > Users에서 관리자 계정(이메일/비밀번호) 생성
 * 3. Project Settings > API에서 URL과 anon public key를 아래에 입력
 */
window.JERRYCHU_CONFIG = {
    // 예: "https://your-project-id.supabase.co"
    SUPABASE_URL: "",

    // 예: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    SUPABASE_ANON_KEY: "",

    // SOOP 방송국 정보 (예: BJ ID를 입력하면 자동 방송 상태 조회 시도 + 방송국 바로가기 링크 연결)
    SOOP_BJ_ID: "",
    SOOP_STATION_URL: "https://www.sooplive.co.kr/",

    // Supabase 미연결 시(로컬 테스트 모드) 사용할 임시 관리자 비밀번호
    // 실제 운영 시에는 반드시 Supabase Auth를 연결해 주세요.
    LOCAL_ADMIN_PASSCODE: "jerrychu1234"
};
