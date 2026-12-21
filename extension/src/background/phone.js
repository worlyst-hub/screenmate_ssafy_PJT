// 메시지 입력을 API 경로로 바꿀 때 세션 번호와 읽은 위치를 검증한다.
export function phoneRequest(payload = {}) {
  const action = payload?.action ?? 'create'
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
    return response.ok ? { data } : {
      error: data.detail ?? '휴대폰 연결 상태를 확인할 수 없어요.', status: response.status,
    }
  } catch {
    // 창을 닫는 동작은 연결 종료 요청의 성공 여부와 관계없이 마친다.
    return spec?.method === 'DELETE' ? { ok: true } : { error: 'ScreenMate 서버 연결을 확인해 주세요.' }
  }
}
