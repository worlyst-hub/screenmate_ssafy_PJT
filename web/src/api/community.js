import client from './client.js'

export const categories = { share: '설정 나눔', help: '사이트 이용 도움' }
export const targets = { low_vision: '👓 저시력', tremor: '✋ 손 떨림', beginner: '🌱 처음 쓰는 분', hearing: '🔊 소리 위주', etc: '🌼 기타' }
export const dateLabel = (value) => new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' }).format(new Date(value))

// 공개 조회의 만료 토큰만 익명으로 재시도한다. 변경 요청의 401 처리는 기존 client가 맡는다.
async function publicGet(url, params) {
  const response = await client.get(url, { params, validateStatus: (status) => status === 401 || (status >= 200 && status < 300) })
  if (response.status !== 401) return response
  return client.get(url, {
    params,
    transformRequest: [(data, headers) => { headers.delete('Authorization'); return data }],
  })
}

export const listPosts = (params) => publicGet('/posts/', params)
export const getPost = (id) => publicGet(`/posts/${id}/`)
export const createPost = (data) => client.post('/posts/', data)
export const updatePost = (id, data) => client.patch(`/posts/${id}/`, data)
export const deletePost = (id) => client.delete(`/posts/${id}/`)
export const listComments = (id) => publicGet(`/posts/${id}/comments/`)
export const createComment = (id, content) => client.post(`/posts/${id}/comments/`, { content })
export const updateComment = (id, commentId, content) => client.patch(`/posts/${id}/comments/${commentId}/`, { content })
export const deleteComment = (id, commentId) => client.delete(`/posts/${id}/comments/${commentId}/`)
export const likePost = (id) => client.post(`/posts/${id}/likes/`)
export const unlikePost = (id) => client.delete(`/posts/${id}/likes/`)
export const getSettings = () => client.get('/users/me/settings/')
export const saveSettings = (settings) => client.put('/users/me/settings/', settings)

export const settingLabels = {
  font_scale: '글자', high_contrast: '고대비', tts_rate: '읽기 속도', auto_read: '자동 읽기',
  default_mode: '기본 화면', menu_side: '메뉴 위치', menu_open: '메뉴 펼치기',
  menu_buttons: '메뉴 버튼 순서', phone_enabled: '폰으로 말하기',
}
export function settingValue(key, value) {
  if (typeof value === 'boolean') return value ? '켬' : '끔'
  if (key === 'font_scale') return `${Number(value).toFixed(1)}배`
  if (key === 'tts_rate') return `${value < 1 ? '느리게' : value > 1 ? '빠르게' : '보통'} (${value}배)`
  if (key === 'menu_side') return { left: '왼쪽', right: '오른쪽' }[value] ?? value
  if (key === 'default_mode') return { easy: '쉬운 화면', badge: '번호 표시' }[value] ?? value
  if (Array.isArray(value)) {
    const names = { voice: '말하기', summary: '요약 듣기', easy: '쉬운 화면', font: '글자 크게', phone: '폰으로 말하기', disconnect: '연결 끊기' }
    return value.length ? value.map((item) => names[item] ?? String(item)).join(' → ') : '기본 순서'
  }
  return String(value ?? '')
}
