import client from './client.js'

export const createActionLog = (data) => client.post('/action-logs/', data)
export const getFunctionRecommendations = (data) => client.post('/function-recommendations/', data)
export const getActionLogs = (period = 'all') => client.get('/users/me/action-logs/', { params: { period } })
export const getInterests = () => client.get('/users/me/interests/')
export const saveInterests = (data) => client.put('/users/me/interests/', data)
