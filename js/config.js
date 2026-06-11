// MINSTAR — Supabase 연결 설정
// 이 두 값은 "공개"되어도 안전합니다. 브라우저 앱의 보안 경계는 키 비밀이 아니라
// Postgres의 Row Level Security(RLS)입니다. anon 키로 접근해도 RLS가 본인 행만
// 허용합니다. service_role 키는 절대 여기(클라이언트)에 두지 않습니다.
window.MINSTAR_CONFIG = {
  SUPABASE_URL: 'https://edfooahuvgnsnbsnodha.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVkZm9vYWh1dmduc25ic25vZGhhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODExNzQ4MjEsImV4cCI6MjA5Njc1MDgyMX0.U3hvESMtTGSMlx_J6GhECUkFJhUMe_Wv6XOycXtFAg4',
};
