// 메시지 입력을 API 경로로 바꿀 때 세션 번호와 읽은 위치를 검증한다.
export function phoneRequest(payload = {}) {
  const action = payload?.action ?? 'create'
  if (action === 'health') return { path: '/health/', method: 'GET' }
  if (action === 'create') return { path: '/voice-sessions/', method: 'POST' }
  if (action === 'open-web') return null
  if (!['poll', 'close'].includes(action) || !Number.isSafeInteger(payload?.id) || payload.id < 1) {
    throw new Error('휴대폰 연결 번호를 확인해 주세요.')
  }
  const path = `/voice-sessions/${payload.id}/`
  if (action === 'close') return { path, method: 'DELETE' }
  const after = payload.after ?? 0
  if (!Number.isSafeInteger(after) || after < 0) throw new Error('휴대폰 메시지 위치를 확인해 주세요.')
  return { path: `${path}utterances/?${new URLSearchParams({ after })}`, method: 'GET' }
}

export async function handlePhonePair(payload, request, openWeb) {
  let spec
  try {
    spec = phoneRequest(payload)
  } catch (error) {
    return { error: error.message, status: 400 }
  }
  try {
    if (!spec) {
      await openWeb()
      return { ok: true }
    }
    const response = await request(spec.path, { method: spec.method })
    if (spec.method === 'DELETE') return { ok: true }
    const data = await response.json().catch(() => ({}))
    if (spec.path === '/health/' && data?.status !== 'ok') {
      return { error: '서버가 아직 준비되지 않았어요.', status: 503 }
    }
    if (response.ok && spec.method === 'POST' && !Number.isSafeInteger(data?.id)) {
      return { error: '서버 준비 중이에요. 잠시 뒤 QR을 다시 만들어 주세요.', status: 503 }
    }
    return response.ok ? { data } : {
      error: data.detail ?? '휴대폰 연결 상태를 확인할 수 없어요.', status: response.status,
    }
  } catch (error) {
    if (spec?.method !== 'DELETE' && error.name === 'TimeoutError') {
      return { error: '서버 응답이 늦어지고 있어요.', status: 408 }
    }
    // 창을 닫는 동작은 연결 종료 요청의 성공 여부와 관계없이 마친다.
    if (spec?.method === 'DELETE') return { ok: true }
    return { error: import.meta.env?.VITE_SITE_BUILD === 'true'
      ? '배포 서버에 연결할 수 없어요. 인터넷 연결과 서버 상태를 확인해 주세요.'
      : '로컬 서버에 연결할 수 없어요. Django를 실행하거나 배포용 확장을 설치해 주세요.' }
  }
}
