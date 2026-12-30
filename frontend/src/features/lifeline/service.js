import { apiRequest, isRemoteEnabled } from '../../services/apiClient';
import { storageService, createEntityId } from '../../services/storageService';
import { simulate } from './simulation';
export const remote = isRemoteEnabled;
export const nonce = () => createEntityId('lifeline') + '-' + Date.now();
const key = 'hm_lifeline_rehearsal_1';
let queue = Promise.resolve();
export function life(path, body) {
  if (isRemoteEnabled())
    return apiRequest(
      '/lifeline/' + path,
      body === undefined ? {} : { method: 'POST', body: JSON.stringify(body), timeoutMs: 20000 },
    );
  const job = queue.then(async () => {
    const state = await storageService.getItem(key, null);
    const { next, result } = simulate(state, path, body, nonce);
    await storageService.setItem(key, next);
    return result;
  });
  queue = job.catch(() => {});
  return job;
}
